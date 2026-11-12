"""Fictional roots only. Native POSIX expiry is exercised on the isolated Mac run."""

import copy
import hashlib
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

import pytest

from meal_planner_api.recovery import artifacts as a
from meal_planner_api.recovery import catalogue as c
from meal_planner_api.recovery import retention as r

VERIFIED = {
    "snapshot_verified": True,
    "activated": False,
    "disposable_target_removed": True,
}


@pytest.fixture
def world(tmp_path, monkeypatch):
    key = "synthetic-retention-" + uuid4().hex
    monkeypatch.setenv("ACCOUNT_DELETION_SECRET", key)
    root = a.private_root(tmp_path / "private")
    now = datetime(2026, 11, 11, 13, tzinfo=UTC)
    source = {
        "database": "fictional",
        "system_id": "42",
        "major": 17,
        "revision": "widget_devices",
    }
    scope = "synthetic-retention"
    snapshots = a.private_root(root / "snapshots")
    catalogue = a.private_root(root / "catalogue")
    queue = a.private_root(root / "queue")
    legacy = a.private_root(root / "legacy")

    def produce(age, *, at=None):
        at = at or now - timedelta(days=age)
        body = b"fictional archive " + uuid4().hex.encode()
        manifest = {
            "format": 1,
            "kind": "snapshot",
            "scope": scope,
            "source": source,
            "snapshot_at": at.isoformat(),
            "bytes": len(body),
            "sha256": hashlib.sha256(body).hexdigest(),
            "fingerprints": {"tables": {}, "schema_sha256": "synthetic"},
        }
        snap = a.publish(
            snapshots,
            "snapshot",
            {
                "backup.dump": body,
                "manifest.json": a.canonical(a.seal(manifest, "backup-v1")),
            },
        )
        cipher = queue / (snap.name + ".age")
        a.private_file(cipher, b"synthetic ciphertext " + uuid4().hex.encode())
        c.record_copy(catalogue, snap, VERIFIED, now=at + timedelta(seconds=1))
        c.record_copy(
            catalogue, snap, VERIFIED, ciphertext=cipher, now=at + timedelta(seconds=2)
        )
        return snap, cipher

    expired, _ = produce(45)
    remote, remote_cipher = produce(34)
    current, _ = produce(0, at=now - timedelta(minutes=10))
    receipt = root / "cloud-verification.json"
    a.private_file(
        receipt,
        a.canonical(
            a.seal(
                {
                    "snapshot_id": remote.name,
                    "ciphertext_sha256": a.file_hash(remote_cipher),
                    "verified_at": now.isoformat(),
                    "drive_file_id": "fictional-file",
                },
                "cloud-verification-v1",
            )
        ),
    )
    cloud_data = {
        "format": 1,
        "kind": "drive-observation",
        "scope": scope,
        "observed_at": now.isoformat(),
        "folder_id": "fictional-folder",
        "listing_complete": True,
        "trash_complete": True,
        "revisions_complete": True,
        "objects": [
            {
                "id": "fictional-file",
                "parent_id": "fictional-folder",
                "name": remote_cipher.name,
                "bytes": remote_cipher.stat().st_size,
                "sha256": a.file_hash(remote_cipher),
                "trashed": False,
                "revisions": [{"id": "fictional-revision", "keepForever": False}],
            }
        ],
    }
    observed = c.observation(cloud_data, root / "observations")
    a.private_file(legacy / "old-name-1900-01-01.dump", b"unknown legacy copy")
    a.private_file(root / "key", key.encode())
    daily = root / "daily.json"
    a.private_file(daily, a.canonical({"key_file": str(root / "key")}))
    config = {
        "format": 1,
        "daily_config": str(daily),
        "catalogue_root": str(catalogue),
        "snapshot_roots": [str(snapshots)],
        "inspection_roots": [str(legacy), str(snapshots), str(queue)],
        "cloud_receipts": [str(receipt)],
        "cloud_observation": str(observed),
        "report_root": str(root / "reports"),
        "apply_state_root": str(root / "attempts"),
    }
    context = {
        "source": source,
        "scope": scope,
        "snapshot_root": str(snapshots),
        "queue_root": str(queue),
        "status": {
            "healthy": True,
            "checked_at": now.isoformat(),
            "last_good": {"snapshot": str(current), "local_verified": True},
        },
    }
    return {
        "root": root,
        "now": now,
        "source": source,
        "scope": scope,
        "expired": expired,
        "remote": remote,
        "current": current,
        "config": config,
        "context": context,
        "check": lambda _: context,
        "produce": produce,
        "cloud_data": cloud_data,
    }


def make_report(w):
    return r.write_preview(w["config"], source_check=w["check"], now=w["now"])


