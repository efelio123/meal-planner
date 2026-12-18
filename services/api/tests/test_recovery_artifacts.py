"""No family paths, Docker daemon or provider credentials needed for these checks."""

import hashlib
import hmac
import json
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from meal_planner_api.recovery import artifacts as a
from meal_planner_api.recovery.journal import validate_journal
from meal_planner_api.recovery.postgres import Docker, OwnedRestore, Source


@pytest.fixture(autouse=True)
def recovery_key(monkeypatch):
    monkeypatch.setenv("ACCOUNT_DELETION_SECRET", "synthetic-recovery-" + uuid4().hex)


def snapshot(root, *, at=None, scope="synthetic", body=b"synthetic archive"):
    payload = {
        "format": 1,
        "kind": "snapshot",
        "scope": scope,
        "source": {
            "database": "synthetic",
            "system_id": "42",
            "revision": "widget_devices",
            "major": 17,
        },
        "snapshot_at": (at or a.utc_now()).isoformat(),
        "bytes": len(body),
        "sha256": hashlib.sha256(body).hexdigest(),
        "fingerprints": {"schema_sha256": "fake", "tables": {}},
    }
    path = a.publish(
        root,
        "snapshot",
        {
            "backup.dump": body,
            "manifest.json": a.canonical(a.seal(payload, "backup-v1")),
        },
    )
    return path, payload


def journals(backup, *, rows=None, at=None):
    rows = [] if rows is None else rows
    body = json.dumps(rows, sort_keys=True, separators=(",", ":"))
    inner = {
        "records": body,
        "signature": hmac.new(
            a.secret(), ("restore-ledger:" + body).encode(), hashlib.sha256
        ).hexdigest(),
    }
    payload = {
        "format": 1,
        "scope": backup["scope"],
        "source": {**backup["source"], "revision": "account_deletion"},
        "exported_at": (at or a.utc_now()).isoformat(),
        "record_count": len(rows),
        "ledger": inner,
    }
    document = a.seal(payload, "recovery-journal-v1")
    checkpoint = a.seal(
        {k: v for k, v in payload.items() if k != "ledger"}
        | {"journal_sha256": hashlib.sha256(a.canonical(document)).hexdigest()},
        "recovery-checkpoint-v1",
    )
    return document, checkpoint


def validate(document, checkpoint, backup, **kwargs):
    return validate_journal(document, checkpoint, backup, scope="synthetic", **kwargs)


def test_exclusive_atomic_private_publication(tmp_path):
    root = tmp_path / "private"
    with a.exclusive(root):
        with pytest.raises(a.RecoveryError, match="lock"), a.exclusive(root):
            pytest.fail("concurrent publication accepted")
        path, payload = snapshot(root)
        assert a.verify_backup(path) == payload
        assert sorted(p.name for p in path.iterdir()) == [
            "backup.dump",
            "manifest.json",
        ]
    assert not (root / ".recovery.lock").exists()


def test_failed_publication_leaves_no_committed_artifact(tmp_path, monkeypatch):
    original = a.private_file
    calls = 0

    def fail(path, data):
        nonlocal calls
        calls += 1
        if calls == 2:
            raise OSError("synthetic filesystem failure")
        original(path, data)

    monkeypatch.setattr(a, "private_file", fail)
    with pytest.raises(OSError):
        snapshot(tmp_path / "private")
    assert list((tmp_path / "private").iterdir()) == []


@pytest.mark.parametrize("damage", ["truncated", "missing", "manifest", "wrong_key"])
def test_bad_archive_or_manifest_refused(tmp_path, monkeypatch, damage):
    path, _ = snapshot(tmp_path / "private")
    if damage == "truncated":
        (path / "backup.dump").write_bytes(b"bad")
    elif damage == "missing":
        (path / "backup.dump").unlink()
    elif damage == "manifest":
        doc = a.read_json(path / "manifest.json")
        doc["payload"]["bytes"] += 1
        (path / "manifest.json").write_bytes(a.canonical(doc))
    else:
        monkeypatch.setenv(
            "ACCOUNT_DELETION_SECRET", "different-private-test-key-" + uuid4().hex
        )
    with pytest.raises(a.RecoveryError):
        a.verify_backup(path)


def test_no_key_is_not_a_valid_unsigned_inventory(tmp_path, monkeypatch):
    path, _ = snapshot(tmp_path / "private")
    monkeypatch.delenv("ACCOUNT_DELETION_SECRET")
    with pytest.raises(a.RecoveryError):
        a.verify_backup(path)


