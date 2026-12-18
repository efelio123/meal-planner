"""Private signed artifacts and read-only expiry inventory (no delete operation)."""

import hashlib
import hmac
import json
import os
import stat
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4


class RecoveryError(RuntimeError):
    """Bounded operator error; never include SQL, credentials or record contents."""


def canonical(value):
    return json.dumps(
        value, sort_keys=True, separators=(",", ":"), ensure_ascii=True
    ).encode()


def secret():
    value = os.environ.get("ACCOUNT_DELETION_SECRET", "")
    if len(value) < 32:
        raise RecoveryError(
            "A private recovery key of at least 32 characters is required."
        )
    return value.encode()


def seal(payload, domain):
    signature = hmac.new(
        secret(), domain.encode() + b":" + canonical(payload), hashlib.sha256
    ).hexdigest()
    return {"payload": payload, "signature": signature}


def unseal(document, domain):
    try:
        expected = seal(document["payload"], domain)["signature"]
        if not hmac.compare_digest(expected, document["signature"]):
            raise ValueError()
        return document["payload"]
    except (KeyError, TypeError, ValueError):
        raise RecoveryError("Artifact signature or structure is invalid.") from None


def timestamp(value):
    try:
        result = datetime.fromisoformat(value)
        if result.tzinfo is None:
            raise ValueError()
        return result.astimezone(UTC)
    except (AttributeError, TypeError, ValueError):
        raise RecoveryError(
            "An explicit UTC-aware artifact timestamp is required."
        ) from None


def utc_now():
    return datetime.now(UTC)


def fresh(value, *, max_age, now=None):
    now = now or utc_now()
    age = now - timestamp(value)
    if age < timedelta(0) or age > max_age:
        raise RecoveryError(
            "Artifact is stale or has a future timestamp; recovery remains offline."
        )


def safe_path(path):
    """Reject symbolic links/junctions anywhere, including unresolved leaf names."""
    path = Path(os.path.abspath(path))
    for component in [*reversed(path.parents), path]:
        if component.is_symlink() or getattr(component, "is_junction", lambda: False)():
            raise RecoveryError("Linked artifact paths are not accepted.")
    return path


def private_root(path):
    path = safe_path(path)
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    if not path.is_dir():
        raise RecoveryError("A private artifact directory is required.")
    if os.name != "nt" and stat.S_IMODE(path.stat().st_mode) & 0o077:
        raise RecoveryError("Artifact root must already be private (mode 0700).")
    return path


def private_file(path, data):
    path = safe_path(path)
    descriptor = os.open(
        path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600
    )
    with os.fdopen(descriptor, "wb") as handle:
        if isinstance(data, Path):
            import shutil

            with safe_path(data).open("rb") as source:
                shutil.copyfileobj(source, handle)
        else:
            handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())


def read_json(path):
    path = safe_path(path)
    if not path.is_file() or path.stat().st_size > 64 * 1024 * 1024:
        raise RecoveryError("Missing or oversized recovery artifact.")
    if os.name != "nt" and stat.S_IMODE(path.stat().st_mode) & 0o077:
        raise RecoveryError("Recovery files must be private (mode 0600).")
    try:
        return json.loads(path.read_bytes())
    except (ValueError, UnicodeError):
        raise RecoveryError("Recovery artifact is not valid JSON.") from None


def file_hash(path):
    with safe_path(path).open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


@contextmanager
def exclusive(root):
    root = private_root(root)
    path = root / ".recovery.lock"
    token = uuid4().hex.encode()
    try:
        private_file(path, token)
    except FileExistsError:
        raise RecoveryError(
            "Another operation or stale lock exists; review it before retrying."
        ) from None
    try:
        yield root
    finally:
        # Never remove a replacement lock owned by another operation.
        if safe_path(path).read_bytes() == token:
            path.unlink()


def publish(root, kind, files):
    """The containing directory is the commit point; partials are never trusted."""
    root = private_root(root)
    token = uuid4().hex
    partial = root / (".partial-" + token)
    partial.mkdir(mode=0o700)
    final = root / (kind + "-" + token)
    try:
        for name, data in files.items():
            if Path(name).name != name:
                raise RecoveryError("Artifact filename must be a simple basename.")
            private_file(partial / name, data)
        if final.exists():
            raise RecoveryError("Artifact destination already exists.")
        partial.rename(final)
        if os.name != "nt":
            descriptor = os.open(root, os.O_RDONLY)
            try:
                os.fsync(descriptor)
            finally:
                os.close(descriptor)
        return final
    except Exception:
        # Remove only the files created by this still-unpublished operation.
        if partial.exists():
            for name in files:
                candidate = partial / name
                if candidate.is_file() and not candidate.is_symlink():
                    candidate.unlink()
            partial.rmdir()
        raise