def apply(w, path, **kwargs):
    return r.apply_local(
        w["config"],
        path,
        approved_sha256=a.file_hash(path),
        execute=True,
        source_check=w["check"],
        now=w["now"],
        **kwargs,
    )


def require_posix():
    if not r._supported():
        pytest.skip("Native directory-relative expiry requires POSIX; run on Mac")


def test_preview_groups_stages_and_protects_real_recovery_copies(world):
    w = world
    path, report = make_report(w)
    assert a.unseal(a.read_json(path), r.PREVIEW_DOMAIN) == report
    assert report["dry_run"] and not report["remote_deletion_enabled"]
    assert not report["end_to_end_retention_enforced"] and not report["blockers"]
    assert len(report["candidates"]) == 1
    assert report["candidates"][0]["path"] == str(w["expired"])
    assert len(report["retained"]) == 2  # local/queued records do not duplicate copies
    protected = {p["path"]: p for p in report["retained"]}
    assert protected[str(w["remote"])]["overdue"]
    assert protected[str(w["current"])]["state"] == "protected"
    assert len(report["unmanaged"]) == 1
    assert report["unmanaged"][0]["age_evidence"] == "unknown"
    assert (
        report["cloud"]["objects"][0]["generation"] in report["protected_generations"]
    )
    assert list(w["expired"].iterdir())  # preview cannot erase anything


@pytest.mark.parametrize(
    "delta,eligible",
    [
        (timedelta(days=30) - timedelta(microseconds=1), False),
        (timedelta(days=30), True),
        (timedelta(days=30, microseconds=1), True),
    ],
)
def test_exact_signed_age_boundary_ignores_mtime(world, delta, eligible):
    w = world
    snap, _ = w["produce"](0, at=w["now"] - delta)
    for file in snap.iterdir():
        os.utime(file, (1, 1))
    report = make_report(w)[1]
    assert (str(snap) in {p["path"] for p in report["candidates"]}) == eligible


def test_offset_timestamp_and_newest_ties_are_protected(world):
    w = world
    snap, _ = w["produce"](0, at=datetime.fromisoformat("2026-11-11T05:50:00-07:00"))
    report = make_report(w)[1]
    assert any(
        p["path"] == str(snap) and p["state"] == "protected" for p in report["retained"]
    )


@pytest.mark.parametrize(
    "damage",
    [
        "failed_backup",
        "stale",
        "no_receipt",
        "incomplete",
        "trashed",
        "wrong_id",
        "missing_cloud_hash",
        "changed_cloud_hash",
    ],
)
def test_missing_recovery_evidence_blocks_cleanup(world, damage):
    w = world
    cfg = w["config"]
    if damage == "failed_backup":
        w["context"]["status"]["healthy"] = False
    elif damage == "stale":
        w["context"]["status"]["checked_at"] = (
            w["now"] - timedelta(hours=27)
        ).isoformat()
    elif damage == "no_receipt":
        cfg["cloud_receipts"] = []
    else:
        data = copy.deepcopy(w["cloud_data"])
        if damage == "incomplete":
            data["revisions_complete"] = False
        elif damage == "trashed":
            data["objects"][0]["trashed"] = True
        elif damage == "missing_cloud_hash":
            data["objects"][0]["sha256"] = None
        elif damage == "changed_cloud_hash":
            data["objects"][0]["sha256"] = "0" * 64
        else:
            data["objects"][0]["id"] = "another-file"
        cfg["cloud_observation"] = str(
            c.observation(data, w["root"] / "more-observations")
        )
    _, report = make_report(w)
    assert report["blockers"] and not report["candidates"]
    assert list(w["expired"].iterdir())


@pytest.mark.parametrize(
    "damage", ["wrong_scope", "wrong_source", "wrong_key", "partial", "conflict"]
)
def test_catalogue_tamper_scope_and_partial_records_fail_closed(
    world, monkeypatch, damage
):
    w = world
    if damage == "wrong_key":
        monkeypatch.setenv(
            "ACCOUNT_DELETION_SECRET", "different-synthetic-" + uuid4().hex
        )
    elif damage == "partial":
        a.private_root(Path(w["config"]["catalogue_root"]) / ".partial-fictional")
    else:
        row = next(Path(w["config"]["catalogue_root"]).glob("copy-*/record.json"))
        doc = a.read_json(row)
        p = doc["payload"]
        if damage == "wrong_scope":
            p["scope"] = "elsewhere"
        elif damage == "wrong_source":
            p["source"]["system_id"] = "999"
        else:
            p["manifest_sha256"] = "0" * 64
        row.write_bytes(a.canonical(a.seal(p, c.DOMAIN)))
    with pytest.raises(a.RecoveryError):
        make_report(w)


