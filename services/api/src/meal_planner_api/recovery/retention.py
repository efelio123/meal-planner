"""Signed expiry previews and explicit POSIX local apply; never cloud deletion."""

import hashlib
import os
import stat
from contextlib import contextmanager
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

from .artifacts import (
    RecoveryError,
    canonical,
    exclusive,
    file_hash,
    fresh,
    publish,
    read_json,
    safe_path,
    seal,
    timestamp,
    unseal,
    utc_now,
    verify_backup,
)
from .catalogue import generation, read_copies, same_source
from .daily import _atomic_json

PREVIEW_DOMAIN = "retention-preview-v1"
APPLY_DOMAIN = "retention-apply-v1"
FILES = ("backup.dump", "manifest.json")
MAX_CANDIDATES = 128


@contextmanager
def operator_key(config):
    """Load the existing private key for this operator process only."""
    cfg = read_json(config["daily_config"])
    key_file = safe_path(cfg["key_file"])
    if os.name != "nt" and key_file.stat().st_mode & 0o077:
        raise RecoveryError("Recovery key must remain owner-private.")
    key = key_file.read_text().strip()
    if len(key) < 32:
        raise RecoveryError("Recovery key is missing or too short.")
    previous = os.environ.get("ACCOUNT_DELETION_SECRET")
    os.environ["ACCOUNT_DELETION_SECRET"] = key
    try:
        yield
    finally:
        if previous is None:
            os.environ.pop("ACCOUNT_DELETION_SECRET", None)
        else:
            os.environ["ACCOUNT_DELETION_SECRET"] = previous


def _digest(value):
    return hashlib.sha256(canonical(value)).hexdigest()


def _file_info(path):
    path = safe_path(path)
    before = path.stat(follow_symlinks=False)
    if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
        raise RecoveryError("Expected one unlinked regular artifact file.")
    result = {
        "dev": before.st_dev,
        "ino": before.st_ino,
        "bytes": before.st_size,
        "sha256": file_hash(path),
    }
    after = path.stat(follow_symlinks=False)
    if (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) != (
        after.st_dev,
        after.st_ino,
        after.st_size,
        after.st_mtime_ns,
    ):
        raise RecoveryError("Artifact changed during inventory.")
    return result


def _directory_info(path):
    info = safe_path(path).stat()
    if not stat.S_ISDIR(info.st_mode):
        raise RecoveryError("Expected an artifact directory.")
    return {"dev": info.st_dev, "ino": info.st_ino}


def _policy(config):
    if config.get("format") != 1 or set(config) != {
        "format",
        "daily_config",
        "catalogue_root",
        "snapshot_roots",
        "inspection_roots",
        "cloud_receipts",
        "cloud_observation",
        "report_root",
        "apply_state_root",
    }:
        raise RecoveryError("Invalid retention configuration.")
    if not config["snapshot_roots"] or len(config["snapshot_roots"]) != 1:
        raise RecoveryError("Local apply is limited to the pinned daily snapshot root.")
    names = ["catalogue_root", "report_root", "apply_state_root"]
    paths = [safe_path(config[n]) for n in names]
    paths += [safe_path(p) for p in config["snapshot_roots"]]
    if any(
        a == b or a in b.parents or b in a.parents
        for i, a in enumerate(paths)
        for b in paths[i + 1 :]
    ):
        raise RecoveryError("Retention state and snapshot roots must be separate.")
    return paths[-1]


def live_context(config):
    """Read-only source identity check; no caller-supplied live target for apply."""
    from .postgres import Docker, Source, identity, source_session

    cfg = read_json(config["daily_config"])
    source = Source(**cfg["source"])
    with source_session(Docker(), source) as session:
        session.query("BEGIN READ ONLY;")
        actual = identity(session, source)
        session.query("COMMIT;")
    return {
        "source": actual,
        "scope": source.scope,
        "snapshot_root": cfg["snapshots_root"],
        "queue_root": cfg["queue_root"],
        "status": read_json(Path(cfg["state_root"]) / "status.json"),
    }