@pytest.mark.parametrize(
    "delta,state",
    [
        (timedelta(days=30) - timedelta(microseconds=1), "retain"),
        (timedelta(days=30), "would_expire"),
        (timedelta(days=31), "would_expire"),
    ],
)
def test_exact_retention_boundary_uses_signed_snapshot_time(tmp_path, delta, state):
    now = datetime(2026, 11, 11, tzinfo=UTC)
    root = tmp_path / "private"
    path, _ = snapshot(root / "nested", at=now - delta)
    report = a.inventory([root], scope="synthetic", now=now)
    assert report["dry_run"] and not report["deletion_enabled"]
    assert report["files"] == [
        {"path": str(path), "state": state, "snapshot_at": (now - delta).isoformat()}
    ]
    assert (path / "backup.dump").exists()


def test_unmanaged_and_wrong_scope_and_future_are_not_expired(tmp_path):
    now = a.utc_now()
    root = a.private_root(tmp_path / "private")
    a.private_file(root / "legacy.dump", b"not managed")
    snapshot(root, at=now - timedelta(days=50), scope="another-deployment")
    snapshot(root, at=now + timedelta(days=1))
    states = [
        x["state"] for x in a.inventory([root], scope="synthetic", now=now)["files"]
    ]
    assert "would_expire" not in states
    assert states.count("untrusted_manifest") == 2
    assert states.count("unmanaged_copy") == 3


def test_linked_roots_and_children_are_refused(tmp_path):
    target = tmp_path / "outside"
    target.mkdir()
    link = tmp_path / "link"
    try:
        link.symlink_to(target, target_is_directory=True)
    except OSError:
        pytest.skip(
            "Host does not permit symbolic links; Linux integration also covers this check."
        )
    with pytest.raises(a.RecoveryError):
        a.safe_path(link / "child")
    assert a.inventory([tmp_path], scope="synthetic")["files"] == [
        {"path": str(link), "state": "refused_link"}
    ]


def test_valid_journal_allows_forward_schema_migration(tmp_path):
    _, backup = snapshot(tmp_path / "private")
    document, checkpoint = journals(backup)
    assert validate(document, checkpoint, backup)["record_count"] == 0


@pytest.mark.parametrize(
    "kind",
    [
        "tampered",
        "wrong_scope",
        "wrong_source",
        "missing_checkpoint",
        "stale",
        "future",
        "predates",
        "incomplete",
        "duplicate",
        "bad_inner",
        "provider_identifier",
        "checkpoint_rollback",
    ],
)
def test_invalid_journal_never_authorizes_recovery(tmp_path, kind):
    now = a.utc_now()
    _, backup = snapshot(tmp_path / "private", at=now - timedelta(minutes=2))
    document, checkpoint = journals(backup, at=now - timedelta(minutes=1))
    p = document["payload"]
    if kind == "tampered":
        document["signature"] = "0" * 64
    elif kind == "missing_checkpoint":
        checkpoint = {}
    elif kind == "checkpoint_rollback":
        _, checkpoint = journals(backup, at=now - timedelta(seconds=30))
    else:
        if kind == "wrong_scope":
            p["scope"] = "other"
        elif kind == "wrong_source":
            p["source"]["system_id"] = "other"
        elif kind == "stale":
            p["exported_at"] = (now - timedelta(hours=2)).isoformat()
        elif kind == "future":
            p["exported_at"] = (now + timedelta(minutes=1)).isoformat()
        elif kind == "predates":
            p["exported_at"] = (now - timedelta(minutes=3)).isoformat()
        elif kind == "incomplete":
            p["record_count"] = 1
        elif kind == "duplicate":
            document, checkpoint = journals(
                backup, rows=[{"id": "same"}, {"id": "same"}]
            )
            p = document["payload"]
        elif kind == "provider_identifier":
            document, checkpoint = journals(
                backup,
                rows=[
                    {
                        "id": "one",
                        "state": "completed",
                        "provider_subject": "not-cleared",
                    }
                ],
            )
            p = document["payload"]
        else:
            p["ledger"]["signature"] = "0" * 64
        document = a.seal(p, "recovery-journal-v1")
        cp = {k: v for k, v in p.items() if k != "ledger"}
        cp["journal_sha256"] = hashlib.sha256(a.canonical(document)).hexdigest()
        checkpoint = a.seal(cp, "recovery-checkpoint-v1")
    with pytest.raises(a.RecoveryError):
        validate(document, checkpoint, backup, now=now)


