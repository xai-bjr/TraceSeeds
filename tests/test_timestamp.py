import hashlib
import importlib.util
import tempfile
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "watcher" / "timestamp_manifest.py"
SPEC = importlib.util.spec_from_file_location("traceseed_timestamp", MODULE_PATH)
timestamp = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
SPEC.loader.exec_module(timestamp)


class TimestampTests(unittest.TestCase):
    def test_tsa_endpoint_must_use_https(self):
        self.assertEqual(timestamp.validate_tsa_url("https://tsa.example.test/rfc3161"), "https://tsa.example.test/rfc3161")
        with self.assertRaisesRegex(ValueError, "HTTPS"):
            timestamp.validate_tsa_url("http://tsa.example.test/rfc3161")

    def test_tsa_url_cannot_embed_credentials(self):
        with self.assertRaisesRegex(ValueError, "credentials"):
            timestamp.validate_tsa_url("https://user:password@tsa.example.test/rfc3161")

    def test_hash_file_matches_sha256(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "manifest.json"
            path.write_bytes(b'{"schema":"traceseed.provenance"}')
            self.assertEqual(timestamp.sha256_file(path), hashlib.sha256(path.read_bytes()).hexdigest())

    def test_atomic_write_creates_exact_bytes(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "signature.tsr"
            timestamp.atomic_write(path, b"timestamp token bytes")
            self.assertEqual(path.read_bytes(), b"timestamp token bytes")
            self.assertEqual(list(Path(temp).glob("*.traceseed-tmp")), [])

    def test_stamp_rejects_untrusted_http_endpoint_before_network_access(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            manifest = root / "manifest.json"
            ca_file = root / "tsa-roots.pem"
            manifest.write_text("{}", encoding="utf-8")
            ca_file.write_text("not parsed because URL validation runs first", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "HTTPS"):
                timestamp.create_timestamp(manifest, "http://tsa.example.test", ca_file)

    def test_verify_requires_manifest_token_and_trust_bundle(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            with self.assertRaises(FileNotFoundError):
                timestamp.verify_token(root / "missing.json", root / "missing.tsr", root / "missing-ca.pem")


    def test_timestamp_redirect_cannot_downgrade_to_http(self):
        handler = timestamp.HTTPSOnlyRedirectHandler()
        request = timestamp.urllib.request.Request("https://tsa.example.test/rfc3161")
        with self.assertRaisesRegex(ValueError, "HTTPS"):
            handler.redirect_request(request, None, 302, "Found", {}, "http://attacker.example.test/redirect")


if __name__ == "__main__":
    unittest.main()
