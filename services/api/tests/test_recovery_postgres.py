"""Opt-in real dump/restore tests. Every DB is a newly owned network-none container."""

import json
import os
from pathlib import Path
from uuid import uuid4

import pytest

from meal_planner_api.recovery import artifacts as a
from meal_planner_api.recovery.journal import (
    publish_journal,
    restore_check,
)
from meal_planner_api.recovery.postgres import (
    IDENTITY_SQL,
    Docker,
    OwnedRestore,
    Source,
    backup,
    fingerprints,
)

pytestmark = pytest.mark.skipif(
    os.environ.get("MEAL_PLANNER_RECOVERY_TESTS") != "1",
    reason="Explicit disposable Docker recovery-test opt-in required",
)
ROOT = Path(__file__).resolve().parents[3]


def fixture_task(target, task, **extra):
    target.guard()
    args = [
        "run",
        "--rm",
        "-i",
        "--network",
        "container:" + target.container_id,
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--tmpfs",
        "/tmp:rw,noexec,nosuid,size=64m",
        "--mount",
        "type=bind,source=" + str(ROOT) + ",target=/recovery,readonly",
        "-e",
        "PYTHONDONTWRITEBYTECODE=1",
        "-e",
        "PYTHONPATH=/recovery/services/api/src",
        "-w",
        "/recovery/services/api",
        "--entrypoint",
        "/app/services/api/.venv/bin/python",
        target.runner_image,
        "/recovery/services/api/tests/recovery_fixture.py",
    ]
    return json.loads(
        target.docker.run(
            args,
            data=a.canonical(
                {"run": target.token, "task": task, "key": a.secret().decode(), **extra}
            ),
        )
    )


@pytest.fixture
def world(tmp_path, monkeypatch):
    monkeypatch.setenv(
        "ACCOUNT_DELETION_SECRET", "synthetic-restore-only-" + uuid4().hex
    )
    docker = Docker()
    pg = os.environ["RECOVERY_POSTGRES_IMAGE"]
    runner = os.environ["RECOVERY_RUNNER_IMAGE"]
    with OwnedRestore(docker, pg, runner, ROOT) as source:
        # Back up a real populated older schema; recovery must migrate offline.
        fixture_task(source, "migrate", revision="widget_devices")
        ids = fixture_task(source, "seed")
        with source.session() as session:
            identity = json.loads(session.query(IDENTITY_SQL))
        config = Source(
            source.container_id,
            "meal_planner_recovery",
            "postgres",
            "synthetic-recovery",
            "widget_devices",
            identity["system_id"],
        )
        yield {
            "docker": docker,
            "source": source,
            "config": config,
            "ids": ids,
            "pg": pg,
            "runner": runner,
            "root": tmp_path,
        }


def export_after_deletion(w, **kwargs):
    fixture_task(w["source"], "migrate")
    fixture_task(w["source"], "delete", ids=w["ids"], **kwargs)
    config = Source(
        w["config"].container,
        w["config"].database,
        "postgres",
        w["config"].scope,
        "merge_store_sections",
        w["config"].system_id,
    )
    return config, publish_journal(
        w["docker"], config, w["root"] / "journals", w["root"] / "witnesses"
    )


def recovery_input(snapshot, journal, checkpoint, scope):
    return {
        "manifest": a.read_json(snapshot / "manifest.json"),
        "journal": a.read_json(journal),
        "checkpoint": a.read_json(checkpoint),
        "key": a.secret().decode(),
        "scope": scope,
        "max_age_seconds": 3600,
    }


