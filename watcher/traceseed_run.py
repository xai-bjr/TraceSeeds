#!/usr/bin/env python3
"""Launch a native command-line application and record its file transformation."""
from __future__ import annotations

import argparse
import getpass
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from traceseed_watch import SCHEMA, MANIFEST_VERSION, hash_file, load_manifest, new_event, save_manifest


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def actor_identity() -> dict[str, Any]:
    return {
        "account": getpass.getuser(),
        "uid": os.getuid() if hasattr(os, "getuid") else None,
        "identitySource": "local operating-system process context",
    }


def path_label(path: Path, working_directory: Path) -> tuple[str, str]:
    try:
        return path.resolve().relative_to(working_directory.resolve()).as_posix(), "working-directory-relative"
    except ValueError:
        return path.name, "basename-only-outside-working-directory"


def capture_artifact(path: Path, working_directory: Path, kind: str, role: str) -> dict[str, Any]:
    expanded = path.expanduser()
    resolved = (expanded if expanded.is_absolute() else working_directory / expanded).resolve()
    if not resolved.is_file():
        raise FileNotFoundError(f"{role.capitalize()} file not found: {resolved}")
    digest, stat = hash_file(resolved)
    label, scope = path_label(resolved, working_directory)
    return {
        "id": "art-" + uuid.uuid4().hex,
        "name": resolved.name,
        "relativePath": label,
        "pathScope": scope,
        "mediaType": __import__("mimetypes").guess_type(resolved.name)[0] or "application/octet-stream",
        "sizeBytes": stat.st_size,
        "sha256": digest,
        "recordedAt": utc_now(),
        "fileLastModifiedAt": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "fileLastModifiedNote": "Host operating-system metadata; not a trusted timestamp.",
        "kind": kind,
        "status": "Native process input" if role == "input" else "Native process output",
        "origin": "native-process-wrapper",
        "captureMethod": "traceseed-run-subprocess",
        "description": "File bytes were fingerprinted locally before/after a launched native application. File contents were not uploaded or retained.",
        "x": 220,
        "y": 180,
    }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run a native CLI application and record input/output fingerprints and process identity."
    )
    parser.add_argument("--manifest", type=Path, required=True, help="TraceSeed provenance manifest to create/update.")
    parser.add_argument("--tool", required=True, help="Human-readable application name, e.g. FFmpeg or LibreOffice.")
    parser.add_argument("--version", default=None, help="Optional application version.")
    parser.add_argument("--input", action="append", default=[], type=Path, help="Input file; repeat for multiple inputs.")
    parser.add_argument("--output", action="append", default=[], type=Path, help="Expected output file; repeat for multiple outputs.")
    parser.add_argument("--cwd", type=Path, default=Path.cwd(), help="Working directory for the native command.")
    parser.add_argument("--timeout", type=float, default=3600, help="Maximum process duration in seconds.")
    parser.add_argument("--record-command", action="store_true", help="Store raw command arguments. Off by default to avoid recording tokens or private arguments.")
    parser.add_argument("command", nargs=argparse.REMAINDER, help="Native executable and arguments after --.")
    args = parser.parse_args(argv)
    if args.command and args.command[0] == "--":
        args.command = args.command[1:]
    return args


