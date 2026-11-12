"""Immutable signed copy records. Recording provenance never authenticates legacy age."""

import hashlib
from pathlib import Path

from .artifacts import (
    RecoveryError,
    canonical,
    file_hash,
    private_root,
    publish,
    read_json,
    safe_path,
    seal,
    timestamp,
    unseal,
    utc_now,
    verify_backup,
)

DOMAIN = "backup-copy-v1"
SOURCE_FIELDS = {"database", "system_id", "revision", "major"}


def same_source(a, b):
    return all(a.get(k) == b.get(k) for k in ("database", "system_id", "major"))


def generation(manifest, manifest_hash):
    return hashlib.sha256(
        canonical(
            {
                "scope": manifest["scope"],
                "source": manifest["source"],
                "snapshot_at": manifest["snapshot_at"],
                "sha256": manifest["sha256"],
                "manifest_sha256": manifest_hash,
            }
        )
    ).hexdigest()


def record_copy(catalogue_root, snapshot, result, *, ciphertext=None, now=None):
    """Call only after the isolated full restore returned its verification result."""
    if not (
        result.get("snapshot_verified") is True
        and result.get("activated") is False
        and result.get("disposable_target_removed") is True
    ):
        raise RecoveryError(
            "A completed isolated restore is required for copy tracking."
        )
    now = now or utc_now()
    snapshot = safe_path(snapshot)
    manifest = verify_backup(snapshot, now=now)
    if set(manifest["source"]) != SOURCE_FIELDS:
        raise RecoveryError("Unexpected copy source metadata.")
    if {p.name for p in snapshot.iterdir()} != {"manifest.json", "backup.dump"}:
        raise RecoveryError("Unexpected snapshot contents.")
    manifest_hash = file_hash(snapshot / "manifest.json")
    payload = {
        "format": 1,
        "kind": "backup-copy",
        "generation": generation(manifest, manifest_hash),
        "scope": manifest["scope"],
        "source": manifest["source"],
        "snapshot_at": manifest["snapshot_at"],
        "snapshot": str(snapshot),
        "dump_sha256": manifest["sha256"],
        "dump_bytes": manifest["bytes"],
        "manifest_sha256": manifest_hash,
        "local_verified": True,
        "recorded_at": now.isoformat(),
        "ciphertext": None,
    }
    if ciphertext is not None:
        ciphertext = safe_path(ciphertext)
        if ciphertext.suffix != ".age" or not ciphertext.is_file():
            raise RecoveryError("Expected a completed encrypted backup file.")
        payload["ciphertext"] = {
            "path": str(ciphertext),
            "sha256": file_hash(ciphertext),
            "bytes": ciphertext.stat().st_size,
            "state": "queued",
        }
    return (
        publish(
            catalogue_root, "copy", {"record.json": canonical(seal(payload, DOMAIN))}
        )
        / "record.json"
    )


def read_copies(root, *, scope, source):
    """A corrupt, partial or foreign record blocks expiry rather than being ignored."""
    root = safe_path(root)
    if not root.is_dir():
        raise RecoveryError("Copy catalogue is missing.")
    rows, digests = [], []
    entries = sorted(root.iterdir())
    if len(entries) > 10000:
        raise RecoveryError("Copy catalogue needs a reviewed size-policy update.")
    for entry in entries:
        safe_path(entry)
        if not entry.is_dir() or not entry.name.startswith("copy-"):
            raise RecoveryError("Incomplete or unexpected copy catalogue entry.")
        if {p.name for p in entry.iterdir()} != {"record.json"}:
            raise RecoveryError("Unexpected copy catalogue contents.")
        path = entry / "record.json"
        doc = read_json(path)
        p = unseal(doc, DOMAIN)
        expected = {
            "format",
            "kind",
            "generation",
            "scope",
            "source",
            "snapshot_at",
            "snapshot",
            "dump_sha256",
            "dump_bytes",
            "manifest_sha256",
            "local_verified",
            "recorded_at",
            "ciphertext",
        }
        if (
            set(p) != expected
            or p["format"] != 1
            or p["kind"] != "backup-copy"
            or p["scope"] != scope
            or set(p["source"]) != SOURCE_FIELDS
            or not same_source(p["source"], source)
            or p["local_verified"] is not True
        ):
            raise RecoveryError(
                "Copy catalogue scope, source or verification is invalid."
            )
        if timestamp(p["recorded_at"]) < timestamp(p["snapshot_at"]):
            raise RecoveryError("Copy record predates its snapshot.")
        manifest = {
            "scope": p["scope"],
            "source": p["source"],
            "snapshot_at": p["snapshot_at"],
            "sha256": p["dump_sha256"],
        }
        if generation(manifest, p["manifest_sha256"]) != p["generation"]:
            raise RecoveryError("Copy generation identity is invalid.")
        safe_path(p["snapshot"])
        if p["ciphertext"] is not None:
            c = p["ciphertext"]
            if (
                set(c) != {"path", "sha256", "bytes", "state"}
                or c["state"] != "queued"
                or Path(c["path"]).suffix != ".age"
            ):
                raise RecoveryError("Invalid encrypted-copy record.")
            safe_path(c["path"])
        rows.append(p)
        digests.append(file_hash(path))
    return rows, hashlib.sha256(canonical(sorted(digests))).hexdigest()


def observation(payload, output_root):
    """Sign explicitly observed Drive metadata, not a claim of successful recovery."""
    if payload.get("kind") != "drive-observation" or payload.get("format") != 1:
        raise RecoveryError("Invalid Drive observation format.")
    timestamp(payload["observed_at"])
    return (
        publish(
            private_root(output_root),
            "observation",
            {"observation.json": canonical(seal(payload, "drive-observation-v1"))},
        )
        / "observation.json"
    )
