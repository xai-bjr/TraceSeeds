import argparse
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

WATCHER_DIR = Path(__file__).resolve().parents[1] / "watcher"
sys.path.insert(0, str(WATCHER_DIR))
import traceseed_watch as watcher
import traceseed_run as native_runner


class WatcherTests(unittest.TestCase):
    def test_baseline_records_file_and_event_chain(self):
        manifest = watcher.empty_manifest()
        observed = {
            "notes.txt": {
                "relativePath": "notes.txt",
                "sha256": watcher.sha256_text("first"),
                "sizeBytes": 5,
                "mediaType": "text/plain",
                "modifiedNs": 100,
                "modifiedAt": "2026-12-26T00:00:00.000Z",
            }
        }
        stats = watcher.process_observations(manifest, observed, "2026-12-26T00:00:01.000Z")
        self.assertEqual(stats["created"], 1)
        self.assertEqual(len(manifest["artifacts"]), 1)
        self.assertEqual(manifest["artifacts"][0]["relativePath"], "notes.txt")
        valid, errors = watcher.verify_event_chain(manifest["events"])
        self.assertTrue(valid, errors)

    def test_content_change_creates_new_version_and_observed_transformation(self):
        manifest = watcher.empty_manifest()
        first = {
            "notes.txt": {
                "relativePath": "notes.txt", "sha256": watcher.sha256_text("first"),
                "sizeBytes": 5, "mediaType": "text/plain", "modifiedNs": 100,
                "modifiedAt": "2026-12-26T00:00:00.000Z",
            }
        }
        watcher.process_observations(manifest, first, "2026-12-26T00:00:01.000Z")
        second = {
            "notes.txt": {
                "relativePath": "notes.txt", "sha256": watcher.sha256_text("second"),
                "sizeBytes": 6, "mediaType": "text/plain", "modifiedNs": 200,
                "modifiedAt": "2026-12-26T00:00:02.000Z",
            }
        }
        stats = watcher.process_observations(manifest, second, "2026-12-26T00:00:03.000Z")
        self.assertEqual(stats["modified"], 1)
        self.assertEqual(len(manifest["artifacts"]), 2)
        self.assertEqual(len(manifest["transformations"]), 1)
        transform = manifest["transformations"][0]
        self.assertEqual(transform["statementType"], "filesystem-observed")
        self.assertEqual(transform["inputIds"], [manifest["artifacts"][0]["id"]])
        self.assertEqual(transform["outputId"], manifest["artifacts"][1]["id"])
        valid, errors = watcher.verify_event_chain(manifest["events"])
        self.assertTrue(valid, errors)

    def test_same_content_metadata_change_does_not_create_false_version(self):
        manifest = watcher.empty_manifest()
        digest = watcher.sha256_text("same bytes")
        first = {"a.txt": {"relativePath": "a.txt", "sha256": digest, "sizeBytes": 10, "mediaType": "text/plain", "modifiedNs": 100, "modifiedAt": None}}
        watcher.process_observations(manifest, first, "2026-12-26T00:00:01.000Z")
        second = {"a.txt": {"relativePath": "a.txt", "sha256": digest, "sizeBytes": 10, "mediaType": "text/plain", "modifiedNs": 200, "modifiedAt": None}}
        stats = watcher.process_observations(manifest, second, "2026-12-26T00:00:02.000Z")
        self.assertEqual(stats["metadataOnly"], 1)
        self.assertEqual(len(manifest["artifacts"]), 1)
        self.assertEqual(len(manifest["transformations"]), 0)

    def test_deletion_is_recorded_without_erasing_history(self):
        manifest = watcher.empty_manifest()
        observed = {"a.txt": {"relativePath": "a.txt", "sha256": watcher.sha256_text("a"), "sizeBytes": 1, "mediaType": "text/plain", "modifiedNs": 1, "modifiedAt": None}}
        watcher.process_observations(manifest, observed, "2026-12-26T00:00:01.000Z")
        stats = watcher.process_observations(manifest, {}, "2026-12-26T00:00:02.000Z")
        self.assertEqual(stats["deleted"], 1)
        self.assertEqual(len(manifest["artifacts"]), 1)
        self.assertFalse(manifest["watchState"]["entries"]["a.txt"]["exists"])

    def test_unchanged_scan_does_not_append_duplicate_events(self):
        manifest = watcher.empty_manifest()
        observed = {"a.txt": {"relativePath": "a.txt", "sha256": watcher.sha256_text("a"), "sizeBytes": 1, "mediaType": "text/plain", "modifiedNs": 1, "modifiedAt": None}}
        watcher.process_observations(manifest, observed, "2026-12-26T00:00:01.000Z")
        event_count = len(manifest["events"])
        stats = watcher.process_observations(manifest, observed, "2026-12-26T00:00:02.000Z")
        self.assertEqual(stats["unchanged"], 1)
        self.assertEqual(len(manifest["events"]), event_count)

    def test_event_chain_detects_tampering(self):
        events = []
        watcher.new_event(events, "one", {"message": "original"}, "2026-12-26T00:00:01.000Z")
        watcher.new_event(events, "two", {"message": "second"}, "2026-12-26T00:00:02.000Z")
        self.assertTrue(watcher.verify_event_chain(events)[0])
        events[0]["data"]["message"] = "changed"
        self.assertFalse(watcher.verify_event_chain(events)[0])

    def test_snapshot_excludes_output_and_common_generated_folders(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "watch"
            root.mkdir()
            (root / "normal.txt").write_text("keep", encoding="utf-8")
            (root / ".git").mkdir()
            (root / ".git" / "config").write_text("exclude", encoding="utf-8")
            output = root / "trace.json"
            output.write_text("{}", encoding="utf-8")
            snapshot, complete = watcher.collect_snapshot(root, output)
            self.assertTrue(complete)
            self.assertEqual(set(snapshot), {"normal.txt"})

    def test_existing_signed_manifest_is_not_mutated(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / "signed.json"
            manifest = watcher.empty_manifest()
            manifest["signature"] = {"algorithm": "ECDSA-P256-SHA256"}
            watcher.save_manifest(output, manifest)
            with self.assertRaisesRegex(RuntimeError, "signed and will not be modified"):
                watcher.load_manifest(output)


    def test_incomplete_scan_does_not_claim_skipped_file_was_deleted(self):
        manifest = watcher.empty_manifest()
        manifest["watchState"]["entries"]["large.bin"] = {
            "artifactId": "art-existing", "sha256": watcher.sha256_text("old"),
            "sizeBytes": 3, "modifiedNs": 1, "exists": True
        }
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "watch"
            root.mkdir()
            (root / "large.bin").write_bytes(b"larger than limit")
            output = root.parent / "manifest.json"
            snapshot, complete = watcher.collect_snapshot(root, output, max_file_bytes=2)
            self.assertFalse(complete)
            stats = watcher.process_observations(manifest, snapshot, scan_complete=complete)
            self.assertEqual(stats["deleted"], 0)
            self.assertTrue(manifest["watchState"]["entries"]["large.bin"]["exists"])

    def test_python_watcher_event_chain_verifies_in_browser_core(self):
        events = []
        watcher.new_event(events, "artifact.created-observed", {"relativePath": "folder/тест.txt"}, "2026-12-26T00:00:01.000Z")
        watcher.new_event(events, "artifact.modified", {"relativePath": "folder/тест.txt", "sizeBytes": 4}, "2026-12-26T00:00:02.000Z")
        script = (
            "const Core=require('./core.js');"
            "Core.verifyEventChain(JSON.parse(process.argv[1])).then(result=>{"
            "console.log(JSON.stringify(result));if(!result.valid)process.exit(1);"
            "}).catch(error=>{console.error(error);process.exit(2);});"
        )
        root = Path(__file__).resolve().parents[1]
        result = subprocess.run(
            ["node", "-e", script, json.dumps(events, ensure_ascii=False)],
            cwd=root, text=True, capture_output=True, check=False
        )
        self.assertEqual(result.returncode, 0, result.stderr or result.stdout)


    def test_windows_audit_event_maps_account_process_and_artifact(self):
        manifest = watcher.empty_manifest()
        manifest["watchState"]["entries"]["report.txt"] = {
            "artifactId": "art-report", "sha256": "a" * 64,
            "sizeBytes": 7, "modifiedNs": 10, "exists": True
        }
        count = watcher.append_windows_security_records(manifest, [{
            "eventId": 4663, "recordId": 12345,
            "eventTime": "2026-12-27T01:00:00Z", "computer": "WORKSTATION",
            "relativePath": "report.txt", "subjectSid": "S-1-5-21-100",
            "subjectUserName": "student", "subjectDomainName": "WORKSTATION",
            "subjectLogonId": "0xabc", "processIdHex": "0x458",
            "processName": r"C:\Windows\System32\notepad.exe",
            "accesses": "WriteData", "accessMask": "0x2", "handleId": "0x10"
        }], "2026-12-27T01:00:01Z")
        self.assertEqual(count, 1)
        event = manifest["events"][0]
        self.assertEqual(event["type"], "os.file-access-attributed")
        self.assertEqual(event["data"]["artifactId"], "art-report")
        self.assertEqual(event["data"]["actor"]["account"], "student")
        self.assertEqual(event["data"]["process"]["pid"], 1112)
        self.assertEqual(event["data"]["process"]["executable"], r"C:\Windows\System32\notepad.exe")
        self.assertTrue(watcher.verify_event_chain(manifest["events"])[0])

    def test_native_process_wrapper_records_actor_pid_and_output_lineage(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "source.txt"
            output = root / "output.txt"
            manifest_path = root / "history.traceseed.json"
            source.write_text("hello trace", encoding="utf-8")
            script = (
                "from pathlib import Path; import sys; "
                "Path(sys.argv[2]).write_text(Path(sys.argv[1]).read_text().upper(), encoding='utf-8')"
            )
            args = argparse.Namespace(
                manifest=manifest_path,
                tool="Test Native Application",
                version="1.0",
                input=[Path("source.txt")],
                output=[Path("output.txt")],
                cwd=root,
                timeout=10,
                record_command=False,
                command=[sys.executable, "-c", script, "source.txt", "output.txt"],
            )
            exit_code = native_runner.run(args)
            self.assertEqual(exit_code, 0)
            self.assertEqual(output.read_text(encoding="utf-8"), "HELLO TRACE")
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(len(manifest["artifacts"]), 2)
            self.assertEqual(len(manifest["transformations"]), 1)
            transform = manifest["transformations"][0]
            self.assertEqual(transform["statementType"], "process-observed")
            self.assertEqual(transform["tool"], "Test Native Application")
            completed = [event for event in manifest["events"] if event["type"] == "native.process-completed"][0]
            self.assertIsNotNone(completed["data"]["processId"])
            self.assertIsNotNone(completed["data"]["actor"]["account"])
            self.assertIsNone(completed["data"]["commandArguments"])
            self.assertTrue(watcher.verify_event_chain(manifest["events"])[0])


if __name__ == "__main__":
    unittest.main()