def test_real_dump_source_loss_migration_replay_and_handoffs(world):
    w = world
    snap = backup(w["docker"], w["config"], w["root"] / "snapshots")
    config, (journal, checkpoint) = export_after_deletion(w)
    # Original database/container/volume are gone, not merely rows reconstructed.
    w["source"].close()
    payload = a.verify_backup(snap)
    with OwnedRestore(w["docker"], w["pg"], w["runner"], ROOT) as target:
        target.restore(snap / "backup.dump")
        with target.session() as session:
            assert fingerprints(session) == payload["fingerprints"]
        result = target.worker(recovery_input(snap, journal, checkpoint, config.scope))
        assert result["offline_replay_verified"] and not result["activated"]
        assert (
            result["replay"]["reapplied"] == 3
            and result["repeat_replay"]["reapplied"] == 0
        )
        assert result["provider_calls"] == 0
        with target.session() as session:
            ids = w["ids"]
            assert session.query("SELECT count(*) FROM users") == "1"
            assert session.query("SELECT count(*) FROM widget_devices") == "0"
            for kind in ["handoff", "remove"]:
                member = ids["successors"][kind]
                assert (
                    session.query(
                        f"SELECT role FROM household_members WHERE id='{member}'"
                    )
                    == "owner"
                )
            kept, removed, sole = [
                ids["foods"][k] for k in ["handoff", "remove", "sole"]
            ]
            assert (
                session.query(
                    f"SELECT created_by_user_id IS NULL FROM catalog_items WHERE id='{kept}'"
                )
                == "t"
            )
            assert (
                session.query(
                    f"SELECT count(*) FROM catalog_items WHERE id IN ('{removed}','{sole}')"
                )
                == "0"
            )
            assert (
                session.query(
                    f"SELECT count(*) FROM households WHERE id='{ids['homes']['sole']}'"
                )
                == "0"
            )
            assert (
                session.query(
                    f"SELECT needs_review FROM household_recipes WHERE id='{ids['dependents']['remove']}'"
                )
                == "t"
            )
    report = restore_check(
        w["docker"],
        snap,
        journal,
        checkpoint,
        scope=config.scope,
        postgres_image=w["pg"],
        runner_image=w["runner"],
        code_root=ROOT,
    )
    assert report["disposable_target_removed"] and report["snapshot_fingerprints_match"]
    assert report["offline_replay_verified"] and not report["activated"]


def test_old_pending_receipt_advances_to_completed_without_resurrection(world):
    w = world
    config, _ = export_after_deletion(w, pending=True, kinds=["sole"])
    snap = backup(w["docker"], config, w["root"] / "snapshots")
    fixture_task(w["source"], "finish_pending")
    journal, checkpoint = publish_journal(
        w["docker"], config, w["root"] / "fresh-journals", w["root"] / "fresh-witnesses"
    )
    w["source"].close()
    result = restore_check(
        w["docker"],
        snap,
        journal,
        checkpoint,
        scope=config.scope,
        postgres_image=w["pg"],
        runner_image=w["runner"],
        code_root=ROOT,
    )
    assert result["replay"]["reapplied"] == 0
    assert result["offline_replay_verified"]


def test_pending_cleanup_is_recovered_without_provider_calls(world):
    w = world
    snap = backup(w["docker"], w["config"], w["root"] / "snapshots")
    config, (journal, checkpoint) = export_after_deletion(w, pending=True)
    result = restore_check(
        w["docker"],
        snap,
        journal,
        checkpoint,
        scope=config.scope,
        postgres_image=w["pg"],
        runner_image=w["runner"],
        code_root=ROOT,
    )
    assert result["replay"]["reapplied"] == 3 and result["provider_calls"] == 0


def test_missing_successor_aborts_replay_transaction(world):
    w = world
    snap = backup(w["docker"], w["config"], w["root"] / "snapshots")
    config, (journal, checkpoint) = export_after_deletion(w)
    with OwnedRestore(w["docker"], w["pg"], w["runner"], ROOT) as target:
        target.restore(snap / "backup.dump")
        with target.session() as session:
            member = w["ids"]["successors"]["handoff"]
            session.query(f"DELETE FROM household_members WHERE id='{member}';")
        with pytest.raises(a.RecoveryError):
            target.worker(recovery_input(snap, journal, checkpoint, config.scope))
        with target.session() as session:
            assert session.query("SELECT count(*) FROM users") == "4"