def _groups(rows):
    groups = {}
    for row in rows:
        path = row["snapshot"]
        core = {k: v for k, v in row.items() if k not in {"recorded_at", "ciphertext"}}
        if path in groups and groups[path]["core"] != core:
            raise RecoveryError("Conflicting catalogue records for a snapshot.")
        group = groups.setdefault(
            path, {"core": core, "ciphertexts": [], "recorded_at": row["recorded_at"]}
        )
        group["recorded_at"] = max(
            group["recorded_at"], row["recorded_at"], key=timestamp
        )
        if row["ciphertext"] and row["ciphertext"] not in group["ciphertexts"]:
            group["ciphertexts"].append(row["ciphertext"])
    return groups


def _cloud(config, groups, scope, now):
    receipts = []
    for path in config["cloud_receipts"]:
        p = unseal(read_json(path), "cloud-verification-v1")
        if not p.get("drive_file_id") or not p.get("ciphertext_sha256"):
            raise RecoveryError("Cloud recovery receipt is incomplete.")
        if timestamp(p["verified_at"]) > now:
            raise RecoveryError("Cloud receipt has a future timestamp.")
        receipts.append(p)
    if not config["cloud_observation"]:
        return {
            "complete": False,
            "objects": [],
            "verified_generations": [],
            "issue": "cloud_observation_missing",
        }
    observed = unseal(read_json(config["cloud_observation"]), "drive-observation-v1")
    if (
        observed.get("scope") != scope
        or observed.get("format") != 1
        or observed.get("kind") != "drive-observation"
        or not observed.get("folder_id")
    ):
        raise RecoveryError("Cloud observation belongs to another scope.")
    fresh(observed["observed_at"], now=now, max_age=timedelta(hours=1))
    complete = (
        observed.get("listing_complete") is True
        and observed.get("trash_complete") is True
        and observed.get("revisions_complete") is True
    )
    objects, verified, seen = [], set(), set()
    for obj in observed["objects"]:
        if obj["parent_id"] != observed["folder_id"] or obj["id"] in seen:
            raise RecoveryError("Cloud object parent or identity is invalid.")
        seen.add(obj["id"])
        matched = set()
        for group in groups.values():
            p = group["core"]
            for cipher in group["ciphertexts"]:
                if (
                    obj["name"] == Path(cipher["path"]).name
                    and int(obj["bytes"]) == cipher["bytes"]
                    and obj.get("sha256") == cipher["sha256"]
                    and any(
                        r["drive_file_id"] == obj["id"]
                        and r["snapshot_id"] == Path(p["snapshot"]).name
                        and r["ciphertext_sha256"] == cipher["sha256"]
                        and timestamp(r["verified_at"]) >= timestamp(p["snapshot_at"])
                        for r in receipts
                    )
                ):
                    matched.add(p["generation"])
        if len(matched) > 1:
            raise RecoveryError("Cloud copy maps to conflicting generations.")
        gid = next(iter(matched), None)
        if gid and obj["trashed"] is False:
            verified.add(gid)
        objects.append(
            {
                "id": obj["id"],
                "name": obj["name"],
                "bytes": obj["bytes"],
                "parent_id": obj["parent_id"],
                "trashed": obj["trashed"],
                "sha256": obj.get("sha256"),
                "revisions": obj["revisions"],
                "generation": gid,
                "state": "linked_readback" if gid else "review_required",
            }
        )
    return {
        "complete": complete,
        "observed_at": observed["observed_at"],
        "objects": objects,
        "verified_generations": sorted(verified),
    }


def _inspect(roots, covered):
    result = []
    for raw in roots:
        root = safe_path(raw)
        if not root.is_dir():
            raise RecoveryError("Inspection root is missing.")
        for current, dirs, files in os.walk(root, followlinks=False):
            current = Path(current)
            for name in list(dirs):
                try:
                    safe_path(current / name)
                except RecoveryError:
                    dirs.remove(name)
                    result.append(
                        {"path": str(current / name), "state": "refused_link"}
                    )
            for name in sorted(files):
                if not name.endswith((".dump", ".dump.gz", ".sql", ".sql.gz", ".age")):
                    continue
                path = current / name
                if str(path) in covered:
                    continue
                try:
                    info = _file_info(path)
                except (RecoveryError, OSError):
                    result.append({"path": str(path), "state": "refused_file"})
                    continue
                result.append(
                    {
                        "path": str(path),
                        "state": "review_required",
                        "age_evidence": "unknown",
                        "file": info,
                        "content_group": info["sha256"],
                    }
                )
    return result


