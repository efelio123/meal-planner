"""Private daily pre-deletion backups. Cloud queueing is never cloud verification."""

import argparse
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
from datetime import UTC, datetime, time, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from .artifacts import (
    RecoveryError,
    canonical,
    exclusive,
    file_hash,
    private_file,
    private_root,
    read_json,
    safe_path,
    timestamp,
    unseal,
    utc_now,
    verify_backup,
)
from .catalogue import record_copy
from .journal import snapshot_check
from .postgres import Docker, Source, backup, identity, source_session

LIMIT = 100 * 1024 * 1024


def _age(executable, args, expected_hash=None):
    executable = safe_path(executable)
    if expected_hash and file_hash(executable) != expected_hash:
        raise RecoveryError(
            "Encryption binary differs from the approved configuration."
        )
    try:
        result = subprocess.run(
            [str(executable), *args],
            capture_output=True,
            timeout=180,
            check=True,
        )
        return result.stdout
    except (OSError, subprocess.SubprocessError):
        raise RecoveryError(
            "Encryption operation failed; no plaintext was queued."
        ) from None


def check_age(executable, expected_hash):
    if (
        _age(executable, ["--version"], expected_hash).decode().strip().lstrip("v")
        != "1.3.2"
    ):
        raise RecoveryError("Unapproved encryption tool version.")


def _native_identity(path):
    path = safe_path(path)
    if os.name != "nt" and path.stat().st_mode & 0o077:
        raise RecoveryError("Encryption identity must be private.")
    lines = [
        s.strip()
        for s in path.read_text().splitlines()
        if s.strip() and not s.startswith("#")
    ]
    if len(lines) != 1 or not re.fullmatch(r"AGE-SECRET-KEY-1[A-Z0-9]+", lines[0]):
        raise RecoveryError("Only the generated native age identity is allowed.")
    return path


def _atomic_json(root, name, value):
    root = private_root(root)
    destination = safe_path(root / name)
    temporary = root / (".status-" + uuid4().hex)
    private_file(temporary, canonical(value))
    try:
        os.replace(temporary, destination)
        if os.name != "nt":
            descriptor = os.open(root, os.O_RDONLY)
            try:
                os.fsync(descriptor)
            finally:
                os.close(descriptor)
    finally:
        if temporary.exists():
            temporary.unlink()


def _event(root, value):
    path = safe_path(root / "events.jsonl")
    old = path.read_bytes()[-65536:] if path.exists() else b""
    lines = old.splitlines()[-100:]
    lines.append(canonical(value))
    data = b"\n".join(lines) + b"\n"
    while len(data) > 65536 and len(lines) > 1:
        lines.pop(0)
        data = b"\n".join(lines) + b"\n"
    temporary = root / (".events-" + uuid4().hex)
    private_file(temporary, data)
    os.replace(temporary, path)


def latest_due(now):
    local = now.astimezone(timezone(timedelta(hours=-7), "America/Phoenix"))
    due = datetime.combine(local.date(), time(3, 15), tzinfo=local.tzinfo)
    if local < due:
        due -= timedelta(days=1)
    return due.astimezone(UTC)


def encrypt_snapshot(snapshot, config, staging_root):
    snapshot = safe_path(snapshot)
    verify_backup(snapshot)
    executable = config["age_executable"]
    check_age(executable, config["age_sha256"])
    recipient = config["recipient"]
    if not re.fullmatch(r"age1[a-z0-9]{50,100}", recipient):
        raise RecoveryError("Only the generated native recipient is allowed.")
    identity_path = _native_identity(config["identity_file"])
    staging_root = private_root(staging_root)
    archive = staging_root / "snapshot.tar"
    private_file(archive, b"")
    with tarfile.open(archive, "w") as output:
        for name in ["manifest.json", "backup.dump"]:
            source = safe_path(snapshot / name)
            info = output.gettarinfo(str(source), arcname=name)
            info.mode, info.uid, info.gid, info.uname, info.gname = 0o600, 0, 0, "", ""
            with source.open("rb") as handle:
                output.addfile(info, handle)
    if archive.stat().st_size > LIMIT:
        raise RecoveryError("Snapshot exceeds the approved cloud package bound.")
    encrypted, recovered = staging_root / "snapshot.age", staging_root / "roundtrip.tar"
    # Create with restricted permissions before age writes (age -o overwrites).
    private_file(encrypted, b"")
    private_file(recovered, b"")
    _age(
        executable,
        [
            "--encrypt",
            "--recipient",
            recipient,
            "--output",
            str(encrypted),
            str(archive),
        ],
    )
    _age(
        executable,
        [
            "--decrypt",
            "--identity",
            str(identity_path),
            "--output",
            str(recovered),
            str(encrypted),
        ],
    )
    if file_hash(archive) != file_hash(recovered):
        raise RecoveryError("Encryption round-trip mismatch.")
    return encrypted