def test_unknown_ciphertext_is_review_required_not_linked_by_name(world):
    w = world
    data = copy.deepcopy(w["cloud_data"])
    data["objects"].append({**data["objects"][0], "id": "unverified-other-file"})
    w["config"]["cloud_observation"] = str(
        c.observation(data, w["root"] / "more-observations")
    )
    obj = make_report(w)[1]["cloud"]["objects"][1]
    assert obj["generation"] is None and obj["state"] == "review_required"


def test_unexpected_snapshot_content_and_missing_copy_are_review_required(world):
    w = world
    a.private_file(w["expired"] / "extra", b"keep")
    report = make_report(w)[1]
    assert (
        not report["candidates"]
        and report["issues"][0]["state"] == "missing_or_changed_copy"
    )
    assert (w["expired"] / "extra").read_bytes() == b"keep"


def test_hardlink_artifacts_and_snapshot_path_escape_are_not_apply_candidates(world):
    w = world
    os.link(w["expired"] / "backup.dump", w["root"] / "hardlink")
    report = make_report(w)[1]
    assert not report["candidates"]
    w["config"]["snapshot_roots"] = [str(w["root"])]
    with pytest.raises(a.RecoveryError):
        make_report(w)


def test_record_requires_actual_completed_restore_and_preserves_queued_state(world):
    w = world
    with pytest.raises(a.RecoveryError, match="restore"):
        c.record_copy(w["root"] / "refused", w["current"], {"snapshot_verified": True})
    rows, _ = c.read_copies(
        w["config"]["catalogue_root"], scope=w["scope"], source=w["source"]
    )
    assert len(rows) == 6 and sum(p["ciphertext"] is not None for p in rows) == 3
    assert not any(
        "verified" in p["ciphertext"]["state"] for p in rows if p["ciphertext"]
    )


def test_identical_manual_bytes_are_grouped_but_remain_review_required(world):
    w = world
    manual = w["root"] / "legacy" / "manual-copy.dump"
    a.private_file(manual, (w["expired"] / "backup.dump").read_bytes())
    report = make_report(w)[1]
    item = next(p for p in report["unmanaged"] if p["path"] == str(manual))
    assert item["state"] == "review_required" and item["age_evidence"] == "unknown"
    gid = report["candidates"][0]["generation"]
    assert report["generation_groups"][gid]["matching_manual_copies"] == [str(manual)]


def test_operator_key_is_scoped_and_restored_on_failure(world, monkeypatch):
    w = world
    monkeypatch.setenv("ACCOUNT_DELETION_SECRET", "prior-environment")
    with pytest.raises(RuntimeError), r.operator_key(w["config"]):
        assert os.environ["ACCOUNT_DELETION_SECRET"].startswith("synthetic-retention-")
        raise RuntimeError("fictional")
    assert os.environ["ACCOUNT_DELETION_SECRET"] == "prior-environment"


def test_apply_needs_explicit_approval_and_supported_platform(world, monkeypatch):
    w = world
    path, _ = make_report(w)
    with pytest.raises(a.RecoveryError, match="approval"):
        r.apply_local(w["config"], path, approved_sha256=a.file_hash(path))
    monkeypatch.setattr(r, "_supported", lambda: False)
    with pytest.raises(a.RecoveryError, match="unsupported"):
        apply(w, path)
    assert len(list(w["expired"].iterdir())) == 2


@pytest.mark.parametrize(
    "damage",
    [
        "digest",
        "expired",
        "future",
        "config",
        "source",
        "catalogue",
        "file",
        "extra",
        "directory",
    ],
)
def test_apply_revalidates_report_and_targets_before_deleting(
    world, monkeypatch, damage
):
    require_posix()
    w = world
    path, _ = make_report(w)
    original_hash = a.file_hash(w["expired"] / "backup.dump")
    if damage == "digest":
        path.write_bytes(path.read_bytes() + b" ")
        with pytest.raises(a.RecoveryError):
            r.apply_local(
                w["config"],
                path,
                approved_sha256="0" * 64,
                execute=True,
                source_check=w["check"],
                now=w["now"],
            )
        return
    if damage == "expired":
        w["now"] += timedelta(hours=2)
    elif damage == "future":
        w["now"] -= timedelta(minutes=1)
    elif damage == "config":
        w["config"]["inspection_roots"].append(str(w["root"] / "legacy"))
    elif damage == "source":
        w["context"]["source"] = {**w["source"], "revision": "changed"}
    elif damage == "catalogue":
        w["produce"](1)
    elif damage == "file":
        (w["expired"] / "backup.dump").write_bytes(b"changed")
    elif damage == "extra":
        a.private_file(w["expired"] / "unexpected", b"must survive")
    elif damage == "directory":
        original = w["expired"]
        saved = original.with_name("moved-original")
        original.rename(saved)
        a.private_root(original)
        for name in r.FILES:
            a.private_file(original / name, (saved / name).read_bytes())
    with pytest.raises(a.RecoveryError):
        apply(w, path)
    assert (w["expired"] / "backup.dump").is_file()
    if damage not in {"file"}:
        assert a.file_hash(w["expired"] / "backup.dump") == original_hash