def preview(config, *, source_check=live_context, now=None, _omit=()):
    """Return a signed, one-hour, non-destructive local/cloud review package."""
    now = now or utc_now()
    snapshot_root = _policy(config)
    context = source_check(config)
    if safe_path(context["snapshot_root"]) != snapshot_root:
        raise RecoveryError("Snapshot root differs from the live daily configuration.")
    if snapshot_root == safe_path(context["queue_root"]):
        raise RecoveryError("Synced ciphertext cannot be a local expiry target.")
    rows, catalogue_digest = read_copies(
        config["catalogue_root"], scope=context["scope"], source=context["source"]
    )
    groups = _groups(rows)
    cloud = _cloud(config, groups, context["scope"], now)
    valid, issues, covered = [], [], set()
    for path, group in sorted(groups.items()):
        p = group["core"]
        if path in _omit:
            continue
        location = safe_path(path)
        if location.parent != snapshot_root:
            issues.append({"path": path, "state": "outside_apply_root"})
            continue
        try:
            manifest = verify_backup(location)
            if (
                timestamp(manifest["snapshot_at"]) > now
                or timestamp(group["recorded_at"]) > now
                or generation(manifest, file_hash(location / "manifest.json"))
                != p["generation"]
                or {child.name for child in location.iterdir()} != set(FILES)
            ):
                raise RecoveryError("Signed copy no longer matches catalogue.")
            info = {name: _file_info(location / name) for name in FILES}
            if (
                info["backup.dump"]["sha256"] != p["dump_sha256"]
                or info["manifest.json"]["sha256"] != p["manifest_sha256"]
            ):
                raise RecoveryError("Catalogue hashes do not match snapshot.")
            valid.append(
                {
                    "path": path,
                    "generation": p["generation"],
                    "snapshot_at": p["snapshot_at"],
                    "files": info,
                    "directory": _directory_info(location),
                    "root": str(snapshot_root),
                    "root_identity": _directory_info(snapshot_root),
                    "ciphertexts": group["ciphertexts"],
                }
            )
            covered.update(str(location / name) for name in FILES)
            covered.update(c["path"] for c in group["ciphertexts"])
        except (RecoveryError, OSError):
            issues.append({"path": path, "state": "missing_or_changed_copy"})
    protected = set()
    if valid:
        latest = max(timestamp(p["snapshot_at"]) for p in valid)
        protected.update(
            p["generation"] for p in valid if timestamp(p["snapshot_at"]) == latest
        )
    offsite = [p for p in valid if p["generation"] in cloud["verified_generations"]]
    if offsite:
        latest = max(timestamp(p["snapshot_at"]) for p in offsite)
        protected.update(
            p["generation"] for p in offsite if timestamp(p["snapshot_at"]) == latest
        )
    blockers = []
    status = context["status"]
    try:
        good = status["last_good"]
        current = verify_backup(good["snapshot"])
        fresh(current["snapshot_at"], now=now, max_age=timedelta(hours=26))
        fresh(status["checked_at"], now=now, max_age=timedelta(hours=26))
        if (
            status["healthy"] is not True
            or good["local_verified"] is not True
            or current["scope"] != context["scope"]
            or not same_source(current["source"], context["source"])
            or not any(p["path"] == good["snapshot"] for p in valid)
        ):
            raise RecoveryError("Current successful backup cannot be verified.")
    except (RecoveryError, OSError, KeyError, TypeError):
        blockers.append("recent_successful_backup_unverified")
    if not offsite:
        blockers.append("independent_offsite_recovery_unverified")
    if not cloud["complete"]:
        blockers.append("cloud_inventory_incomplete")
    candidates, retained = [], []
    for item in valid:
        expired = now - timestamp(item["snapshot_at"]) >= timedelta(days=30)
        if item["generation"] in protected:
            item.update(state="protected", overdue=expired)
        elif expired:
            item.update(state="blocked" if blockers else "eligible_local", overdue=True)
        else:
            item.update(state="active", overdue=False)
        (candidates if item["state"] == "eligible_local" else retained).append(item)
    if len(candidates) > MAX_CANDIDATES:
        raise RecoveryError("Expiry batch exceeds the reviewed size limit.")
    unmanaged = _inspect(config["inspection_roots"], covered)
    generation_groups = {}
    for group in groups.values():
        core = group["core"]
        grouped = generation_groups.setdefault(
            core["generation"],
            {
                "snapshots": [],
                "ciphertexts": [],
                "cloud_objects": [],
                "matching_manual_copies": [],
            },
        )
        grouped["snapshots"].append(core["snapshot"])
        grouped["ciphertexts"].extend(
            c["path"]
            for c in group["ciphertexts"]
            if c["path"] not in grouped["ciphertexts"]
        )
        grouped["matching_manual_copies"].extend(
            p["path"]
            for p in unmanaged
            if p.get("file", {}).get("sha256") == core["dump_sha256"]
            and p["path"] not in grouped["matching_manual_copies"]
        )
    for obj in cloud["objects"]:
        if obj["generation"] in generation_groups:
            generation_groups[obj["generation"]]["cloud_objects"].append(obj["id"])
    return {
        "format": 1,
        "kind": "retention-preview",
        "report_id": uuid4().hex,
        "preview_at": now.isoformat(),
        "expires_at": (now + timedelta(hours=1)).isoformat(),
        "dry_run": True,
        "scope": context["scope"],
        "source": context["source"],
        "config_sha256": _digest(config),
        "catalogue_sha256": catalogue_digest,
        "protected_generations": sorted(protected),
        "blockers": blockers,
        "candidates": candidates,
        "retained": retained,
        "issues": issues,
        "unmanaged": unmanaged,
        "generation_groups": generation_groups,
        "cloud": cloud,
        "remote_deletion_enabled": False,
        "end_to_end_retention_enforced": False,
    }


