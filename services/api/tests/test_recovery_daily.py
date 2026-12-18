"""Native age plus fictional snapshots; no Drive, family DB or production keys."""

import hashlib
import os
import subprocess
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

import pytest

from meal_planner_api.recovery import artifacts as a
from meal_planner_api.recovery import daily as d
from meal_planner_api.recovery.catalogue import read_copies


@pytest.fixture
def setup(tmp_path, monkeypatch):
    exe = os.environ.get("RECOVERY_AGE_EXECUTABLE")
    if not exe:
        pytest.skip(
            "Explicit installed age executable required for native encryption tests"
        )
    root = a.private_root(tmp_path / "private")
    key = "synthetic-daily-only-" + uuid4().hex
    monkeypatch.setenv("ACCOUNT_DELETION_SECRET", key)
    a.private_file(root / "key", key.encode())
    identity = root / "identity"
    executable = Path(exe)
    keygen = executable.with_name("age-keygen.exe" if os.name == "nt" else "age-keygen")
    subprocess.run([str(keygen), "-o", str(identity)], check=True, capture_output=True)
    identity.chmod(0o600)
    recipient = subprocess.check_output(
        [str(keygen), "-y", str(identity)], text=True
    ).strip()
    cfg = {
        "format": 1,
        "source": {
            "container": "synthetic",
            "database": "synthetic",
            "user": "postgres",
            "scope": "synthetic-daily",
            "revision": "widget_devices",
            "system_id": "42",
        },
        "key_file": str(root / "key"),
        "state_root": str(root / "state"),
        "snapshots_root": str(root / "snapshots"),
        "queue_root": str(a.private_root(root / "queue")),
        "age_executable": str(executable),
        "age_sha256": a.file_hash(executable),
        "identity_file": str(identity),
        "recipient": recipient,
        "postgres_image": "synthetic",
        "runner_image": "synthetic",
        "code_root": "synthetic",
    }
    path = root / "config.json"
    a.private_file(path, a.canonical(cfg))
    now = datetime(2026, 11, 11, 13, tzinfo=UTC)
    monkeypatch.setattr(d, "utc_now", lambda: now)
    actual = {
        "database": "synthetic",
        "system_id": "42",
        "revision": "widget_devices",
        "major": 17,
    }
    count = []

    @contextmanager
    def session(*args):
        class SQL:
            def query(self, sql):
                return ""

        yield SQL()

    def produce(docker, source, output):
        count.append(1)
        body = b"fictional non-database archive"
        payload = {
            "format": 1,
            "kind": "snapshot",
            "scope": source.scope,
            "source": actual,
            "snapshot_at": now.isoformat(),
            "bytes": len(body),
            "sha256": hashlib.sha256(body).hexdigest(),
            "fingerprints": {"tables": {}, "schema_sha256": "fictional"},
        }
        return a.publish(
            output,
            "snapshot",
            {
                "backup.dump": body,
                "manifest.json": a.canonical(a.seal(payload, "backup-v1")),
            },
        )

    monkeypatch.setattr(d, "source_session", session)
    monkeypatch.setattr(d, "identity", lambda *args: actual)
    monkeypatch.setattr(d, "backup", produce)
    monkeypatch.setattr(
        d,
        "snapshot_check",
        lambda *args, **kwargs: {
            "snapshot_verified": True,
            "activated": False,
            "disposable_target_removed": True,
        },
    )
    return root, path, cfg, now, count


def test_native_encryption_and_verified_cloud_states(setup):
    root, path, cfg, now, count = setup
    state = d.run_daily(path, now=now)
    assert state["healthy"] and state["offsite_queued"]
    assert not state["cloud"]["current_snapshot_verified"]
    assert (
        state["last_good"]["local_verified"]
        and not state["last_good"]["deletion_replay_verified"]
    )
    good = state["last_good"]
    rows, _ = read_copies(
        Path(cfg["state_root"]) / "catalogue",
        scope=cfg["source"]["scope"],
        source=a.verify_backup(good["snapshot"])["source"],
    )
    assert len(rows) == 2
    assert any(row["ciphertext"] for row in rows)
    assert len(list(Path(cfg["queue_root"]).iterdir())) == 1
    assert Path(good["ciphertext"]).suffix == ".age"
    assert (
        b"fictional non-database archive" not in Path(good["ciphertext"]).read_bytes()
    )
    # Independent key copy decrypts the package and authenticates the inner manifest.
    copy = root / "identity-copy"
    a.private_file(copy, Path(cfg["identity_file"]).read_bytes())
    recovered = d.decrypt_snapshot(
        good["ciphertext"],
        executable=cfg["age_executable"],
        expected_hash=cfg["age_sha256"],
        identity_file=copy,
        destination=root / "download-recovery",
    )
    assert recovered["sha256"] == a.file_hash(Path(good["snapshot"]) / "backup.dump")
    skipped = d.run_daily(path, now=now)
    assert skipped["stage"] == "recent_success" and len(count) == 1
    receipt = {
        "snapshot_id": Path(good["snapshot"]).name,
        "ciphertext_sha256": good["ciphertext_sha256"],
        "verified_at": now.isoformat(),
        "drive_file_id": "fictional-only",
    }
    a.private_file(
        Path(cfg["state_root"]) / "cloud-verification.json",
        a.canonical(a.seal(receipt, "cloud-verification-v1")),
    )
    assert d.run_daily(path, now=now)["cloud"]["current_snapshot_verified"]


