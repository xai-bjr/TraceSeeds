#!/usr/bin/env python3
"""TraceSeed filesystem watcher.

Observes file creation, content changes, and deletion inside one directory.
It records content fingerprints and user-neutral filesystem observations.
It does not identify the person or application responsible for a change.
"""
from __future__ import annotations

import argparse
import fnmatch
import hashlib
import json
import mimetypes
import os
import sys
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

VERSION = "0.1.0"
SCHEMA = "traceseed.provenance"
MANIFEST_VERSION = 1
DEFAULT_IGNORED_DIRS = {
    ".git", ".hg", ".svn", ".venv", "venv", "env", "node_modules",
    "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache",
    "dist", "build", ".tox", ".next", ".cache",
}
DEFAULT_IGNORED_FILES = {".DS_Store", "Thumbs.db", "desktop.ini"}
CHUNK_SIZE = 1024 * 1024


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def iso_from_timestamp(timestamp: float | None) -> str | None:
    if timestamp is None:
        return None
    return datetime.fromtimestamp(timestamp, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def canonical_json(value: Any) -> str:
    """Match TraceSeed's recursively key-sorted JSON serialization."""
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def new_event(events: list[dict[str, Any]], event_type: str, data: dict[str, Any], occurred_at: str | None = None) -> dict[str, Any]:
    previous_hash = events[-1]["hash"] if events else "GENESIS"
    payload = {
        "id": "evt-" + uuid.uuid4().hex,
        "sequence": len(events) + 1,
        "occurredAt": occurred_at or utc_now(),
        "type": event_type,
        "data": data,
        "previousHash": previous_hash,
    }
    event = dict(payload)
    event["hash"] = sha256_text(canonical_json(payload))
    events.append(event)
    return event


def verify_event_chain(events: list[dict[str, Any]]) -> tuple[bool, list[str]]:
    errors: list[str] = []
    previous_hash = "GENESIS"
    for index, event in enumerate(events):
        expected_sequence = index + 1
        if event.get("sequence") != expected_sequence:
            errors.append(f"Event {expected_sequence} has an unexpected sequence number.")
        if event.get("previousHash") != previous_hash:
            errors.append(f"Event {expected_sequence} has a broken previous-hash link.")
        payload = {
            "id": event.get("id"),
            "sequence": event.get("sequence"),
            "occurredAt": event.get("occurredAt"),
            "type": event.get("type"),
            "data": event.get("data"),
            "previousHash": event.get("previousHash"),
        }
        expected_hash = sha256_text(canonical_json(payload))
        if event.get("hash") != expected_hash:
            errors.append(f"Event {expected_sequence} hash does not match its contents.")
        previous_hash = str(event.get("hash", ""))
    return not errors, errors


def empty_manifest() -> dict[str, Any]:
    now = utc_now()
    return {
        "schema": SCHEMA,
        "version": MANIFEST_VERSION,
        "createdAt": now,
        "generator": {"name": "TraceSeed", "version": VERSION},
        "notice": (
            "Filesystem watcher observations are based on polling. They record the bytes and metadata "
            "observed by the watcher; they do not identify the person or application responsible for a change."
        ),
        "artifacts": [],
        "transformations": [],
        "events": [],
        "watchState": {"version": 1, "entries": {}},
    }


def load_manifest(output_path: Path) -> dict[str, Any]:
    if not output_path.exists():
        return empty_manifest()
    try:
        manifest = json.loads(output_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Cannot read existing manifest {output_path}: {exc}") from exc

    if manifest.get("schema") != SCHEMA or manifest.get("version") != MANIFEST_VERSION:
        raise RuntimeError("Existing output is not a supported TraceSeed provenance manifest.")
    for key in ("artifacts", "transformations", "events"):
        if not isinstance(manifest.get(key), list):
            raise RuntimeError(f"Existing manifest field '{key}' must be an array.")
    if manifest.get("signature"):
        raise RuntimeError(
            "The selected manifest is signed and will not be modified. Choose a new --output path "
            "or export an unsigned working copy first."
        )
    valid, errors = verify_event_chain(manifest["events"])
    if not valid:
        raise RuntimeError("Existing event history is invalid: " + " ".join(errors))
    watch_state = manifest.setdefault("watchState", {"version": 1, "entries": {}})
    if not isinstance(watch_state, dict):
        raise RuntimeError("Existing watchState must be an object.")
    entries = watch_state.setdefault("entries", {})
    if not isinstance(entries, dict):
        raise RuntimeError("Existing watchState.entries must be an object.")
    return manifest


def should_exclude(relative_path: str, output_path: Path, absolute_path: Path, patterns: list[str]) -> bool:
    if absolute_path.resolve() == output_path.resolve():
        return True
    parts = Path(relative_path).parts
    if any(part in DEFAULT_IGNORED_DIRS for part in parts):
        return True
    if Path(relative_path).name in DEFAULT_IGNORED_FILES:
        return True
    if any(part.startswith(".traceseed-tmp-") for part in parts):
        return True
    return any(fnmatch.fnmatchcase(relative_path, pattern) for pattern in patterns)


def hash_file(path: Path, attempts: int = 3) -> tuple[str, os.stat_result]:
    """Hash a stable file snapshot; retry if size/mtime/inode changes during the read."""
    for attempt in range(attempts):
        before = path.stat()
        digest = hashlib.sha256()
        with path.open("rb") as handle:
            while True:
                chunk = handle.read(CHUNK_SIZE)
                if not chunk:
                    break
                digest.update(chunk)
        after = path.stat()
        before_key = (before.st_size, before.st_mtime_ns, getattr(before, "st_ino", 0))
        after_key = (after.st_size, after.st_mtime_ns, getattr(after, "st_ino", 0))
        if before_key == after_key:
            return digest.hexdigest(), after
        if attempt + 1 == attempts:
            raise RuntimeError("File kept changing while it was being fingerprinted.")
        time.sleep(0.05)
    raise RuntimeError("Could not obtain a stable file snapshot.")


def collect_snapshot(
    root: Path,
    output_path: Path,
    exclude_patterns: list[str] | None = None,
    max_file_bytes: int = 512 * 1024 * 1024,
    known_entries: dict[str, dict[str, Any]] | None = None,
    full_hash_interval: float = 30.0,
) -> tuple[dict[str, dict[str, Any]], bool]:
    root = root.resolve()
    output_path = output_path.resolve()
    patterns = exclude_patterns or []
    known_entries = known_entries or {}
    snapshot: dict[str, dict[str, Any]] = {}
    scan_complete = True
    now_epoch = time.time()

    def walk_error(error: OSError) -> None:
        nonlocal scan_complete
        scan_complete = False
        print(f"[scan warning] {error}", file=sys.stderr)

    for current_root, dirs, filenames in os.walk(root, topdown=True, followlinks=False, onerror=walk_error):
        current_path = Path(current_root)
        kept_dirs: list[str] = []
        for dirname in dirs:
            candidate = current_path / dirname
            relative = candidate.relative_to(root).as_posix()
            if candidate.is_symlink():
                scan_complete = False
                continue
            if should_exclude(relative, output_path, candidate, patterns):
                continue
            kept_dirs.append(dirname)
        dirs[:] = kept_dirs

        for filename in filenames:
            candidate = current_path / filename
            try:
                if candidate.is_symlink():
                    scan_complete = False
                    continue
                if not candidate.is_file():
                    continue
                relative = candidate.relative_to(root).as_posix()
                if should_exclude(relative, output_path, candidate, patterns):
                    continue
                stat_before = candidate.stat()
                if stat_before.st_size > max_file_bytes:
                    scan_complete = False
                    continue
                previous = known_entries.get(relative, {})
                same_stat = (
                    previous.get("exists", True)
                    and previous.get("sizeBytes") == stat_before.st_size
                    and previous.get("modifiedNs") == stat_before.st_mtime_ns
                    and isinstance(previous.get("sha256"), str)
                )
                last_hashed_epoch = float(previous.get("lastHashedEpoch", 0) or 0)
                if same_stat and full_hash_interval > 0 and now_epoch - last_hashed_epoch < full_hash_interval:
                    digest = previous["sha256"]
                    stat_after = stat_before
                    hashed_epoch = last_hashed_epoch
                else:
                    # Re-hash changed metadata immediately and periodically re-hash stable files too.
                    digest, stat_after = hash_file(candidate)
                    hashed_epoch = time.time()
                snapshot[relative] = {
                    "relativePath": relative,
                    "sha256": digest,
                    "sizeBytes": stat_after.st_size,
                    "mediaType": mimetypes.guess_type(filename)[0] or "application/octet-stream",
                    "modifiedNs": stat_after.st_mtime_ns,
                    "modifiedAt": iso_from_timestamp(stat_after.st_mtime),
                    "lastHashedEpoch": hashed_epoch,
                }
            except (OSError, RuntimeError) as exc:
                scan_complete = False
                print(f"[skip] {candidate}: {exc}", file=sys.stderr)
    return snapshot, scan_complete


def process_observations(
    manifest: dict[str, Any],
    observed: dict[str, dict[str, Any]],
    occurred_at: str | None = None,
    scan_complete: bool = True,
) -> dict[str, int]:
    """Append artefact versions, observed transformations, and deletion events."""
    now = occurred_at or utc_now()
    state = manifest.setdefault("watchState", {"version": 1, "entries": {}})
    entries: dict[str, dict[str, Any]] = state.setdefault("entries", {})
    artifacts: list[dict[str, Any]] = manifest.setdefault("artifacts", [])
    transformations: list[dict[str, Any]] = manifest.setdefault("transformations", [])
    events: list[dict[str, Any]] = manifest.setdefault("events", [])
    stats = {"created": 0, "modified": 0, "metadataOnly": 0, "deleted": 0, "unchanged": 0}

    for relative_path in sorted(observed):
        item = observed[relative_path]
        previous = entries.get(relative_path)
        digest = item["sha256"]
        size = int(item["sizeBytes"])
        modified_ns = int(item["modifiedNs"])

        if previous and previous.get("exists", True) and previous.get("sha256") == digest:
            if previous.get("sizeBytes") != size or previous.get("modifiedNs") != modified_ns:
                new_event(events, "artifact.metadata-observed", {
                    "relativePath": relative_path,
                    "artifactId": previous.get("artifactId"),
                    "sha256": digest,
                    "sizeBytes": size,
                    "fileModifiedAt": item.get("modifiedAt"),
                    "note": "Filesystem metadata changed while file content fingerprint remained the same.",
                }, now)
                previous.update({"sizeBytes": size, "modifiedNs": modified_ns, "modifiedAt": item.get("modifiedAt"), "lastHashedEpoch": item.get("lastHashedEpoch", previous.get("lastHashedEpoch", 0))})
                stats["metadataOnly"] += 1
            else:
                previous["lastHashedEpoch"] = item.get("lastHashedEpoch", previous.get("lastHashedEpoch", 0))
            stats["unchanged"] += 1
            continue

        artifact_id = "art-" + uuid.uuid4().hex
        is_revision = bool(previous and previous.get("exists", True) and previous.get("artifactId"))
        artifact = {
            "id": artifact_id,
            "name": relative_path,
            "relativePath": relative_path,
            "mediaType": item.get("mediaType") or "application/octet-stream",
            "sizeBytes": size,
            "sha256": digest,
            "recordedAt": now,
            "fileLastModifiedAt": item.get("modifiedAt"),
            "fileLastModifiedNote": "Filesystem modification time reported by the host OS; not a trusted timestamp.",
            "kind": "derived" if is_revision else "source",
            "status": "Filesystem change observed" if is_revision else "Filesystem baseline observed",
            "origin": "filesystem-watch",
            "captureMethod": "polling-filesystem-scan",
            "description": (
                "A new content version observed by the TraceSeed filesystem watcher. "
                "The process and person responsible for the change are not identified."
                if is_revision else
                "A file present during a TraceSeed filesystem scan. The watcher did not observe its earlier history."
            ),
            "x": 220 + (len(artifacts) % 4) * 180,
            "y": 170 + (len(artifacts) // 4) * 145,
        }
        artifacts.append(artifact)

        if is_revision:
            transform_id = "tr-" + uuid.uuid4().hex
            previous_id = previous["artifactId"]
            transformation = {
                "id": transform_id,
                "name": "Observed filesystem content change",
                "tool": "TraceSeed Watcher",
                "version": VERSION,
                "inputIds": [previous_id],
                "outputId": artifact_id,
                "parameters": {
                    "relativePath": relative_path,
                    "eventType": "modified",
                    "captureMethod": "polling-filesystem-scan",
                },
                "notes": (
                    "The watcher observed different file bytes at this path. "
                    "The application and actor responsible are unknown."
                ),
                "occurredAt": now,
                "statementType": "filesystem-observed",
            }
            transformations.append(transformation)
            new_event(events, "artifact.modified", {
                "relativePath": relative_path,
                "previousArtifactId": previous_id,
                "artifactId": artifact_id,
                "sha256": digest,
                "sizeBytes": size,
                "transformationId": transform_id,
                "actor": None,
                "application": None,
            }, now)
            stats["modified"] += 1
        else:
            new_event(events, "artifact.created-observed", {
                "relativePath": relative_path,
                "artifactId": artifact_id,
                "sha256": digest,
                "sizeBytes": size,
                "actor": None,
                "application": None,
            }, now)
            stats["created"] += 1

        entries[relative_path] = {
            "artifactId": artifact_id,
            "sha256": digest,
            "sizeBytes": size,
            "modifiedNs": modified_ns,
            "modifiedAt": item.get("modifiedAt"),
            "lastHashedEpoch": item.get("lastHashedEpoch", time.time()),
            "exists": True,
        }

    # Missing paths are treated as deletions only after a complete scan. If a
    # folder is unreadable or a file is skipped by the size limit, deletion
    # conclusions would be unsafe.
    for relative_path in (sorted(set(entries) - set(observed)) if scan_complete else []):
        previous = entries[relative_path]
        if previous.get("exists", True):
            new_event(events, "artifact.deleted-observed", {
                "relativePath": relative_path,
                "lastArtifactId": previous.get("artifactId"),
                "lastKnownSha256": previous.get("sha256"),
                "actor": None,
                "application": None,
                "note": "The path was absent from a completed scan; deletion actor and exact deletion time are unknown.",
            }, now)
            previous["exists"] = False
            previous["deletedObservedAt"] = now
            stats["deleted"] += 1

    return stats


def save_manifest(output_path: Path, manifest: dict[str, Any]) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    temp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="\n", dir=output_path.parent,
            prefix=".traceseed-tmp-", suffix=".json", delete=False
        ) as handle:
            temp_path = Path(handle.name)
            json.dump(manifest, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_path, output_path)
    finally:
        if temp_path and temp_path.exists():
            try:
                temp_path.unlink()
            except OSError:
                pass


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Observe file creation, content changes and deletion, and append TraceSeed provenance records."
    )
    parser.add_argument("directory", type=Path, help="Directory to monitor.")
    parser.add_argument("--output", type=Path, default=None, help="Manifest path. Default: sibling <directory>.traceseed.json.")
    parser.add_argument("--interval", type=float, default=2.0, help="Polling interval in seconds (minimum 0.5; default 2).")
    parser.add_argument("--max-file-mb", type=int, default=512, help="Skip files larger than this many MiB (default 512).")
    parser.add_argument("--full-hash-interval", type=float, default=30.0, help="Re-hash unchanged files periodically (seconds; default 30). Set 0 to hash every scan.")
    parser.add_argument("--exclude", action="append", default=[], help="Additional relative-path glob to exclude; may be repeated.")
    parser.add_argument("--once", action="store_true", help="Perform one scan and exit.")
    return parser.parse_args(argv)


def run(args: argparse.Namespace) -> int:
    root = args.directory.expanduser().resolve()
    if not root.exists() or not root.is_dir():
        print(f"Directory does not exist or is not a directory: {root}", file=sys.stderr)
        return 2
    if args.interval < 0.5:
        print("--interval must be at least 0.5 seconds.", file=sys.stderr)
        return 2
    if args.max_file_mb < 1:
        print("--max-file-mb must be at least 1.", file=sys.stderr)
        return 2
    if args.full_hash_interval < 0:
        print("--full-hash-interval cannot be negative.", file=sys.stderr)
        return 2

    output = args.output.expanduser().resolve() if args.output else root.parent / (root.name + ".traceseed.json")
    try:
        manifest = load_manifest(output)
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 2

    if manifest.get("watchState", {}).get("rootLabel") not in (None, root.name):
        print("Warning: this manifest was previously used to watch a differently named folder.", file=sys.stderr)
    manifest.setdefault("watchState", {})["rootLabel"] = root.name
    max_bytes = args.max_file_mb * 1024 * 1024
    print(f"TraceSeed Watcher {VERSION}")
    print(f"Watching: {root}")
    print(f"Manifest: {output}")
    print("Captured data: relative paths, sizes, host-reported modification times, SHA-256 digests, and observations.")
    print("Not captured: file contents, user identity, responsible application, or trusted timestamps.")
    print("Press Ctrl+C to stop.\n")

    try:
        while True:
            snapshot, scan_complete = collect_snapshot(
                root, output, args.exclude, max_bytes,
                known_entries=manifest.get("watchState", {}).get("entries", {}),
                full_hash_interval=args.full_hash_interval,
            )
            stats = process_observations(manifest, snapshot, scan_complete=scan_complete)
            if any(stats[key] for key in ("created", "modified", "metadataOnly", "deleted")) or not output.exists():
                save_manifest(output, manifest)
                print(
                    f"[{utc_now()}] created={stats['created']} modified={stats['modified']} "
                    f"metadata-only={stats['metadataOnly']} deleted={stats['deleted']} "
                    f"tracked={sum(1 for v in manifest['watchState']['entries'].values() if v.get('exists', True))} "
                    f"scan={'complete' if scan_complete else 'incomplete'}"
                )
            if args.once:
                if not output.exists():
                    save_manifest(output, manifest)
                return 0
            time.sleep(args.interval)
    except KeyboardInterrupt:
        save_manifest(output, manifest)
        print("\nWatcher stopped. Manifest saved.")
        return 0
    except Exception as exc:  # keep the watcher from silently corrupting an existing manifest
        print(f"Watcher stopped with an error: {exc}", file=sys.stderr)
        return 1


def main(argv: list[str] | None = None) -> int:
    return run(parse_args(argv))


if __name__ == "__main__":
    raise SystemExit(main())