def decrypt_snapshot(
    ciphertext, *, executable, expected_hash, identity_file, destination
):
    """Verify downloaded ciphertext into a new private directory, never a live DB."""
    ciphertext = safe_path(ciphertext)
    if not 0 < ciphertext.stat().st_size <= LIMIT:
        raise RecoveryError("Encrypted package size is outside the approved bound.")
    check_age(executable, expected_hash)
    identity_path = _native_identity(identity_file)
    destination = private_root(destination)
    if any(destination.iterdir()):
        raise RecoveryError("Recovered snapshot destination must be empty.")
    with tempfile.TemporaryDirectory(
        prefix=".decrypt-", dir=destination.parent
    ) as temporary:
        archive = Path(temporary) / "download.tar"
        private_file(archive, b"")
        _age(
            executable,
            [
                "--decrypt",
                "--identity",
                str(identity_path),
                "--output",
                str(archive),
                str(ciphertext),
            ],
        )
        with tarfile.open(archive, "r:") as bundle:
            members = bundle.getmembers()
            if (
                len(members) != 2
                or {m.name for m in members} != {"manifest.json", "backup.dump"}
                or any(not m.isfile() or m.size > LIMIT for m in members)
            ):
                raise RecoveryError("Encrypted package has unexpected entries.")
            for member in members:
                with bundle.extractfile(member) as handle:
                    private_file(destination / member.name, handle.read(LIMIT + 1))
    return verify_backup(destination, now=utc_now())


def queue_ciphertext(encrypted, queue_root):
    queue_root = private_root(queue_root)
    encrypted = safe_path(encrypted)
    entries = [p for p in queue_root.iterdir() if p.name.endswith(".age")]
    if any(not p.is_file() or p.is_symlink() for p in entries):
        raise RecoveryError("Cloud queue contains an unsafe entry.")
    if sum(p.stat().st_size for p in entries) + encrypted.stat().st_size > LIMIT:
        raise RecoveryError("Cloud queue budget reached; local backup is preserved.")
    if encrypted.stat().st_dev != queue_root.stat().st_dev:
        raise RecoveryError(
            "Atomic ciphertext publication requires the same filesystem."
        )
    target = queue_root / ("snapshot-" + uuid4().hex + ".age")
    if target.exists():
        raise RecoveryError("Ciphertext target already exists.")
    encrypted.rename(target)
    return target


def cloud_readback(root, last_good):
    path = root / "cloud-verification.json"
    if not path.exists():
        return {"current_snapshot_verified": False, "last_verified_at": None}
    payload = unseal(read_json(path), "cloud-verification-v1")
    return {
        "current_snapshot_verified": payload["snapshot_id"]
        == Path(last_good["snapshot"]).name
        and payload["ciphertext_sha256"] == last_good.get("ciphertext_sha256"),
        "last_verified_at": payload["verified_at"],
    }