def verify_backup(directory, *, now=None):
    directory = safe_path(directory)
    document = read_json(directory / "manifest.json")
    p = unseal(document, "backup-v1")
    if p.get("format") != 1 or p.get("kind") != "snapshot":
        raise RecoveryError("Unsupported backup format.")
    archive = safe_path(directory / "backup.dump")
    if (
        not archive.is_file()
        or archive.stat().st_size != p.get("bytes")
        or file_hash(archive) != p.get("sha256")
    ):
        raise RecoveryError(
            "Backup archive is missing, corrupt or differs from its manifest."
        )
    if now is not None:
        fresh(p["snapshot_at"], max_age=timedelta(days=30), now=now)
    return p


def inventory(roots, *, scope, now=None):
    """Dry-run only. Legacy/manual copies without signed manifests are unowned."""
    now = now or utc_now()
    result = []
    for raw_root in roots:
        root = safe_path(raw_root)
        if not root.is_dir():
            raise RecoveryError("Inventory root is missing.")
        covered = set()
        for current, dirs, files in os.walk(root, followlinks=False):
            current = Path(current)
            for name in list(dirs):
                child = current / name
                try:
                    safe_path(child)
                except RecoveryError:
                    dirs.remove(name)
                    result.append({"path": str(child), "state": "refused_link"})
            for name in files:
                path = current / name
                try:
                    safe_path(path)
                except RecoveryError:
                    result.append({"path": str(path), "state": "refused_link"})
                    continue
                if name in {"ledger.json", "checkpoint.json"}:
                    try:
                        domain = (
                            "recovery-journal-v1"
                            if name == "ledger.json"
                            else "recovery-checkpoint-v1"
                        )
                        p = unseal(read_json(path), domain)
                        if p["scope"] != scope or p["format"] != 1:
                            raise RecoveryError("Wrong history scope.")
                        age = now - timestamp(p["exported_at"])
                        if age < timedelta(0):
                            raise RecoveryError("Future recovery history.")
                        pending = name == "ledger.json" and any(
                            r["state"] == "pending"
                            for r in json.loads(p["ledger"]["records"])
                        )
                        state = (
                            "pending_history_review"
                            if pending
                            else (
                                "would_expire"
                                if age >= timedelta(days=90)
                                else "retain"
                            )
                        )
                        result.append(
                            {
                                "path": str(path),
                                "state": state,
                                "kind": "recovery_history",
                                "exported_at": p["exported_at"],
                            }
                        )
                    except (RecoveryError, KeyError, TypeError, ValueError, OSError):
                        result.append({"path": str(path), "state": "untrusted_history"})
                    continue
                if name != "manifest.json":
                    continue
                try:
                    p = verify_backup(current)
                    if p["scope"] != scope:
                        raise RecoveryError("Wrong scope.")
                    age = now - timestamp(p["snapshot_at"])
                    if age < timedelta(0):
                        raise RecoveryError("Future snapshot.")
                    result.append(
                        {
                            "path": str(current),
                            "state": "would_expire"
                            if age >= timedelta(days=30)
                            else "retain",
                            "snapshot_at": p["snapshot_at"],
                        }
                    )
                    covered.add(current / "backup.dump")
                except (RecoveryError, KeyError, OSError):
                    result.append({"path": str(current), "state": "untrusted_manifest"})
        for current, dirs, files in os.walk(root, followlinks=False):
            dirs[:] = [
                name
                for name in dirs
                if not (Path(current) / name).is_symlink()
                and not getattr(Path(current) / name, "is_junction", lambda: False)()
            ]
            for name in files:
                path = Path(current) / name
                if (
                    name.endswith((".dump", ".sql.gz", ".dump.gz", ".sql"))
                    and path not in covered
                    and not path.is_symlink()
                ):
                    result.append({"path": str(path), "state": "unmanaged_copy"})
    snapshots = [
        timestamp(item["snapshot_at"]) for item in result if "snapshot_at" in item
    ]
    freshness = "unverified"
    if snapshots:
        freshness = "stale" if now - max(snapshots) > timedelta(hours=26) else "fresh"
    return {
        "dry_run": True,
        "deletion_enabled": False,
        "backup_freshness": freshness,
        "files": result,
    }
