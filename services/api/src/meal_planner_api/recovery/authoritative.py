"""Operator-only fenced recovery; no database or service activation."""

import os
from contextlib import contextmanager

from .artifacts import RecoveryError, safe_path
from .authority import AgeCodec, Authority, FirestoreStore
from .journal import restore_check


def from_config(config):
    try:
        return Authority(
            FirestoreStore(config),
            AgeCodec(config),
            scope=config["scope"],
            source=config["source"],
            epoch=config["epoch"],
        )
    except Exception:  # noqa: BLE001 - credential/configuration errors must be bounded
        raise RecoveryError(
            "Independent recovery configuration is unavailable."
        ) from None


@contextmanager
def operator(config):
    key_file = safe_path(config["key_file"])
    if os.name != "nt" and key_file.stat().st_mode & 0o077:
        raise RecoveryError("Recovery key must be private.")
    previous = os.environ.get("ACCOUNT_DELETION_SECRET")
    key = key_file.read_text().strip()
    if len(key) < 32:
        raise RecoveryError("Recovery key is missing.")
    os.environ["ACCOUNT_DELETION_SECRET"] = key
    try:
        yield from_config(config)
    finally:
        if previous is None:
            os.environ.pop("ACCOUNT_DELETION_SECRET", None)
        else:
            os.environ["ACCOUNT_DELETION_SECRET"] = previous


def recover(authority, token, snapshot, journal_root, checkpoint_root, **kwargs):
    ledger, checkpoint, proof = authority.export(token, journal_root, checkpoint_root)
    result = restore_check(
        snapshot_root=snapshot,
        journal_file=ledger,
        checkpoint_file=checkpoint,
        scope=authority.scope,
        **kwargs,
    )
    authority.current(token, proof["head_sha256"])
    return {
        **result,
        "authoritative_history_verified": True,
        "ready_for_operator_review": True,
        "activated": False,
        "authority_sequence": proof["sequence"],
        "fence_remains_held": True,
    }
