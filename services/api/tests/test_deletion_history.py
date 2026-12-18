"""Fictional authority state and SDK transport; no credentials or live provider."""

import copy
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import pytest
from history_fixture import MemoryStore
from history_fixture import TestCodec as FictionalCodec

from meal_planner_api.recovery import artifacts as a
from meal_planner_api.recovery import authority as h


@pytest.fixture
def world(monkeypatch):
    monkeypatch.setenv("ACCOUNT_DELETION_SECRET", "synthetic-history-" + uuid4().hex)
    store = MemoryStore()
    authority = h.Authority(
        store,
        FictionalCodec(),
        scope="fictional-scope",
        epoch="fictional-epoch",
        source={
            "database": "fictional",
            "system_id": "42",
            "major": 17,
            "revision": "deletion_history",
        },
    )
    authority.initialize()
    row = {
        "id": str(uuid4()),
        "subject_digest": "a" * 64,
        "status_digest": "b" * 64,
        "provider_subject": "synthetic-subject",
        "state": "pending",
        "created_at": a.utc_now().isoformat(),
        "completed_at": None,
        "replay_manifest": {"actor_id": str(uuid4()), "choices": []},
    }
    return authority, store, row


def finish(authority, row):
    authority.publish(row, "prepared")
    authority.publish(row, "accepted")
    completed = {
        **row,
        "state": "completed",
        "provider_subject": None,
        "completed_at": a.utc_now().isoformat(),
    }
    authority.publish(completed, "completed")
    return completed


def test_prepare_is_an_open_fence_and_completion_removes_current_provider_payload(
    world,
):
    authority, store, row = world
    authority.publish(row, "prepared")
    with pytest.raises(a.RecoveryError, match="Unresolved"):
        authority.fence()
    authority.publish(row, "accepted")
    completed = {
        **row,
        "state": "completed",
        "provider_subject": None,
        "completed_at": a.utc_now().isoformat(),
    }
    authority.publish(completed, "completed")
    assert (
        row["provider_subject"].encode() not in store.records[row["id"]]["ciphertext"]
    )
    token = authority.fence()
    head, records = authority.current(token)
    assert len(records) == 1 and head["payload"]["sequence"] == 4
    with pytest.raises(a.RecoveryError):
        authority.publish(row, "accepted")


def test_ambiguous_prepare_ack_requires_same_id_reconciliation(world):
    authority, store, row = world
    store.lose_ack_stage = "prepared"
    with pytest.raises(OSError):
        authority.publish(row, "prepared")
    assert len(store.records) == 1
    store.lose_ack_stage = None
    retried = {**row, "created_at": a.utc_now().isoformat()}
    authority.publish(retried, "prepared")
    assert store.head["payload"]["sequence"] == 1
    authority.publish(retried, "accepted")
    assert store.head["payload"]["sequence"] == 2


def test_duplicate_and_concurrent_publication_is_idempotent(world):
    authority, store, row = world
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: authority.publish(row, "prepared"), range(4)))
    assert store.head["payload"]["sequence"] == 1
    authority.publish(row, "accepted")
    for field, value in [
        ("subject_digest", "c" * 64),
        ("replay_manifest", {"actor_id": "different", "choices": []}),
    ]:
        with pytest.raises(a.RecoveryError):
            authority.publish({**row, field: value}, "accepted")
    with pytest.raises(a.RecoveryError):
        authority.publish(row, "prepared")


@pytest.mark.parametrize(
    "damage",
    [
        "missing_record",
        "extra_record",
        "ciphertext",
        "header",
        "head",
        "epoch",
        "source",
        "fence",
    ],
)
def test_recovery_rejects_incomplete_or_changed_authority(world, damage):
    authority, store, row = world
    finish(authority, row)
    token = authority.fence()
    if damage == "missing_record":
        store.records.clear()
    elif damage == "extra_record":
        store.records["unknown"] = copy.deepcopy(store.records[row["id"]])
    elif damage == "ciphertext":
        store.records[row["id"]]["ciphertext"] += b"bad"
    elif damage == "header":
        store.records[row["id"]]["header"]["payload"]["stage"] = "prepared"
    elif damage == "head":
        store.head["payload"]["sequence"] += 1
    elif damage == "epoch":
        authority.epoch = "wrong-epoch"
    elif damage == "source":
        authority.source = {**authority.source, "system_id": "wrong"}
    else:
        token = "wrong-fence"
    with pytest.raises(a.RecoveryError):
        authority.current(token)


def test_offline_export_is_bound_to_current_fenced_head(world, tmp_path):
    authority, store, row = world
    finish(authority, row)
    token = authority.fence()
    ledger, checkpoint, proof = authority.export(
        token, tmp_path / "journals", tmp_path / "checkpoints"
    )
    document = a.unseal(a.read_json(ledger), "recovery-journal-v1")
    rows = json.loads(document["ledger"]["records"])
    assert rows[0]["state"] == "completed" and rows[0]["provider_subject"] is None
    assert (
        a.unseal(a.read_json(checkpoint), "recovery-checkpoint-v1")["authority"]
        == proof
    )
    old = proof["head_sha256"]
    changed = copy.deepcopy(store.head["payload"])
    changed["sequence"] += 1
    store.head = a.seal(changed, "deletion-authority-v1")
    with pytest.raises(a.RecoveryError, match="changed"):
        authority.current(token, old)


def test_no_implicit_setup_or_unconfigured_fallback(world, monkeypatch):
    authority, store, row = world
    store.head = None
    with pytest.raises(a.RecoveryError, match="initialized"):
        authority.publish(row, "prepared")
    monkeypatch.delenv("ACCOUNT_DELETION_HISTORY_CONFIG", raising=False)
    with pytest.raises(a.RecoveryError, match="configured"):
        h.configured()