def test_concurrent_live_write_does_not_invalidate_exported_snapshot(
    world, monkeypatch
):
    w = world
    import meal_planner_api.recovery.postgres as pg

    original = pg.fingerprints

    def fingerprint_and_change(session):
        result = original(session)
        with w["source"].session() as concurrent:
            concurrent.query("UPDATE households SET name='Later synthetic edit';")
        return result

    monkeypatch.setattr(pg, "fingerprints", fingerprint_and_change)
    snap = backup(w["docker"], w["config"], w["root"] / "snapshots")
    monkeypatch.setattr(pg, "fingerprints", original)
    with OwnedRestore(w["docker"], w["pg"], w["runner"], ROOT) as target:
        target.restore(snap / "backup.dump")
        with target.session() as session:
            assert fingerprints(session) == a.verify_backup(snap)["fingerprints"]
            assert (
                session.query(
                    "SELECT count(*) FROM households WHERE name='Later synthetic edit'"
                )
                == "0"
            )


def test_failed_export_does_not_publish_checkpoint(world):
    w = world
    # No deletion tables at this revision: fail rather than bless an empty ledger.
    with pytest.raises(a.RecoveryError):
        publish_journal(
            w["docker"], w["config"], w["root"] / "journals", w["root"] / "witnesses"
        )
    assert not list((w["root"] / "witnesses").glob("checkpoint-*"))


def test_restore_refuses_corrupt_and_mismatched_schema(world):
    w = world
    snap = backup(w["docker"], w["config"], w["root"] / "snapshots")
    config, (journal, checkpoint) = export_after_deletion(w)
    args = {
        "scope": config.scope,
        "postgres_image": w["pg"],
        "runner_image": w["runner"],
        "code_root": ROOT,
    }
    # A valid signature is not a replacement for actual restored data checks.
    doc = a.read_json(snap / "manifest.json")
    doc["payload"]["fingerprints"]["schema_sha256"] = "0" * 64
    (snap / "manifest.json").write_bytes(
        a.canonical(a.seal(doc["payload"], "backup-v1"))
    )
    with pytest.raises(a.RecoveryError, match="fingerprints"):
        restore_check(w["docker"], snap, journal, checkpoint, **args)
    with (snap / "backup.dump").open("wb") as file:
        file.write(b"truncated")
    with pytest.raises(a.RecoveryError, match="corrupt"):
        restore_check(w["docker"], snap, journal, checkpoint, **args)


def test_restore_never_overwrites_a_populated_owned_target(world):
    w = world
    snap = backup(w["docker"], w["config"], w["root"] / "snapshots")
    with pytest.raises(a.RecoveryError, match="not empty"):
        w["source"].restore(snap / "backup.dump")
    with w["source"].session() as session:
        assert session.query("SELECT count(*) FROM users") == "4"


def test_wrong_source_identity_cannot_publish_a_backup(world):
    from dataclasses import replace

    w = world
    with pytest.raises(a.RecoveryError, match="identity"):
        backup(
            w["docker"], replace(w["config"], system_id="1"), w["root"] / "snapshots"
        )
    assert not list((w["root"] / "snapshots").glob("snapshot-*"))