def run_daily(config_path, *, force=False, now=None, docker=None):
    config = read_json(config_path)
    now = now or utc_now()
    root = private_root(config["state_root"])
    with exclusive(root):
        source = Source(**config["source"])
        previous_key = os.environ.get("ACCOUNT_DELETION_SECRET")
        last_good = None
        stage = "private_inputs"
        try:
            if config.get("format") != 1:
                raise RecoveryError("Unknown daily backup configuration format.")
            state = (
                read_json(root / "status.json")
                if (root / "status.json").exists()
                else {}
            )
            last_good = state.get("last_good")
            key_path = safe_path(config["key_file"])
            if os.name != "nt" and key_path.stat().st_mode & 0o077:
                raise RecoveryError("Backup signing key must be private.")
            key = key_path.read_text().strip()
            if len(key) < 32:
                raise RecoveryError("Backup signing key is missing or too short.")
            os.environ["ACCOUNT_DELETION_SECRET"] = key
            stage = "source_identity"
            docker = docker or Docker()
            with source_session(docker, source) as session:
                session.query("BEGIN READ ONLY;")
                actual = identity(session, source)
                session.query("COMMIT;")
            if last_good and not force:
                old = verify_backup(last_good["snapshot"])
                cipher = (
                    safe_path(last_good["ciphertext"])
                    if last_good.get("ciphertext")
                    else None
                )
                if (
                    old["source"] == actual
                    and old["scope"] == source.scope
                    and timestamp(old["snapshot_at"]) >= latest_due(now)
                    and cipher
                    and cipher.parent == safe_path(config["queue_root"])
                    and cipher.is_file()
                    and file_hash(cipher) == last_good["ciphertext_sha256"]
                ):
                    state = {
                        "healthy": True,
                        "stage": "recent_success",
                        "checked_at": now.isoformat(),
                        "last_good": last_good,
                        "cloud": cloud_readback(root, last_good),
                    }
                    _atomic_json(root, "status.json", state)
                    return state
            stage = "backup"
            snapshot = backup(docker, source, config["snapshots_root"])
            stage = "snapshot_check"
            result = snapshot_check(
                docker,
                snapshot,
                scope=source.scope,
                postgres_image=config["postgres_image"],
                runner_image=config["runner_image"],
                code_root=config["code_root"],
            )
            if (
                not result.get("snapshot_verified")
                or result.get("activated") is not False
            ):
                raise RecoveryError("Local snapshot verification failed.")
            last_good = {
                "snapshot": str(snapshot),
                "snapshot_at": verify_backup(snapshot)["snapshot_at"],
                "local_verified": True,
                "deletion_replay_verified": False,
            }
            catalogue_root = config.get("catalogue_root", str(root / "catalogue"))
            stage = "catalogue_verified_copy"
            record_copy(catalogue_root, snapshot, result, now=now)
            stage = "encrypt_and_queue"
            with tempfile.TemporaryDirectory(prefix=".encrypt-", dir=root) as temporary:
                encrypted = encrypt_snapshot(snapshot, config, temporary)
                cipher_hash = file_hash(encrypted)
                queued = queue_ciphertext(encrypted, config["queue_root"])
            stage = "catalogue_queued_copy"
            record_copy(catalogue_root, snapshot, result, ciphertext=queued, now=now)
            last_good.update(ciphertext=str(queued), ciphertext_sha256=cipher_hash)
            state = {
                "healthy": True,
                "stage": "complete",
                "checked_at": now.isoformat(),
                "last_good": last_good,
                "offsite_queued": True,
                "cloud": cloud_readback(root, last_good),
            }
            _atomic_json(root, "status.json", state)
            _event(
                root,
                {
                    "at": now.isoformat(),
                    "stage": "complete",
                    "snapshot_id": snapshot.name,
                    "cloud_verified": state["cloud"]["current_snapshot_verified"],
                },
            )
            return state
        except Exception:  # noqa: BLE001 - do not write data-bearing exceptions to operational logs
            state = {
                "healthy": False,
                "stage": stage,
                "checked_at": now.isoformat(),
                "last_good": last_good,
                "offsite_queued": False,
                "cloud_verified": False,
            }
            _atomic_json(root, "status.json", state)
            _event(root, {"at": now.isoformat(), "stage": stage, "healthy": False})
            raise RecoveryError(
                "Daily backup failed; previous verified backup and family services are preserved."
            ) from None
        finally:
            if previous_key is None:
                os.environ.pop("ACCOUNT_DELETION_SECRET", None)
            else:
                os.environ["ACCOUNT_DELETION_SECRET"] = previous_key


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    try:
        result = run_daily(args.config, force=args.force)
        print(
            json.dumps(
                {
                    "healthy": result["healthy"],
                    "stage": result["stage"],
                    "cloud": result.get("cloud"),
                }
            )
        )
    except (RecoveryError, OSError, ValueError, KeyError, TypeError):
        print(
            "Daily backup did not complete. Review its private status; no live database was changed.",
            file=sys.stderr,
        )
        raise SystemExit(1) from None


if __name__ == "__main__":
    main()
