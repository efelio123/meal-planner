"""Encrypted, transactionally checkpointed off-host deletion authority."""

import hashlib
import hmac
import json
import re
import subprocess
from uuid import UUID, uuid4

from .artifacts import (
    RecoveryError,
    canonical,
    file_hash,
    publish,
    read_json,
    safe_path,
    seal,
    secret,
    timestamp,
    unseal,
    utc_now,
)
from .daily import check_age

LIMIT = 256 * 1024
MAX_RECORDS = 512
STAGES = {"prepared": 0, "accepted": 1, "completed": 2}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def intent(row):
    return seal(
        {
            k: row[k]
            for k in ("id", "subject_digest", "status_digest", "replay_manifest")
        },
        "deletion-intent-v1",
    )["signature"]


def normalize(row):
    fields = {
        "id",
        "subject_digest",
        "status_digest",
        "provider_subject",
        "state",
        "created_at",
        "completed_at",
        "replay_manifest",
    }
    if set(row) != fields or row["state"] not in {"pending", "completed"}:
        raise RecoveryError("Invalid replay record.")
    result = dict(row)
    result["id"] = str(UUID(str(row["id"])))
    for key in ["created_at", "completed_at"]:
        if result[key] is not None:
            result[key] = timestamp(str(result[key])).isoformat()
    if (
        (
            result["state"] == "completed"
            and (
                result["provider_subject"] is not None or result["completed_at"] is None
            )
        )
        or (
            result["state"] == "pending"
            and (not result["provider_subject"] or result["completed_at"] is not None)
        )
        or not re.fullmatch(r"[0-9a-f]{64}", result["subject_digest"])
        or not re.fullmatch(r"[0-9a-f]{64}", result["status_digest"])
    ):
        raise RecoveryError("Invalid deletion state or identity digests.")
    if len(canonical(result)) > LIMIT // 2:
        raise RecoveryError("Deletion instructions exceed the reviewed size bound.")
    return result


class AgeCodec:
    def __init__(self, config):
        self.config = config
        check_age(config["age_executable"], config["age_sha256"])
        if not re.fullmatch(r"age1[a-z0-9]{50,100}", config["recipient"]):
            raise RecoveryError("Only a native age recipient is supported.")

    def _run(self, args, data):
        cfg = self.config
        if file_hash(cfg["age_executable"]) != cfg["age_sha256"]:
            raise RecoveryError("Encryption executable changed.")
        try:
            result = subprocess.run(
                [str(safe_path(cfg["age_executable"])), *args],
                input=data,
                capture_output=True,
                check=True,
                timeout=5,
            ).stdout
        except (OSError, subprocess.SubprocessError):
            raise RecoveryError("Recovery encryption operation failed.") from None
        if len(result) > LIMIT:
            raise RecoveryError("Recovery ciphertext exceeds its bound.")
        return result

    def encrypt(self, data):
        return self._run(["--encrypt", "--recipient", self.config["recipient"]], data)

    def decrypt(self, data):
        from .daily import _native_identity

        identity = _native_identity(self.config["identity_file"])
        return self._run(["--decrypt", "--identity", str(identity)], data)