def write_preview(config, **kwargs):
    report = preview(config, **kwargs)
    path = (
        publish(
            config["report_root"],
            "preview",
            {"preview.json": canonical(seal(report, PREVIEW_DOMAIN))},
        )
        / "preview.json"
    )
    return path, report


def _supported():
    return (
        os.name == "posix"
        and hasattr(os, "O_NOFOLLOW")
        and hasattr(os, "O_DIRECTORY")
        and all(
            fn in os.supports_dir_fd for fn in (os.open, os.stat, os.unlink, os.rename)
        )
        and os.listdir in os.supports_fd
    )


@contextmanager
def _directory(path, *, parent_fd=None):
    """Walk absolute directories by handles; reject links even in parent components."""
    path = safe_path(path)
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    fd = (
        os.open(path.name, flags, dir_fd=parent_fd)
        if parent_fd is not None
        else os.open(path.anchor, flags)
    )
    try:
        if parent_fd is None:
            for part in path.parts[1:]:
                child = os.open(part, flags, dir_fd=fd)
                os.close(fd)
                fd = child
        info = os.fstat(fd)
        if info.st_uid != os.geteuid() or info.st_mode & 0o077:
            raise RecoveryError("Local apply needs owner-private artifact directories.")
        yield fd
    finally:
        os.close(fd)


