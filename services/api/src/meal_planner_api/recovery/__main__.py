"""Explicit recovery operations. Local expiry requires a signed report and approval."""

import argparse
import json
import sys

from .artifacts import (
    RecoveryError,
    canonical,
    file_hash,
    inventory,
    publish,
    read_json,
    seal,
    unseal,
)
from .journal import publish_journal, restore_check, snapshot_check
from .postgres import Docker, Source, backup


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ["backup", "export-journal"]:
        p = commands.add_parser(name)
        p.add_argument("--source-config", required=True)
        p.add_argument("--output-root", required=True)
        if name == "export-journal":
            p.add_argument("--checkpoint-root", required=True)
    p = commands.add_parser("inventory")
    p.add_argument("--root", action="append", required=True)
    p.add_argument("--scope", required=True)
    p = commands.add_parser("snapshot-check")
    for name in ["snapshot", "scope", "postgres-image", "runner-image", "code-root"]:
        p.add_argument("--" + name, required=True)
    p = commands.add_parser("restore-check")
    for name in [
        "snapshot",
        "journal",
        "checkpoint",
        "scope",
        "postgres-image",
        "runner-image",
        "code-root",
    ]:
        p.add_argument("--" + name, required=True)
    p.add_argument("--max-age-seconds", type=int, default=3600)
    p = commands.add_parser("retention-preview")
    p.add_argument("--config", required=True)
    p = commands.add_parser("retention-apply")
    p.add_argument("--config", required=True)
    p.add_argument("--report", required=True)
    p.add_argument("--approved-sha256", required=True)
    p.add_argument("--execute-local-expiry", action="store_true")
    for name in [
        "history-initialize",
        "history-status",
        "history-fence",
        "history-recover",
    ]:
        p = commands.add_parser(name)
        p.add_argument("--config", required=True)
        if name == "history-initialize":
            p.add_argument("--acknowledge-empty-authority", action="store_true")
        elif name == "history-fence":
            p.add_argument("--output-root", required=True)
        elif name == "history-recover":
            p.add_argument("--fence-file", required=True)
            for field in ["snapshot", "journal-root", "checkpoint-root"]:
                p.add_argument("--" + field, required=True)
    args = parser.parse_args()
    try:
        if args.command.startswith("history-"):
            from .authoritative import operator, recover

            config = read_json(args.config)
            with operator(config) as authority:
                if args.command == "history-initialize":
                    if not args.acknowledge_empty_authority:
                        raise RecoveryError(
                            "Explicit new-authority setup acknowledgement required."
                        )
                    result = {"initialized": authority.initialize()}
                elif args.command == "history-status":
                    result = authority.health()
                elif args.command == "history-fence":
                    token = authority.fence()
                    path = (
                        publish(
                            args.output_root,
                            "fence",
                            {
                                "fence.json": canonical(
                                    seal(
                                        {
                                            "token": token,
                                            "epoch": authority.epoch,
                                            "scope": authority.scope,
                                        },
                                        "deletion-recovery-fence-v1",
                                    )
                                )
                            },
                        )
                        / "fence.json"
                    )
                    result = {"fence_file": str(path), "deletions_fenced": True}
                else:
                    fence = unseal(
                        read_json(args.fence_file), "deletion-recovery-fence-v1"
                    )
                    if (
                        fence["epoch"] != authority.epoch
                        or fence["scope"] != authority.scope
                    ):
                        raise RecoveryError(
                            "Recovery fence belongs to another authority."
                        )
                    result = recover(
                        authority,
                        fence["token"],
                        args.snapshot,
                        args.journal_root,
                        args.checkpoint_root,
                        docker=Docker(),
                        postgres_image=config["postgres_image"],
                        runner_image=config["runner_image"],
                        code_root=config["code_root"],
                    )
        elif args.command in {"retention-preview", "retention-apply"}:
            from .retention import apply_local, operator_key, write_preview

            config = read_json(args.config)
            with operator_key(config):
                if args.command == "retention-preview":
                    path, report = write_preview(config)
                    result = {
                        "dry_run": True,
                        "report": str(path),
                        "report_sha256": file_hash(path),
                        "local_candidates": len(report["candidates"]),
                        "retained": len(report["retained"]),
                        "review_required": len(report["unmanaged"])
                        + len(report["issues"]),
                        "blockers": report["blockers"],
                        "end_to_end_retention_enforced": False,
                    }
                else:
                    result = apply_local(
                        config,
                        args.report,
                        approved_sha256=args.approved_sha256,
                        execute=args.execute_local_expiry,
                    )
        elif args.command == "inventory":
            result = inventory(args.root, scope=args.scope)
        elif args.command in {"backup", "export-journal"}:
            source = Source(**read_json(args.source_config))
            if args.command == "backup":
                path = backup(Docker(), source, args.output_root)
                result = {"published": str(path), "restore_verified": False}
            else:
                ledger, checkpoint = publish_journal(
                    Docker(), source, args.output_root, args.checkpoint_root
                )
                result = {
                    "journal": str(ledger),
                    "checkpoint": str(checkpoint),
                    "off_host_durability_verified": False,
                }
        elif args.command == "snapshot-check":
            result = snapshot_check(
                Docker(),
                args.snapshot,
                scope=args.scope,
                postgres_image=args.postgres_image,
                runner_image=args.runner_image,
                code_root=args.code_root,
            )
        else:
            result = restore_check(
                Docker(),
                args.snapshot,
                args.journal,
                args.checkpoint,
                scope=args.scope,
                postgres_image=args.postgres_image,
                runner_image=args.runner_image,
                code_root=args.code_root,
                max_age_seconds=args.max_age_seconds,
            )
        print(json.dumps(result, indent=2))
    except (RecoveryError, OSError, ValueError, KeyError, TypeError):
        print(
            "Recovery operation failed safely; review the private inputs and isolation requirements. No activation performed.",
            file=sys.stderr,
        )
        raise SystemExit(1) from None


if __name__ == "__main__":
    main()