def test_exact_local_apply_is_retryable_and_never_touches_cloud_or_legacy(world):
    require_posix()
    w = world
    path, _ = make_report(w)
    result = apply(w, path)
    assert result["local_files_removed"] == 2 and result["remote_deletions"] == 0
    assert result["absent_after_owned_intent"] == 0
    assert list(w["expired"].iterdir()) == []
    assert len(list(w["remote"].iterdir())) == 2
    assert len(list((w["root"] / "queue").iterdir())) == 3
    assert len(list((w["root"] / "legacy").iterdir())) == 1
    assert apply(w, path)["local_files_removed"] == 2
    assert Path(result["receipt"]).stat().st_size < 60000


@pytest.mark.parametrize("point", ["after_move", "after_unlink"])
def test_interrupted_apply_preserves_intent_and_retries_accurately(
    world, monkeypatch, point
):
    require_posix()
    w = world
    path, _ = make_report(w)
    if point == "after_move":
        original = r._fd_file
        calls = 0

        def stop(fd, name, expected):
            nonlocal calls
            calls += 1
            if calls == 2:
                raise OSError("fictional interruption after quarantine move")
            return original(fd, name, expected)

        monkeypatch.setattr(r, "_fd_file", stop)
    else:
        original = r._save_attempt
        calls = 0

        def stop(root, state):
            nonlocal calls
            calls += 1
            if calls == 3:
                raise OSError("fictional interruption after unlink")
            return original(root, state)

        monkeypatch.setattr(r, "_save_attempt", stop)
    with pytest.raises(OSError):
        apply(w, path)
    monkeypatch.setattr(
        r, "_fd_file" if point == "after_move" else "_save_attempt", original
    )
    result = apply(w, path)
    assert list(w["expired"].iterdir()) == []
    assert result["local_files_removed"] == (2 if point == "after_move" else 1)
    assert result["absent_after_owned_intent"] == (0 if point == "after_move" else 1)


def test_unexpected_quarantine_and_concurrent_operation_block_apply(world):
    require_posix()
    w = world
    path, _ = make_report(w)
    state = a.private_root(w["config"]["apply_state_root"])
    with a.exclusive(state), pytest.raises(a.RecoveryError, match="lock"):
        apply(w, path)
    attempt = a.private_root(state / a.file_hash(path))
    a.private_file(attempt / "foreign-file", b"must survive")
    with pytest.raises(a.RecoveryError, match="Unexpected"):
        apply(w, path)
    assert len(list(w["expired"].iterdir())) == 2


def test_linked_snapshot_refused_without_touching_destination(world):
    require_posix()
    w = world
    path, _ = make_report(w)
    snap = w["expired"]
    moved = snap.with_name("real-snapshot")
    snap.rename(moved)
    snap.symlink_to(moved, target_is_directory=True)
    with pytest.raises(a.RecoveryError):
        apply(w, path)
    assert len(list(moved.iterdir())) == 2


def test_noop_preview_apply_does_not_invent_a_deletion(world):
    require_posix()
    w = world
    # Missing unknown data is review-required, never an implicit cleanup target.
    (w["expired"] / "backup.dump").unlink()
    path, report = make_report(w)
    assert report["candidates"] == [] and report["issues"]
    assert apply(w, path)["local_files_removed"] == 0
    assert (w["expired"] / "manifest.json").exists()


def test_private_directory_and_reappearing_files_fail_closed(world):
    require_posix()
    w = world
    path, _ = make_report(w)
    w["expired"].chmod(0o755)
    with pytest.raises(a.RecoveryError, match="private"):
        apply(w, path)
    w["expired"].chmod(0o700)
    apply(w, path)
    a.private_file(w["expired"] / "backup.dump", b"new unrelated content")
    with pytest.raises(a.RecoveryError):
        apply(w, path)
    assert (w["expired"] / "backup.dump").read_bytes() == b"new unrelated content"


def test_failed_backup_mid_batch_stops_remaining_targets(world):
    require_posix()
    w = world
    second, _ = w["produce"](46)
    path, report = make_report(w)
    assert len(report["candidates"]) == 2
    calls = 0

    def check(_):
        nonlocal calls
        calls += 1
        context = copy.deepcopy(w["context"])
        if calls >= 3:
            context["status"]["healthy"] = False
        return context

    w["check"] = check
    with pytest.raises(a.RecoveryError, match="safety changed"):
        apply(w, path)
    assert sorted(len(list(p.iterdir())) for p in [w["expired"], second]) == [0, 2]
    assert len(list(w["current"].iterdir())) == 2