class Authority:
    """Store callbacks contain cloud operations only; SQL/provider work is outside."""

    def __init__(self, store, codec, *, scope, source, epoch):
        if (
            not scope
            or not epoch
            or set(source) != {"database", "system_id", "revision", "major"}
        ):
            raise RecoveryError("Recovery source configuration is incomplete.")
        self.store, self.codec = store, codec
        self.scope, self.source, self.epoch = scope, source, epoch

    def _head(self, document):
        if document is None:
            raise RecoveryError("Recovery authority has not been initialized.")
        p = unseal(document, "deletion-authority-v1")
        if (
            p.get("format") != 1
            or p.get("scope") != self.scope
            or p.get("source") != self.source
            or p.get("epoch") != self.epoch
            or not isinstance(p.get("sequence"), int)
            or p["sequence"] < 0
            or len(p.get("entries", {})) > MAX_RECORDS
        ):
            raise RecoveryError("Recovery authority identity/checkpoint is invalid.")
        return p

    def initialize(self):
        """Explicit operator-only setup. Never called by account-deletion requests."""

        def create(head, record):
            if head is not None:
                raise RecoveryError("Recovery authority already exists.")
            p = {
                "format": 1,
                "scope": self.scope,
                "source": self.source,
                "epoch": self.epoch,
                "sequence": 0,
                "entries": {},
                "fence": None,
            }
            return seal(p, "deletion-authority-v1"), None, True

        return self.store.run(create)

    def _wire(self, row, stage):
        row = normalize(row)
        if (stage == "completed") != (row["state"] == "completed"):
            raise RecoveryError("Publication stage differs from deletion state.")
        data = self.codec.encrypt(canonical(seal(row, "deletion-record-v1")))
        p = {
            "format": 1,
            "scope": self.scope,
            "source": self.source,
            "epoch": self.epoch,
            "id": row["id"],
            "stage": stage,
            "opened_at": row["created_at"],
            "intent": intent(row),
            "body": seal(row, "deletion-body-v1")["signature"],
            "cipher_sha256": sha(data),
        }
        return {"header": seal(p, "deletion-wire-v1"), "ciphertext": data}

    def _read_wire(self, wire):
        if not isinstance(wire, dict) or set(wire) != {"header", "ciphertext"}:
            raise RecoveryError("Missing recovery record.")
        p = unseal(wire["header"], "deletion-wire-v1")
        if (
            p.get("format") != 1
            or p.get("scope") != self.scope
            or p.get("source") != self.source
            or p.get("epoch") != self.epoch
            or p.get("stage") not in STAGES
            or not isinstance(wire["ciphertext"], bytes)
            or len(wire["ciphertext"]) > LIMIT
            or sha(wire["ciphertext"]) != p.get("cipher_sha256")
        ):
            raise RecoveryError("Recovery record identity/hash is invalid.")
        return p

    def publish(self, row, stage):
        row = normalize(row)
        wire = self._wire(row, stage)
        proposed = self._read_wire(wire)

        def update(document, old_wire):
            head = self._head(document)
            if head["fence"] is not None:
                raise RecoveryError("Recovery review is in progress.")
            old = head["entries"].get(row["id"])
            if old:
                current = self._read_wire(old_wire)
                if current != old or current["intent"] != proposed["intent"]:
                    raise RecoveryError("Conflicting recovery request.")
                if STAGES[current["stage"]] > STAGES[stage]:
                    raise RecoveryError("Recovery state cannot regress.")
                if current["stage"] == stage:
                    # Randomized age output may differ on an idempotent retry.
                    if stage != "prepared" and current["body"] != proposed["body"]:
                        raise RecoveryError("Conflicting recovery receipt.")
                    return None, None, current
            elif stage != "prepared" or old_wire is not None:
                raise RecoveryError(
                    "Accepted deletion lacks its prepared recovery record."
                )
            if old is None and len(head["entries"]) >= MAX_RECORDS:
                raise RecoveryError(
                    "Recovery history needs a reviewed retention update."
                )
            head["entries"][row["id"]] = proposed
            head["sequence"] += 1
            return seal(head, "deletion-authority-v1"), wire, proposed

        expected = self.store.run(update, row["id"])

        # Independent readback. A lost acknowledgement never counts as success.
        def check(document, stored):
            head = self._head(document)
            actual = self._read_wire(stored)
            if (
                head["fence"] is not None
                or head["entries"].get(row["id"]) != actual
                or actual != expected
            ):
                raise RecoveryError("Recovery readback differs from its checkpoint.")
            return None, None, actual

        return self.store.run(check, row["id"])

    def fence(self):
        token = uuid4().hex

        def lock(document, record):
            head = self._head(document)
            if head["fence"] is not None or any(
                e["stage"] == "prepared" for e in head["entries"].values()
            ):
                raise RecoveryError("Unresolved recovery operations require review.")
            head["fence"] = token
            head["sequence"] += 1
            return seal(head, "deletion-authority-v1"), None, token

        self.store.run(lock)
        return token

    def health(self):
        def inspect(document, record):
            head = self._head(document)
            opened = [
                p["opened_at"]
                for p in head["entries"].values()
                if p["stage"] == "prepared"
            ]
            return (
                None,
                None,
                {
                    "sequence": head["sequence"],
                    "open_operations": len(opened),
                    "oldest_open_at": min(opened, key=timestamp) if opened else None,
                    "recovery_fenced": head["fence"] is not None,
                },
            )

        return self.store.run(inspect)

    def current(self, token, expected=None):
        document, records = self.store.view()
        head = self._head(document)
        if head["fence"] != token or token is None:
            raise RecoveryError("An authoritative recovery fence is required.")
        if set(records) != set(head["entries"]):
            raise RecoveryError("Recovery record set is incomplete.")
        for identifier, wire in records.items():
            p = self._read_wire(wire)
            if p != head["entries"][identifier] or p["stage"] == "prepared":
                raise RecoveryError("Recovery history has unresolved operations.")
        if expected is not None and sha(canonical(document)) != expected:
            raise RecoveryError("Recovery authority changed during review.")
        return document, records

    def export(self, token, journal_root, checkpoint_root):
        document, records = self.current(token)
        rows = []
        for wire in records.values():
            meta = self._read_wire(wire)
            raw = self.codec.decrypt(wire["ciphertext"])
            row = normalize(unseal(json.loads(raw), "deletion-record-v1"))
            if (
                row["id"] != meta["id"]
                or intent(row) != meta["intent"]
                or seal(row, "deletion-body-v1")["signature"] != meta["body"]
                or (meta["stage"] == "completed") != (row["state"] == "completed")
            ):
                raise RecoveryError(
                    "Decrypted recovery record differs from checkpoint."
                )
            rows.append(row)
        body = json.dumps(
            sorted(rows, key=lambda p: p["id"]), sort_keys=True, separators=(",", ":")
        )
        at = utc_now().isoformat()
        authority = {
            "epoch": self.epoch,
            "sequence": document["payload"]["sequence"],
            "head_sha256": sha(canonical(document)),
            "fence": token,
        }
        p = {
            "format": 1,
            "scope": self.scope,
            "source": self.source,
            "exported_at": at,
            "record_count": len(rows),
            "authority": authority,
            "ledger": {
                "records": body,
                "signature": hmac.new(
                    secret(), ("restore-ledger:" + body).encode(), hashlib.sha256
                ).hexdigest(),
            },
        }
        signed = seal(p, "recovery-journal-v1")
        cp = {k: v for k, v in p.items() if k != "ledger"}
        cp["journal_sha256"] = sha(canonical(signed))
        a, b = safe_path(journal_root), safe_path(checkpoint_root)
        if a == b or a in b.parents or b in a.parents:
            raise RecoveryError(
                "Recovery checkpoint and journal roots must be independent."
            )
        ledger = (
            publish(a, "journal", {"ledger.json": canonical(signed)}) / "ledger.json"
        )
        checkpoint = (
            publish(
                b,
                "checkpoint",
                {"checkpoint.json": canonical(seal(cp, "recovery-checkpoint-v1"))},
            )
            / "checkpoint.json"
        )
        self.current(token, authority["head_sha256"])
        return ledger, checkpoint, authority