@pytest.mark.parametrize(
    "failure", ["source", "backup", "restore", "encryption", "key"]
)
def test_failures_preserve_last_good_without_logging_details(
    setup, monkeypatch, failure
):
    _root, path, cfg, now, _count = setup
    initial = d.run_daily(path, now=now)

    def fail(*args, **kwargs):
        raise RuntimeError("synthetic-secret-must-not-be-logged")

    if failure == "source":
        monkeypatch.setattr(d, "identity", fail)
    elif failure == "backup":
        monkeypatch.setattr(d, "backup", fail)
    elif failure == "restore":
        monkeypatch.setattr(d, "snapshot_check", fail)
    elif failure == "encryption":
        monkeypatch.setattr(d, "encrypt_snapshot", fail)
    else:
        Path(cfg["key_file"]).unlink()
    with pytest.raises(a.RecoveryError):
        d.run_daily(path, now=now, force=True)
    status = a.read_json(Path(cfg["state_root"]) / "status.json")
    assert not status["healthy"] and not status["offsite_queued"]
    assert status["last_good"]["local_verified"]
    assert Path(initial["last_good"]["snapshot"]).is_dir()
    assert (
        "synthetic-secret" not in (Path(cfg["state_root"]) / "events.jsonl").read_text()
    )


@pytest.mark.parametrize("kind", ["tampered", "wrong_key", "wrong_binary", "nonempty"])
def test_decryption_refuses_invalid_inputs(setup, kind):
    root, path, cfg, now, _count = setup
    state = d.run_daily(path, now=now)
    cipher = Path(state["last_good"]["ciphertext"])
    identity = cfg["identity_file"]
    expected_hash = cfg["age_sha256"]
    destination = root / "refused-recovery"
    if kind == "tampered":
        data = bytearray(cipher.read_bytes())
        data[-1] ^= 1
        cipher.write_bytes(data)
    elif kind == "wrong_key":
        identity = root / "other-identity"
        keygen = Path(cfg["age_executable"]).with_name(
            "age-keygen.exe" if os.name == "nt" else "age-keygen"
        )
        subprocess.run(
            [str(keygen), "-o", str(identity)], capture_output=True, check=True
        )
        identity.chmod(0o600)
    elif kind == "wrong_binary":
        expected_hash = "0" * 64
    else:
        a.private_file(a.private_root(destination) / "existing", b"keep")
    with pytest.raises(a.RecoveryError):
        d.decrypt_snapshot(
            cipher,
            executable=cfg["age_executable"],
            expected_hash=expected_hash,
            identity_file=identity,
            destination=destination,
        )


def test_queue_budget_preserves_new_local_backup(setup):
    _root, path, cfg, now, _count = setup
    full = Path(cfg["queue_root"]) / "existing.age"
    a.private_file(full, b"")
    with full.open("r+b") as handle:
        handle.truncate(d.LIMIT)
    with pytest.raises(a.RecoveryError):
        d.run_daily(path, now=now)
    status = a.read_json(Path(cfg["state_root"]) / "status.json")
    assert not status["healthy"] and status["last_good"]["local_verified"]
    assert full.stat().st_size == d.LIMIT
    rows, _ = read_copies(
        Path(cfg["state_root"]) / "catalogue",
        scope=cfg["source"]["scope"],
        source=a.verify_backup(status["last_good"]["snapshot"])["source"],
    )
    assert len(rows) == 1 and rows[0]["ciphertext"] is None


@pytest.mark.parametrize(
    "iso,expected",
    [
        ("2026-11-11T10:14:59+00:00", "2026-11-10T10:15:00+00:00"),
        ("2026-11-11T10:15:00+00:00", "2026-11-11T10:15:00+00:00"),
        ("2026-11-12T08:00:00+00:00", "2026-11-11T10:15:00+00:00"),
    ],
)
def test_startup_guard_preserves_next_scheduled_backup(iso, expected):
    assert d.latest_due(datetime.fromisoformat(iso)) == datetime.fromisoformat(expected)


def test_bounded_events_and_exclusive_run(setup):
    _root, path, cfg, now, count = setup
    state_root = a.private_root(cfg["state_root"])
    with a.exclusive(state_root), pytest.raises(a.RecoveryError):
        d.run_daily(path, now=now)
    assert count == []
    for _ in range(200):
        d._event(state_root, {"stage": "synthetic", "data": "x" * 1000})
    assert (state_root / "events.jsonl").stat().st_size <= 65536