def test_history_size_and_payload_limits_refuse_before_mutation(world, monkeypatch):
    authority, store, row = world
    monkeypatch.setattr(h, "MAX_RECORDS", 1)
    authority.publish(row, "prepared")
    with pytest.raises(a.RecoveryError, match="retention"):
        authority.publish({**row, "id": str(uuid4())}, "prepared")
    with pytest.raises(a.RecoveryError, match="size"):
        authority.publish(
            {**row, "replay_manifest": {"choices": ["x" * h.LIMIT]}}, "prepared"
        )
    assert len(store.records) == 1


def test_native_age_ciphertext_survives_independent_key_copy(world, tmp_path):
    executable = os.environ.get("RECOVERY_AGE_EXECUTABLE")
    if not executable:
        pytest.skip("Explicit native age path required")
    root = a.private_root(tmp_path / "private")
    identity = root / "identity"
    keygen = Path(executable).with_name(
        "age-keygen.exe" if os.name == "nt" else "age-keygen"
    )
    subprocess.run([str(keygen), "-o", str(identity)], check=True, capture_output=True)
    identity.chmod(0o600)
    recipient = subprocess.check_output(
        [str(keygen), "-y", str(identity)], text=True
    ).strip()
    authority, store, row = world
    authority.codec = h.AgeCodec(
        {
            "age_executable": executable,
            "age_sha256": a.file_hash(executable),
            "recipient": recipient,
        }
    )
    finish(authority, row)
    assert row["subject_digest"].encode() not in store.records[row["id"]]["ciphertext"]
    copy_key = root / "independent-identity"
    a.private_file(copy_key, identity.read_bytes())
    identity.unlink()
    authority.codec.config["identity_file"] = str(copy_key)
    token = authority.fence()
    ledger, _, _ = authority.export(token, root / "journal", root / "checkpoint")
    assert a.unseal(a.read_json(ledger), "recovery-journal-v1")["record_count"] == 1


class FakeRpc:
    """Uses actual SDK protobufs, with a transaction snapshot and no network."""

    def __init__(self):
        self.docs, self.calls, self.views = {}, [], {}
        self.failed = None

    def begin_transaction(self, *, request, retry, timeout):
        from google.cloud.firestore_v1 import types

        self.calls.append(("begin", retry, timeout))
        tx = uuid4().bytes
        self.views[tx] = copy.deepcopy(self.docs)
        return types.BeginTransactionResponse(transaction=tx)

    def get_document(self, *, request, retry, timeout):
        from google.api_core.exceptions import (
            NotFound,
            PermissionDenied,
            ResourceExhausted,
        )

        self.calls.append(("get", retry, timeout))
        if self.failed == "permission":
            raise PermissionDenied("synthetic denial")
        if self.failed == "quota":
            raise ResourceExhausted("synthetic quota")
        doc = self.views[request["transaction"]].get(request["name"])
        if doc is None:
            raise NotFound("synthetic missing document")
        return copy.deepcopy(doc)

    def commit(self, *, request, retry, timeout):
        from google.cloud.firestore_v1 import types

        self.calls.append(("commit", retry, timeout))
        for write in request["writes"]:
            self.docs[write.update.name] = copy.deepcopy(write.update)
        if request["writes"] and self.failed == "after_commit":
            from google.api_core.exceptions import DeadlineExceeded

            self.failed = None
            raise DeadlineExceeded("synthetic lost commit acknowledgement")
        return types.CommitResponse()

    def rollback(self, *, request, retry, timeout):
        self.calls.append(("rollback", retry, timeout))

    def run_query(self, *, request, retry, timeout):
        from google.cloud.firestore_v1 import types

        self.calls.append(("query", retry, timeout))
        return iter(
            types.RunQueryResponse(document=doc)
            for name, doc in self.views[request["transaction"]].items()
            if name.startswith(request["parent"] + "/records/")
        )


def test_real_sdk_transport_shapes_deadlines_and_no_retries(world):
    authority, _, row = world
    store = object.__new__(h.FirestoreStore)
    store.client = FakeRpc()
    store.database = "projects/fictional-project/databases/(default)"
    store.root = store.database + "/documents/deletion_authorities/fictional"
    authority.store = store
    authority.initialize()
    finish(authority, row)
    token = authority.fence()
    assert len(authority.current(token)[1]) == 1
    assert all(
        retry is None and 0 < timeout <= 3 for _, retry, timeout in store.client.calls
    )
    store.client.failed = "permission"
    with pytest.raises(a.RecoveryError):
        authority.current(token)
    assert store.client.calls[-1][0] == "rollback"


@pytest.mark.parametrize("failure", ["permission", "quota", "after_commit"])
def test_sdk_storage_failure_never_becomes_a_successful_prepare(world, failure):
    authority, _, row = world
    store = object.__new__(h.FirestoreStore)
    store.client = FakeRpc()
    store.database = "projects/fictional-project/databases/(default)"
    store.root = store.database + "/documents/deletion_authorities/fictional"
    authority.store = store
    authority.initialize()
    store.client.failed = failure
    with pytest.raises(a.RecoveryError, match="unconfirmed"):
        authority.publish(row, "prepared")
    store.client.failed = None
    assert authority.health()["open_operations"] == (
        1 if failure == "after_commit" else 0
    )
    authority.publish(row, "prepared")  # Same ID safely reconciles an uncertain commit.
    assert authority.health()["open_operations"] == 1