class FirestoreStore:
    """Pinned public GAPIC APIs, explicit deadlines and no ambient credentials."""

    def __init__(self, config):
        import os

        from google.cloud.firestore_v1.services.firestore import FirestoreClient
        from google.oauth2 import service_account

        if (
            os.environ.get("FIRESTORE_EMULATOR_HOST")
            or not re.fullmatch(r"[a-z][a-z0-9-]{4,61}[a-z0-9]", config["project"])
            or config["database"] != "(default)"
            or not re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", config["authority_id"])
        ):
            raise RecoveryError("Invalid or ambient recovery routing.")
        credentials_file = safe_path(config["credentials_file"])
        if os.name != "nt" and credentials_file.stat().st_mode & 0o077:
            raise RecoveryError("Recovery credentials must be owner-private.")
        data = read_json(credentials_file)
        if data.get("project_id") != config["project"]:
            raise RecoveryError(
                "Credential project differs from pinned recovery project."
            )
        credentials = service_account.Credentials.from_service_account_file(
            str(credentials_file), scopes=["https://www.googleapis.com/auth/datastore"]
        )
        self.client = FirestoreClient(
            credentials=credentials,
            client_options={"api_endpoint": "firestore.googleapis.com"},
        )
        self.database = f"projects/{config['project']}/databases/(default)"
        self.root = (
            self.database + "/documents/deletion_authorities/" + config["authority_id"]
        )

    def _call(self, name, request, end):
        from time import monotonic

        remaining = end - monotonic()
        if remaining <= 0:
            raise RecoveryError("Recovery storage deadline exceeded.")
        return getattr(self.client, name)(
            request=request, retry=None, timeout=min(3, remaining)
        )

    def _get(self, name, tx, end):
        from google.api_core.exceptions import NotFound

        try:
            return self._call("get_document", {"name": name, "transaction": tx}, end)
        except NotFound:
            return None

    def _execute(self, function, *, read_only=False):
        from time import monotonic

        end, tx, committed = monotonic() + 8, None, False
        try:
            options = {"read_only": {}} if read_only else {"read_write": {}}
            tx = self._call(
                "begin_transaction",
                {
                    "database": self.database,
                    "options": options,
                },
                end,
            ).transaction
            result, writes = function(tx, end)
            self._call(
                "commit",
                {
                    "database": self.database,
                    "transaction": tx,
                    "writes": writes,
                },
                end,
            )
            committed = True
            return result
        except Exception:  # noqa: BLE001 - do not leak RPC payloads/credential errors
            raise RecoveryError(
                "Recovery storage is unavailable or unconfirmed."
            ) from None
        finally:
            if tx and not committed:
                try:
                    self.client.rollback(
                        request={"database": self.database, "transaction": tx},
                        retry=None,
                        timeout=1,
                    )
                except Exception:  # noqa: BLE001, S110 - preserve uncertainty; never log RPC data
                    pass  # An ambiguous write remains unresolved, never treated as success.

    def run(self, operation, request_id=None):
        from google.cloud.firestore_v1 import types

        def execute(tx, end):
            doc = self._get(self.root, tx, end)
            name = (
                self.root + "/records/" + str(UUID(request_id)) if request_id else None
            )
            stored = self._get(name, tx, end) if name else None
            head = (
                json.loads(doc.fields["signed"].string_value)
                if doc is not None
                else None
            )
            record = (
                None
                if stored is None
                else {
                    "header": json.loads(stored.fields["header"].string_value),
                    "ciphertext": stored.fields["ciphertext"].bytes_value,
                }
            )
            next_head, next_record, result = operation(head, record)
            writes = []
            if next_head is not None:
                writes.append(
                    types.Write(
                        update=types.Document(
                            name=self.root,
                            fields={
                                "signed": types.Value(
                                    string_value=canonical(next_head).decode()
                                )
                            },
                        )
                    )
                )
            if next_record is not None:
                writes.append(
                    types.Write(
                        update=types.Document(
                            name=name,
                            fields={
                                "header": types.Value(
                                    string_value=canonical(
                                        next_record["header"]
                                    ).decode()
                                ),
                                "ciphertext": types.Value(
                                    bytes_value=next_record["ciphertext"]
                                ),
                            },
                        )
                    )
                )
            return result, writes

        return self._execute(execute)

    def view(self):
        from time import monotonic

        from google.cloud.firestore_v1 import types

        def execute(tx, end):
            doc = self._get(self.root, tx, end)
            if doc is None:
                raise RecoveryError("Recovery checkpoint is missing.")
            query = types.StructuredQuery(
                from_=[
                    types.StructuredQuery.CollectionSelector(collection_id="records")
                ],
                limit=MAX_RECORDS + 1,
            )
            result = self._call(
                "run_query",
                {
                    "parent": self.root,
                    "transaction": tx,
                    "structured_query": query,
                },
                end,
            )
            records = {}
            for response in result:
                if monotonic() > end:
                    raise RecoveryError("Recovery history read timed out.")
                if not response.document.name:
                    continue
                p = response.document
                records[p.name.rsplit("/", 1)[-1]] = {
                    "header": json.loads(p.fields["header"].string_value),
                    "ciphertext": p.fields["ciphertext"].bytes_value,
                }
                if len(records) > MAX_RECORDS:
                    raise RecoveryError("Recovery history exceeds the reviewed bound.")
            return (json.loads(doc.fields["signed"].string_value), records), []

        return self._execute(execute, read_only=True)


def configured():
    import os

    path = os.environ.get("ACCOUNT_DELETION_HISTORY_CONFIG")
    if not path:
        raise RecoveryError("Independent deletion recovery is not configured.")
    config = read_json(path)
    return Authority(
        FirestoreStore(config),
        AgeCodec(config),
        scope=config["scope"],
        source=config["source"],
        epoch=config["epoch"],
    )
