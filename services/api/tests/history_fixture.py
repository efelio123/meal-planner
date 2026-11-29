"""Explicit fictional authority for tests; never a production fallback."""

import copy
import threading

from sqlalchemy import text

from meal_planner_api.recovery.authority import Authority
from meal_planner_api.recovery.postgres import IDENTITY_SQL


class MemoryStore:
    def __init__(self):
        self.head, self.records = None, {}
        self.lock = threading.RLock()
        self.fail_stage = None
        self.lose_ack_stage = None

    def run(self, operation, request_id=None):
        with self.lock:
            head, wire, result = operation(
                copy.deepcopy(self.head), copy.deepcopy(self.records.get(request_id))
            )
            stage = wire["header"]["payload"]["stage"] if wire else None
            if stage and stage == self.fail_stage:
                raise OSError("fictional storage failure")
            if head is not None:
                self.head = copy.deepcopy(head)
            if wire is not None:
                self.records[request_id] = copy.deepcopy(wire)
            if stage and stage == self.lose_ack_stage:
                raise OSError("fictional lost acknowledgement")
            return copy.deepcopy(result)

    def view(self):
        with self.lock:
            return copy.deepcopy(self.head), copy.deepcopy(self.records)


class TestCodec:
    """Only transport/state tests use this; native age has separate real tests."""

    def encrypt(self, data):
        return b"fictional-only:" + data

    def decrypt(self, data):
        assert data.startswith(b"fictional-only:")
        return data.removeprefix(b"fictional-only:")


def make_authority(engine, *, scope="synthetic-history", codec=None):
    import json

    with engine.connect() as c:
        source = c.execute(text(IDENTITY_SQL)).scalar_one()
    if isinstance(source, str):
        source = json.loads(source)
    result = Authority(
        MemoryStore(),
        codec or TestCodec(),
        scope=scope,
        source=source,
        epoch="synthetic-epoch",
    )
    result.initialize()
    return result