def test_pre_deletion_snapshot_check_and_required_journal_gate(world):
    from meal_planner_api.recovery.catalogue import read_copies, record_copy
    from meal_planner_api.recovery.journal import snapshot_check

    w = world
    snap = backup(w["docker"], w["config"], w["root"] / "snapshots")
    kwargs = {
        "scope": w["config"].scope,
        "postgres_image": w["pg"],
        "runner_image": w["runner"],
        "code_root": ROOT,
    }
    result = snapshot_check(w["docker"], snap, **kwargs)
    assert (
        result["snapshot_verified"]
        and not result["deletion_replay_verified"]
        and not result["activated"]
    )
    catalogue = w["root"] / "verified-copies"
    record_copy(catalogue, snap, result)
    records, _ = read_copies(
        catalogue, scope=w["config"].scope, source=a.verify_backup(snap)["source"]
    )
    assert len(records) == 1 and records[0]["local_verified"]
    with pytest.raises(a.RecoveryError, match="scope"):
        snapshot_check(w["docker"], snap, **{**kwargs, "scope": "another-deployment"})
    config, _ = export_after_deletion(w, kinds=["sole"])
    deletion_snapshot = backup(w["docker"], config, w["root"] / "deletion-snapshots")
    with pytest.raises(a.RecoveryError, match="require journal"):
        snapshot_check(w["docker"], deletion_snapshot, **kwargs)


def test_authoritative_native_history_recovers_after_source_loss(world, monkeypatch):
    import base64
    import subprocess

    from history_fixture import MemoryStore

    from meal_planner_api.recovery.authoritative import recover
    from meal_planner_api.recovery.authority import AgeCodec, Authority

    w = world
    executable = os.environ["RECOVERY_AGE_EXECUTABLE"]
    root = a.private_root(w["root"] / "independent-keys")
    identity = root / "identity"
    keygen = Path(executable).with_name("age-keygen")
    subprocess.run([str(keygen), "-o", str(identity)], capture_output=True, check=True)
    identity.chmod(0o600)
    recipient = subprocess.check_output(
        [str(keygen), "-y", str(identity)], text=True
    ).strip()
    copied_identity = root / "independent-identity"
    a.private_file(copied_identity, identity.read_bytes())
    copied_hmac = root / "independent-hmac"
    a.private_file(copied_hmac, a.secret())
    snap = backup(w["docker"], w["config"], w["root"] / "snapshots")
    fixture_task(w["source"], "migrate")
    native = json.loads(os.environ["RECOVERY_LINUX_AGE_CONFIG"])
    cloud = fixture_task(
        w["source"],
        "delete",
        ids=w["ids"],
        scope=w["config"].scope,
        native_age={**native, "recipient": recipient},
        return_history=True,
    )
    # Preserve only fictional encrypted transport data for the Windows-key drill.
    a.private_file(root / "native-cloud-view.json", a.canonical(cloud))
    a.private_file(
        root / "native-drill-context.json",
        a.canonical(
            {
                "snapshot": str(snap),
                "scope": w["config"].scope,
                "recipient": recipient,
            }
        ),
    )
    w["source"].close()
    identity.unlink()
    monkeypatch.setenv("ACCOUNT_DELETION_SECRET", copied_hmac.read_text())
    store = MemoryStore()
    store.head = cloud["head"]
    store.records = {
        k: {"header": v["header"], "ciphertext": base64.b64decode(v["ciphertext"])}
        for k, v in cloud["records"].items()
    }
    authority = Authority(
        store,
        AgeCodec(
            {
                "age_executable": executable,
                "age_sha256": a.file_hash(executable),
                "recipient": recipient,
                "identity_file": str(copied_identity),
            }
        ),
        scope=w["config"].scope,
        source=store.head["payload"]["source"],
        epoch=store.head["payload"]["epoch"],
    )
    token = authority.fence()
    result = recover(
        authority,
        token,
        snap,
        w["root"] / "cloud-journal",
        w["root"] / "cloud-checkpoint",
        docker=w["docker"],
        postgres_image=w["pg"],
        runner_image=w["runner"],
        code_root=ROOT,
    )
    assert (
        result["ready_for_operator_review"] and result["authoritative_history_verified"]
    )
    assert not result["activated"] and result["provider_calls"] == 0
    assert result["deleted_identities_absent"] and result["replay"]["reapplied"] == 3
    assert result["fence_remains_held"]
