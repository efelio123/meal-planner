"""Docker PostgreSQL transport; existing source is read-only, restore is owned."""

import json
import queue
import re
import subprocess
import threading
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from .artifacts import RecoveryError, canonical, seal, utc_now


class Docker:
    def run(self, args, *, data=None, output=None, timeout=300):
        try:
            result = subprocess.run(
                ["docker", *args],
                input=data,
                stdout=output or subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=timeout,
                check=True,
            )
            return result.stdout
        except (subprocess.SubprocessError, OSError):
            raise RecoveryError(
                "Docker/PostgreSQL command failed; no recovery target was activated."
            ) from None

    def inspect(self, name):
        return json.loads(self.run(["inspect", name]))[0]


@dataclass(frozen=True)
class Source:
    container: str
    database: str
    user: str
    scope: str
    revision: str
    system_id: str

    def __post_init__(self):
        for value in (
            self.container,
            self.database,
            self.user,
            self.scope,
            self.revision,
            self.system_id,
        ):
            if not isinstance(value, str) or not re.fullmatch(
                r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}", value
            ):
                raise RecoveryError("Invalid source configuration identifier.")


class Session:
    """Persistent psql transaction keeps an exported snapshot alive for pg_dump."""

    def __init__(self, docker, container, database, user):
        self.docker, self.container, self.database, self.user = (
            docker,
            container,
            database,
            user,
        )

    def __enter__(self):
        self.process = subprocess.Popen(
            [
                "docker",
                "exec",
                "-i",
                self.container,
                "psql",
                "-X",
                "-qAt",
                "--no-password",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                self.user,
                "-d",
                self.database,
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            encoding="utf-8",
        )
        self.lines = queue.Queue()

        def consume():
            try:
                for line in self.process.stdout:
                    self.lines.put(line.rstrip("\r\n"))
            finally:
                self.lines.put(None)

        threading.Thread(target=consume, daemon=True).start()
        try:
            self.query(
                "SET timezone='UTC'; SET DateStyle='ISO, YMD'; SET extra_float_digits=3; SET statement_timeout='90s';"
            )
        except Exception:
            self.__exit__()
            raise
        return self

    def query(self, sql):
        marker = "recovery_" + uuid4().hex
        try:
            statement = sql.rstrip()
            if not statement.endswith(";"):
                statement += ";"
            self.process.stdin.write(statement + "\n\\echo " + marker + "\n")
            self.process.stdin.flush()
            result = []
            size = 0
            while True:
                line = self.lines.get(timeout=100)
                if line is None:
                    raise RecoveryError(
                        "PostgreSQL session ended before completing a recovery check."
                    )
                if line == marker:
                    return "\n".join(result)
                size += len(line)
                if size > 64 * 1024 * 1024:
                    raise RecoveryError(
                        "Recovery query exceeded the bounded output size."
                    )
                result.append(line)
        except (BrokenPipeError, OSError, queue.Empty):
            raise RecoveryError(
                "PostgreSQL recovery session failed or timed out."
            ) from None

    def __exit__(self, *exc):
        # Exit psql itself so an exported source snapshot cannot be orphaned by
        # merely terminating the local Docker CLI. PostgreSQL rolls back on exit.
        try:
            if self.process.poll() is None:
                self.process.stdin.write("\\q\n")
                self.process.stdin.flush()
        except (BrokenPipeError, OSError):
            pass
        finally:
            try:
                self.process.stdin.close()
            except OSError:
                # Windows may flush an already closed child pipe again on close.
                # Continue reaping the child and preserve the original query error.
                pass
        try:
            self.process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()
        self.process.stdout.close()


IDENTITY_SQL = """SELECT json_build_object('database',current_database(),
'system_id',(SELECT system_identifier::text FROM pg_control_system()),
'revision',(SELECT version_num FROM public.alembic_version),
'major',current_setting('server_version_num')::int/10000);"""


def source_session(docker, source):
    # Pin the ID, not a name which could later point at a replacement container.
    container = docker.inspect(source.container)
    return Session(docker, container["Id"], source.database, source.user)


def identity(session, source):
    actual = json.loads(session.query(IDENTITY_SQL))
    if actual != {
        "database": source.database,
        "system_id": source.system_id,
        "revision": source.revision,
        "major": 17,
    }:
        raise RecoveryError(
            "Source identity, schema revision or PostgreSQL major differs from configuration."
        )
    return actual


def fingerprints(session):
    other = session.query(
        "SELECT count(*) FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname NOT IN ('public','information_schema');"
    )
    if other != "0":
        raise RecoveryError(
            "Unexpected application schema; extend the reviewed fingerprint policy first."
        )
    metadata = json.loads(
        session.query("""SELECT json_build_object(
'columns',(SELECT coalesce(json_agg(x ORDER BY x.table_name,x.position),'[]') FROM (
 SELECT c.relname AS table_name,a.attnum AS position,a.attname AS name,
 format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS required,
 pg_get_expr(d.adbin,d.adrelid) AS default_value,a.attidentity AS identity_kind,
 a.attgenerated AS generated,c.relkind,c.relrowsecurity,c.relforcerowsecurity
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
 LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
 WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')) x),
'constraints',(SELECT coalesce(json_agg(x ORDER BY x.table_name,x.name),'[]') FROM (
 SELECT c.relname AS table_name,k.conname AS name,pg_get_constraintdef(k.oid,true) AS definition,k.convalidated AS validated
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
 JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public') x),
'triggers',(SELECT coalesce(json_agg(x ORDER BY x.table_name,x.name),'[]') FROM (
 SELECT c.relname AS table_name,t.tgname AS name,pg_get_triggerdef(t.oid,true) AS definition,t.tgenabled
 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND NOT t.tgisinternal) x),
'sequences',(SELECT coalesce(json_agg(x ORDER BY x.sequencename),'[]') FROM (
 SELECT sequencename,data_type::text,start_value,min_value,max_value,increment_by,cycle,cache_size
 FROM pg_sequences WHERE schemaname='public') x),
'indexes',(SELECT coalesce(json_agg(x ORDER BY x.indexname),'[]') FROM (
 SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public') x),
'policies',(SELECT coalesce(json_agg(x ORDER BY x.tablename,x.policyname),'[]') FROM (
 SELECT tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public') x),
'functions',(SELECT coalesce(json_agg(x ORDER BY x.name,x.arguments),'[]') FROM (
 SELECT p.proname AS name,pg_get_function_identity_arguments(p.oid) AS arguments,pg_get_functiondef(p.oid) AS definition
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind IN ('f','p')) x),
'views',(SELECT coalesce(json_agg(x ORDER BY x.viewname),'[]') FROM (
 SELECT viewname,definition FROM pg_views WHERE schemaname='public') x),
'enums',(SELECT coalesce(json_agg(x ORDER BY x.typname,x.enumsortorder),'[]') FROM (
 SELECT t.typname,e.enumlabel,e.enumsortorder FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid
 JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public') x));""")
    )
    tables = json.loads(
        session.query(
            "SELECT coalesce(json_agg(tablename ORDER BY tablename),'[]') FROM pg_tables WHERE schemaname='public';"
        )
    )
    content = {}
    for table in tables:
        quoted = '"' + table.replace('"', '""') + '"'
        # Rows never leave PostgreSQL. Ordered JSON includes duplicates and nulls.
        content[table] = json.loads(
            session.query(
                """SELECT json_build_object('rows',count(*),'sha256',
 encode(sha256(convert_to(coalesce(string_agg(row_data,E'\\n' ORDER BY row_data COLLATE "C"),''),'UTF8')),'hex'))
 FROM (SELECT row_to_json(t)::text AS row_data FROM public."""
                + quoted
                + " t) rows;"
            )
        )
    import hashlib

    return {
        "schema_sha256": hashlib.sha256(canonical(metadata)).hexdigest(),
        "tables": content,
    }


class OwnedRestore:
    """Only this object's newly created DB/volume can be restored or removed."""

    def __init__(self, docker, postgres_image, runner_image, code_root):
        self.docker = docker
        # Resolve local images first: no implicit pulls or paid resources.
        self.postgres_image = docker.inspect(postgres_image)["Id"]
        self.runner_image = docker.inspect(runner_image)["Id"]
        from .artifacts import safe_path

        self.code_root = safe_path(code_root).resolve(strict=True)
        self.token = uuid4().hex
        self.name = "meal-planner-recovery-" + self.token
        self.volume = self.name + "-data"
        self.container_id = None
        self.volume_created = False

    def __enter__(self):
        label = "meal-planner-recovery-run=" + self.token
        try:
            self.docker.run(["volume", "create", "--label", label, self.volume])
            self.volume_created = True
            self.container_id = (
                self.docker.run(
                    [
                        "run",
                        "-d",
                        "--name",
                        self.name,
                        "--network",
                        "none",
                        "--label",
                        label,
                        "--mount",
                        "type=volume,source="
                        + self.volume
                        + ",target=/var/lib/postgresql/data",
                        "-e",
                        "POSTGRES_HOST_AUTH_METHOD=trust",
                        "-e",
                        "POSTGRES_DB=meal_planner_recovery",
                        self.postgres_image,
                    ]
                )
                .decode()
                .strip()
            )
            import time

            for _ in range(60):
                try:
                    self.docker.run(
                        [
                            "exec",
                            self.container_id,
                            "pg_isready",
                            "-h",
                            "127.0.0.1",
                            "-U",
                            "postgres",
                            "-d",
                            "meal_planner_recovery",
                        ],
                        timeout=5,
                    )
                    break
                except RecoveryError:
                    time.sleep(0.5)
            else:
                raise RecoveryError("Isolated restore PostgreSQL did not become ready.")
            self.guard()
            with self.session() as session:
                if (
                    session.query(
                        "SELECT current_setting('server_version_num')::int/10000"
                    )
                    != "17"
                ):
                    raise RecoveryError("Recovery target must use PostgreSQL 17.")
                session.query(
                    "COMMENT ON DATABASE meal_planner_recovery IS '" + self.token + "';"
                )
            return self
        except Exception:
            self.close()
            raise

    def guard(self):
        if not self.container_id:
            raise RecoveryError("No owned restore container.")
        c = self.docker.inspect(self.container_id)
        mounts = c.get("Mounts", [])
        if (
            c["Id"] != self.container_id
            or c["Name"] != "/" + self.name
            or c["Config"].get("Labels", {}).get("meal-planner-recovery-run")
            != self.token
            or c["HostConfig"]["NetworkMode"] != "none"
            or c["HostConfig"].get("PortBindings")
            or len(mounts) != 1
            or mounts[0].get("Name") != self.volume
            or mounts[0].get("Destination") != "/var/lib/postgresql/data"
        ):
            raise RecoveryError(
                "Restore ownership/isolation check failed; target is untouched."
            )
        v = self.docker.inspect(self.volume)
        if v.get("Labels", {}).get("meal-planner-recovery-run") != self.token:
            raise RecoveryError("Restore volume ownership check failed.")

    def session(self):
        self.guard()
        return Session(
            self.docker, self.container_id, "meal_planner_recovery", "postgres"
        )

    def restore(self, archive):
        self.guard()
        with self.session() as session:
            # A fresh PostgreSQL DB has public already. The scoped dump creates it.
            # Refuse a nonempty target; never clean/overwrite an existing database.
            if (
                session.query(
                    "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'"
                )
                != "0"
            ):
                raise RecoveryError(
                    "Restore target is not empty; refusing to overwrite it."
                )
            session.query("DROP SCHEMA public;")
        with Path(archive).open("rb") as handle:
            try:
                subprocess.run(
                    [
                        "docker",
                        "exec",
                        "-i",
                        self.container_id,
                        "pg_restore",
                        "-U",
                        "postgres",
                        "-d",
                        "meal_planner_recovery",
                        "--no-owner",
                        "--no-privileges",
                        "--exit-on-error",
                        "--single-transaction",
                    ],
                    stdin=handle,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                    timeout=300,
                    check=True,
                )
            except (subprocess.SubprocessError, OSError):
                raise RecoveryError(
                    "Archive restore failed; target remains isolated."
                ) from None

    def worker(self, document):
        self.guard()
        source = self.code_root
        for relative in [
            "services/api/src/meal_planner_api/recovery/worker.py",
            "services/api/alembic.ini",
            "db/migrations/env.py",
        ]:
            if not (source / relative).is_file():
                raise RecoveryError("Recovery code bundle is incomplete.")
        args = [
            "run",
            "--rm",
            "-i",
            "--network",
            "container:" + self.container_id,
            "--read-only",
            "--cap-drop=ALL",
            "--security-opt=no-new-privileges",
            "--tmpfs",
            "/tmp:rw,noexec,nosuid,size=64m",
            "--mount",
            "type=bind,source=" + str(source) + ",target=/recovery,readonly",
            "-e",
            "PYTHONDONTWRITEBYTECODE=1",
            "-e",
            "PYTHONPATH=/recovery/services/api/src",
            "-w",
            "/recovery/services/api",
            "--entrypoint",
            "/app/services/api/.venv/bin/python",
            self.runner_image,
            "-m",
            "meal_planner_api.recovery.worker",
        ]
        return json.loads(
            self.docker.run(
                args, data=canonical({**document, "run": self.token}), timeout=300
            )
        )

    def close(self):
        if self.container_id:
            self.guard()
            self.docker.run(["rm", "-f", self.container_id])
            self.container_id = None
        if self.volume_created:
            v = self.docker.inspect(self.volume)
            if v.get("Labels", {}).get("meal-planner-recovery-run") != self.token:
                raise RecoveryError("Refusing cleanup of an unowned volume.")
            self.docker.run(["volume", "rm", self.volume])
            self.volume_created = False

    def __exit__(self, *exc):
        self.close()


def backup(docker, source, root):
    import os
    import tempfile

    from .artifacts import exclusive, file_hash, private_file, publish

    with (
        exclusive(root) as output_root,
        tempfile.TemporaryDirectory(prefix=".snapshot-", dir=output_root) as temporary,
    ):
        archive = Path(temporary) / "backup.dump"
        with source_session(docker, source) as session:
            session.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;")
            actual = identity(session, source)
            snapshot_at = utc_now().isoformat()
            snapshot = session.query("SELECT pg_export_snapshot();")
            expected = fingerprints(session)
            private_file(archive, b"")
            with archive.open("wb") as handle:
                docker.run(
                    [
                        "exec",
                        session.container,
                        "pg_dump",
                        "-U",
                        source.user,
                        "-d",
                        source.database,
                        "--no-password",
                        "--format=custom",
                        "--schema=public",
                        "--no-owner",
                        "--no-privileges",
                        "--snapshot=" + snapshot,
                    ],
                    output=handle,
                )
                handle.flush()
                os.fsync(handle.fileno())
            session.query("COMMIT;")
        if archive.stat().st_size == 0:
            raise RecoveryError("Empty archive; backup not published.")
        with archive.open("rb") as handle:
            try:
                subprocess.run(
                    ["docker", "exec", "-i", session.container, "pg_restore", "--list"],
                    stdin=handle,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                    timeout=120,
                    check=True,
                )
            except (subprocess.SubprocessError, OSError):
                raise RecoveryError(
                    "Archive catalog is unreadable; backup not published."
                ) from None
        payload = {
            "format": 1,
            "kind": "snapshot",
            "scope": source.scope,
            "source": actual,
            "snapshot_at": snapshot_at,
            "bytes": archive.stat().st_size,
            "sha256": file_hash(archive),
            "fingerprints": expected,
        }
        return publish(
            output_root,
            "snapshot",
            {
                "backup.dump": archive,
                "manifest.json": canonical(seal(payload, "backup-v1")),
            },
        )