def run(args: argparse.Namespace) -> int:
    if not args.command:
        print("Supply the native command after --, for example: -- ffmpeg -i input.wav output.flac", file=sys.stderr)
        return 2
    if not args.input:
        print("At least one --input file is required.", file=sys.stderr)
        return 2
    if not args.output:
        print("At least one --output file is required.", file=sys.stderr)
        return 2
    if args.timeout < 1 or args.timeout > 86400:
        print("--timeout must be between 1 and 86400 seconds.", file=sys.stderr)
        return 2

    cwd = args.cwd.expanduser().resolve()
    if not cwd.is_dir():
        print(f"Working directory does not exist: {cwd}", file=sys.stderr)
        return 2

    manifest_path = args.manifest.expanduser().resolve()
    try:
        manifest = load_manifest(manifest_path)
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 2

    input_artifacts: list[dict[str, Any]] = []
    output_paths: list[Path] = []
    try:
        for path in args.input:
            input_artifacts.append(capture_artifact(path, cwd, "source", "input"))
        for path in args.output:
            resolved = path.expanduser()
            if not resolved.is_absolute():
                resolved = cwd / resolved
            output_paths.append(resolved.resolve())
    except (OSError, RuntimeError) as exc:
        print(f"Input capture failed: {exc}", file=sys.stderr)
        return 2

    artifacts: list[dict[str, Any]] = manifest.setdefault("artifacts", [])
    transformations: list[dict[str, Any]] = manifest.setdefault("transformations", [])
    events: list[dict[str, Any]] = manifest.setdefault("events", [])
    for artifact in input_artifacts:
        artifacts.append(artifact)

    executable = shutil.which(args.command[0]) or args.command[0]
    command_args = args.command[1:]
    args_hash = sha256_text("\0".join(args.command))
    actor = actor_identity()
    run_id = "run-" + uuid.uuid4().hex
    started_at = utc_now()
    started_monotonic = time.monotonic()
    started_event = new_event(events, "native.process-started", {
        "runId": run_id,
        "tool": args.tool,
        "toolVersion": args.version,
        "executable": executable,
        "actor": actor,
        "inputArtifactIds": [item["id"] for item in input_artifacts],
        "commandArgumentsSha256": args_hash,
        "commandArgumentCount": len(command_args),
        "commandArguments": args.command if args.record_command else None,
        "workingDirectory": str(cwd) if args.record_command else None,
    }, occurred_at=started_at)
    save_manifest(manifest_path, manifest)

    process_id = None
    return_code = 127
    error_text = None
    timed_out = False
    try:
        process = subprocess.Popen(args.command, cwd=str(cwd), shell=False)
        process_id = process.pid
        try:
            return_code = process.wait(timeout=args.timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
            return_code = 124
    except FileNotFoundError as exc:
        error_text = str(exc)
    except OSError as exc:
        error_text = str(exc)

    completed_at = utc_now()
    duration_seconds = round(time.monotonic() - started_monotonic, 3)
    output_artifacts: list[dict[str, Any]] = []
    output_errors: list[str] = []
    input_path_hashes = {
        str((path.expanduser() if path.expanduser().is_absolute() else cwd / path.expanduser()).resolve()): item["sha256"]
        for path, item in zip(args.input, input_artifacts)
    }
    for path in output_paths:
        try:
            output = capture_artifact(path, cwd, "derived", "output")
            # Do not create a self-edge for an in-place command that left the file unchanged.
            if str(path) in input_path_hashes and input_path_hashes[str(path)] == output["sha256"]:
                continue
            output_artifacts.append(output)
        except (OSError, RuntimeError) as exc:
            output_errors.append(str(exc))

    for output in output_artifacts:
        output["status"] = "Native application output"
        artifacts.append(output)
        transformations.append({
            "id": "tr-" + uuid.uuid4().hex,
            "name": args.tool + " process execution",
            "tool": args.tool,
            "version": args.version,
            "inputIds": [item["id"] for item in input_artifacts],
            "outputId": output["id"],
            "parameters": {
                "executable": executable,
                "processId": process_id,
                "exitCode": return_code,
                "timedOut": timed_out,
                "durationSeconds": duration_seconds,
                "commandArgumentsSha256": args_hash,
                "commandArgumentCount": len(command_args),
                "commandArguments": args.command if args.record_command else None,
            },
            "notes": "Process execution was launched by TraceSeed's local wrapper. Process identity and exit status are OS-reported; this does not attest to the correctness of the output.",
            "occurredAt": started_at,
            "statementType": "process-observed",
            "actor": actor,
        })

    new_event(events, "native.process-completed", {
        "runId": run_id,
        "startedEventId": started_event["id"],
        "tool": args.tool,
        "toolVersion": args.version,
        "executable": executable,
        "processId": process_id,
        "actor": actor,
        "startedAt": started_at,
        "completedAt": completed_at,
        "durationSeconds": duration_seconds,
        "exitCode": return_code,
        "timedOut": timed_out,
        "commandArgumentsSha256": args_hash,
        "commandArgumentCount": len(command_args),
        "commandArguments": args.command if args.record_command else None,
        "inputArtifactIds": [item["id"] for item in input_artifacts],
        "outputArtifactIds": [item["id"] for item in output_artifacts],
        "outputErrors": output_errors,
        "launchError": error_text,
    }, occurred_at=completed_at)
    save_manifest(manifest_path, manifest)

    print(f"Tool: {args.tool} ({args.version or 'version not supplied'})")
    print(f"Process ID: {process_id if process_id is not None else 'not started'}")
    print(f"Exit code: {return_code}")
    print(f"Inputs fingerprinted: {len(input_artifacts)}")
    print(f"Changed outputs fingerprinted: {len(output_artifacts)}")
    print(f"Manifest: {manifest_path}")
    if output_errors:
        for message in output_errors:
            print("Output capture warning: " + message, file=sys.stderr)
    if error_text:
        print("Launch error: " + error_text, file=sys.stderr)
    if timed_out:
        return 124
    return return_code


def main(argv: list[str] | None = None) -> int:
    try:
        return run(parse_args(argv))
    except (OSError, RuntimeError, ValueError) as exc:
        print(f"TraceSeed native runner error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