def test_pending_identifier_is_protected_but_permitted(tmp_path):
    _, backup = snapshot(tmp_path / "private")
    document, checkpoint = journals(
        backup,
        rows=[
            {
                "id": "pending",
                "state": "pending",
                "provider_subject": "synthetic-subject",
            }
        ],
    )
    assert validate(document, checkpoint, backup)["record_count"] == 1


def test_configuration_identifiers_cannot_be_cli_options():
    with pytest.raises(a.RecoveryError):
        Source("--privileged", "db", "postgres", "scope", "head", "42")


class FakeDocker(Docker):
    def __init__(self, target):
        self.target = target
        self.removed = []

    def inspect(self, name):
        return self.target

    def run(self, args, **kwargs):
        self.removed.append(args)


@pytest.mark.parametrize("damage", ["label", "network", "ports", "mount", "id"])
def test_unowned_or_exposed_target_is_never_cleaned(tmp_path, damage):
    obj = object.__new__(OwnedRestore)
    obj.token, obj.name, obj.container_id, obj.volume = (
        "owned",
        "owned-name",
        "owned-id",
        "owned-volume",
    )
    obj.volume_created = True
    target = {
        "Id": "owned-id",
        "Name": "/owned-name",
        "Config": {"Labels": {"meal-planner-recovery-run": "owned"}},
        "HostConfig": {"NetworkMode": "none", "PortBindings": {}},
        "Mounts": [{"Name": "owned-volume", "Destination": "/var/lib/postgresql/data"}],
    }
    if damage == "label":
        target["Config"]["Labels"] = {}
    elif damage == "network":
        target["HostConfig"]["NetworkMode"] = "bridge"
    elif damage == "ports":
        target["HostConfig"]["PortBindings"] = {"5432/tcp": []}
    elif damage == "mount":
        target["Mounts"][0]["Name"] = "family-volume"
    else:
        target["Id"] = "family-id"
    obj.docker = FakeDocker(target)
    with pytest.raises(a.RecoveryError):
        obj.close()
    assert obj.docker.removed == []


def test_minimal_history_90_day_preview_and_pending_exception(tmp_path):
    now = a.utc_now()
    root = a.private_root(tmp_path / "private")
    _, backup = snapshot(tmp_path / "snapshots", at=now - timedelta(days=1))
    doc, cp = journals(backup, at=now - timedelta(days=90))
    a.publish(root, "journal", {"ledger.json": a.canonical(doc)})
    a.publish(root, "checkpoint", {"checkpoint.json": a.canonical(cp)})
    pending, _ = journals(
        backup,
        at=now - timedelta(days=100),
        rows=[{"id": "one", "state": "pending", "provider_subject": "synthetic-only"}],
    )
    a.publish(root, "journal", {"ledger.json": a.canonical(pending)})
    states = [
        i["state"] for i in a.inventory([root], scope="synthetic", now=now)["files"]
    ]
    assert states.count("would_expire") == 2
    assert states.count("pending_history_review") == 1
    assert len(list(root.rglob("*.json"))) == 3


def test_backup_freshness_is_explicit(tmp_path):
    now = a.utc_now()
    root = tmp_path / "private"
    snapshot(root, at=now - timedelta(hours=27))
    assert (
        a.inventory([root], scope="synthetic", now=now)["backup_freshness"] == "stale"
    )
    snapshot(root, at=now - timedelta(hours=25))
    assert (
        a.inventory([root], scope="synthetic", now=now)["backup_freshness"] == "fresh"
    )


@pytest.mark.parametrize(
    "flags,allowed",
    [
        ({"lo": "0x9", "gre0": "0x80"}, True),
        ({"lo": "0x9", "eth0": "0x1003"}, False),
        ({"lo": "0x8"}, False),
    ],
)
def test_offline_worker_requires_only_loopback_active(monkeypatch, flags, allowed):
    from meal_planner_api.recovery import worker

    monkeypatch.setattr(
        worker.socket, "if_nameindex", lambda: list(enumerate(flags, start=1))
    )
    monkeypatch.setattr(worker.Path, "read_text", lambda self: flags[self.parent.name])
    if allowed:
        worker.require_offline_network()
    else:
        with pytest.raises(a.RecoveryError, match="network"):
            worker.require_offline_network()