def _fd_file(fd, name, expected):
    handle = os.open(name, os.O_RDONLY | os.O_NOFOLLOW, dir_fd=fd)
    try:
        before = os.fstat(handle)
        if (
            not stat.S_ISREG(before.st_mode)
            or before.st_nlink != 1
            or before.st_uid != os.geteuid()
            or before.st_mode & 0o077
        ):
            raise RecoveryError("Refused unsafe expiry artifact.")
        with os.fdopen(os.dup(handle), "rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        after = os.fstat(handle)
        actual = {
            "dev": after.st_dev,
            "ino": after.st_ino,
            "bytes": after.st_size,
            "sha256": digest,
        }
        if actual != expected or any(
            getattr(before, k) != getattr(after, k)
            for k in (
                "st_dev",
                "st_ino",
                "st_size",
                "st_mtime_ns",
                "st_ctime_ns",
                "st_nlink",
            )
        ):
            raise RecoveryError("Expiry artifact differs from the approved report.")
        named = os.stat(name, dir_fd=fd, follow_symlinks=False)
        if (named.st_dev, named.st_ino) != (after.st_dev, after.st_ino):
            raise RecoveryError("Expiry artifact name changed during inspection.")
    finally:
        os.close(handle)


def _assert_directory(fd, expected):
    current = os.fstat(fd)
    if {"dev": current.st_dev, "ino": current.st_ino} != expected:
        raise RecoveryError("Expiry directory identity changed.")


def _save_attempt(root, state):
    if len(canonical(state)) > 60000:
        raise RecoveryError("Expiry receipt exceeded its bounded audit size.")
    _atomic_json(root, "receipt.json", seal(state, APPLY_DOMAIN))


def _expire_one(item, attempt, state):
    """Move each exact file into private quarantine, verify again, then unlink."""
    token = _digest({"path": item["path"], "generation": item["generation"]})
    if Path(item["path"]).parent != Path(item["root"]):
        raise RecoveryError("Expiry artifact is outside the approved snapshot root.")
    with (
        _directory(item["root"]) as rootfd,
        _directory(item["path"], parent_fd=rootfd) as fd,
        _directory(attempt) as qfd,
    ):
        _assert_directory(rootfd, item["root_identity"])
        _assert_directory(fd, item["directory"])
        if os.fstat(qfd).st_dev != os.fstat(fd).st_dev:
            raise RecoveryError("Expiry quarantine must be on the snapshot filesystem.")
        progress = state["progress"].setdefault(token, {"done": [], "in_flight": None})
        allowed = set(FILES) - set(progress["done"])
        if not set(os.listdir(fd)) <= allowed:
            raise RecoveryError("Unexpected or replaced snapshot contents.")
        for name in FILES:
            quarantine_name = token + "-" + name
            original = name in os.listdir(fd)
            quarantined = quarantine_name in os.listdir(qfd)
            if name in progress["done"]:
                if original or quarantined:
                    raise RecoveryError(
                        "Previously removed expiry artifact reappeared."
                    )
                continue
            if not original and not quarantined:
                if progress["in_flight"] != name:
                    raise RecoveryError(
                        "Expiry artifact is missing without an owned intent."
                    )
                state["uncertain_absences"] += 1
            else:
                if original and quarantined:
                    raise RecoveryError("Conflicting expiry quarantine contents.")
                if original:
                    _fd_file(fd, name, item["files"][name])
                    progress["in_flight"] = name
                    _save_attempt(attempt, state)
                    os.rename(name, quarantine_name, src_dir_fd=fd, dst_dir_fd=qfd)
                    os.fsync(fd)
                    os.fsync(qfd)
                elif progress["in_flight"] != name:
                    raise RecoveryError("Quarantine has no owned expiry intent.")
                _fd_file(qfd, quarantine_name, item["files"][name])
                if name in os.listdir(fd):
                    raise RecoveryError(
                        "Original expiry artifact was replaced during move."
                    )
                os.unlink(quarantine_name, dir_fd=qfd)
                os.fsync(qfd)
                state["files_removed"] += 1
            progress["done"].append(name)
            progress["in_flight"] = None
            _save_attempt(attempt, state)


def apply_local(
    config,
    report_file,
    *,
    approved_sha256,
    execute=False,
    source_check=live_context,
    now=None,
):
    """Not invoked by daily backups. Requires explicit report digest and execute flag."""
    fixed_now = now
    now = now or utc_now()
    if not execute:
        raise RecoveryError("Explicit local-expiry execution approval is required.")
    if not _supported():
        raise RecoveryError("Safe local expiry is unsupported here; inventory only.")
    _policy(config)
    report_file = safe_path(report_file)
    digest = file_hash(report_file)
    if digest != approved_sha256:
        raise RecoveryError("Approved expiry report digest differs.")
    report = unseal(read_json(report_file), PREVIEW_DOMAIN)
    if (
        report.get("format") != 1
        or report.get("kind") != "retention-preview"
        or report.get("dry_run") is not True
        or report["blockers"]
        or report["config_sha256"] != _digest(config)
        or not 0 < (timestamp(report["expires_at"]) - now).total_seconds() <= 3600
    ):
        raise RecoveryError("Expiry report is blocked, changed or expired.")
    fresh(report["preview_at"], now=now, max_age=timedelta(hours=1))
    if len(report["candidates"]) > MAX_CANDIDATES:
        raise RecoveryError("Expiry batch exceeds the reviewed size limit.")
    from .artifacts import private_root

    state_root = private_root(config["apply_state_root"])
    with exclusive(state_root):
        if (
            sum(p.stat().st_size for p in state_root.rglob("*") if p.is_file())
            > 100 * 1024 * 1024
        ):
            raise RecoveryError(
                "Expiry audit budget reached; operator review required."
            )
        attempt = private_root(state_root / digest)
        receipt = attempt / "receipt.json"
        state = (
            unseal(read_json(receipt), APPLY_DOMAIN)
            if receipt.exists()
            else {
                "format": 1,
                "report_sha256": digest,
                "started_at": now.isoformat(),
                "progress": {},
                "files_removed": 0,
                "uncertain_absences": 0,
            }
        )
        if state["report_sha256"] != digest:
            raise RecoveryError("Expiry attempt belongs to another report.")
        known_tokens = {
            _digest({"path": p["path"], "generation": p["generation"]}): p
            for p in report["candidates"]
        }
        if not set(state["progress"]) <= set(known_tokens):
            raise RecoveryError("Expiry receipt has unknown targets.")
        allowed_attempt_files = {"receipt.json"} | {
            token + "-" + name for token in state["progress"] for name in FILES
        }
        if not {p.name for p in attempt.iterdir()} <= allowed_attempt_files:
            raise RecoveryError("Unexpected expiry attempt contents.")
        omit = [known_tokens[token]["path"] for token in state["progress"]]
        current = preview(config, source_check=source_check, now=now, _omit=omit)
        if (
            current["blockers"]
            or current["scope"] != report["scope"]
            or current["source"] != report["source"]
            or current["catalogue_sha256"] != report["catalogue_sha256"]
            or current["protected_generations"] != report["protected_generations"]
        ):
            raise RecoveryError("Recovery safety changed since expiry approval.")
        fresh_candidates = {p["path"]: p for p in current["candidates"]}
        for item in report["candidates"]:
            if item["path"] not in omit and fresh_candidates.get(item["path"]) != item:
                raise RecoveryError("Expiry target changed since approval.")
        _save_attempt(attempt, state)
        for item in report["candidates"]:
            # A failed/new source or backup must stop the remaining batch too.
            checked_at = fixed_now or utc_now()
            if checked_at >= timestamp(report["expires_at"]):
                raise RecoveryError("Expiry approval expired during execution.")
            checked = preview(
                config,
                source_check=source_check,
                now=checked_at,
                _omit=[known_tokens[t]["path"] for t in state["progress"]],
            )
            if (
                checked["blockers"]
                or checked["protected_generations"] != report["protected_generations"]
                or checked["catalogue_sha256"] != report["catalogue_sha256"]
                or checked["source"] != report["source"]
            ):
                raise RecoveryError("Recovery safety changed during local expiry.")
            _expire_one(item, attempt, state)
        state["completed_at"] = (fixed_now or utc_now()).isoformat()
        _save_attempt(attempt, state)
        return {
            "local_files_removed": state["files_removed"],
            "absent_after_owned_intent": state["uncertain_absences"],
            "remote_deletions": 0,
            "receipt": str(receipt),
        }
