#!/usr/bin/env python3
"""Create and verify RFC 3161 timestamps for TraceSeed manifests using OpenSSL."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_tsa_url(url: str) -> str:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        raise ValueError("TSA URL must use HTTPS and include a host.")
    if parsed.username or parsed.password:
        raise ValueError("Do not put TSA credentials in the URL.")
    return url


def find_openssl(executable: str | None = None) -> str:
    path = executable or shutil.which("openssl")
    if not path:
        raise RuntimeError("OpenSSL was not found. Install OpenSSL and add it to PATH, or pass --openssl.")
    return path


def run_openssl(openssl: str, arguments: list[str], timeout: float = 30.0) -> subprocess.CompletedProcess[str]:
    try:
        result = subprocess.run(
            [openssl, *arguments],
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(f"OpenSSL command timed out after {timeout:g} seconds.") from exc
    except OSError as exc:
        raise RuntimeError(f"Could not execute OpenSSL: {exc}") from exc
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or f"OpenSSL exited {result.returncode}").strip()
        raise RuntimeError("OpenSSL failed: " + detail)
    return result


class HTTPSOnlyRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str) -> Any:
        validate_tsa_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def post_timestamp_query(url: str, request_bytes: bytes, timeout: float = 30.0) -> tuple[bytes, str]:
    validate_tsa_url(url)
    request = urllib.request.Request(
        url,
        data=request_bytes,
        headers={
            "Content-Type": "application/timestamp-query",
            "Accept": "application/timestamp-reply",
            "User-Agent": "TraceSeed-RFC3161/0.1",
        },
        method="POST",
    )
    try:
        opener = urllib.request.build_opener(HTTPSOnlyRedirectHandler())
        with opener.open(request, timeout=timeout) as response:
            validate_tsa_url(response.geturl())
            content_type = response.headers.get("Content-Type", "")
            body = response.read(4 * 1024 * 1024 + 1)
            if len(body) > 4 * 1024 * 1024:
                raise RuntimeError("TSA response exceeds the 4 MiB safety limit.")
            if response.status != 200:
                raise RuntimeError(f"TSA returned HTTP {response.status}.")
            if not body:
                raise RuntimeError("TSA returned an empty timestamp response.")
            return body, content_type
    except urllib.error.HTTPError as exc:
        detail = exc.read(2048).decode("utf-8", errors="replace")
        raise RuntimeError(f"TSA returned HTTP {exc.code}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Could not contact the TSA: {exc.reason}") from exc


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb", dir=path.parent, prefix=".traceseed-ts-", suffix=".tmp", delete=False
        ) as handle:
            temp_path = Path(handle.name)
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_path, path)
    finally:
        if temp_path and temp_path.exists():
            try:
                temp_path.unlink()
            except OSError:
                pass


def verify_token(
    manifest_path: Path,
    token_path: Path,
    ca_file: Path,
    untrusted_chain: Path | None = None,
    openssl_executable: str | None = None,
) -> dict[str, Any]:
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Manifest not found: {manifest_path}")
    if not token_path.is_file():
        raise FileNotFoundError(f"Timestamp token not found: {token_path}")
    if not ca_file.is_file():
        raise FileNotFoundError(f"Trusted TSA CA bundle not found: {ca_file}")
    if untrusted_chain and not untrusted_chain.is_file():
        raise FileNotFoundError(f"Untrusted TSA chain file not found: {untrusted_chain}")

    openssl = find_openssl(openssl_executable)
    command = ["ts", "-verify", "-data", str(manifest_path), "-in", str(token_path), "-CAfile", str(ca_file)]
    if untrusted_chain:
        command.extend(["-untrusted", str(untrusted_chain)])
    verified = run_openssl(openssl, command)
    metadata = run_openssl(openssl, ["ts", "-reply", "-in", str(token_path), "-text"])
    return {
        "valid": True,
        "verifiedAt": utc_now(),
        "manifestSha256": sha256_file(manifest_path),
        "timestampTokenSha256": sha256_file(token_path),
        "opensslVerification": (verified.stdout + verified.stderr).strip(),
        "timestampTokenInfo": (metadata.stdout + metadata.stderr).strip()[:16000],
        "opensslVersion": run_openssl(openssl, ["version"]).stdout.strip(),
        "trustSource": str(ca_file.name),
    }


def create_timestamp(
    manifest_path: Path,
    tsa_url: str,
    ca_file: Path,
    untrusted_chain: Path | None = None,
    token_output: Path | None = None,
    sidecar_output: Path | None = None,
    timeout: float = 30.0,
    openssl_executable: str | None = None,
    force: bool = False,
) -> tuple[Path, Path, dict[str, Any]]:
    manifest_path = manifest_path.resolve()
    ca_file = ca_file.resolve()
    untrusted_chain = untrusted_chain.resolve() if untrusted_chain else None
    token_output = (token_output or manifest_path.with_name(manifest_path.name + ".tsr")).resolve()
    sidecar_output = (sidecar_output or manifest_path.with_name(manifest_path.name + ".timestamp.json")).resolve()

    if token_output == manifest_path or sidecar_output == manifest_path:
        raise ValueError("Timestamp token and sidecar outputs must not overwrite the manifest.")
    if token_output == sidecar_output:
        raise ValueError("Timestamp token and sidecar must use different output paths.")
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Manifest not found: {manifest_path}")
    if not ca_file.is_file():
        raise FileNotFoundError(f"Trusted TSA CA bundle not found: {ca_file}")
    if untrusted_chain and not untrusted_chain.is_file():
        raise FileNotFoundError(f"Untrusted TSA chain file not found: {untrusted_chain}")
    validate_tsa_url(tsa_url)
    for output in (token_output, sidecar_output):
        if output.exists() and not force:
            raise FileExistsError(f"Output already exists: {output}. Use --force to replace it.")

    openssl = find_openssl(openssl_executable)
    with tempfile.TemporaryDirectory(prefix="traceseed-ts-") as temp_dir:
        request_path = Path(temp_dir) / "request.tsq"
        run_openssl(openssl, [
            "ts", "-query", "-data", str(manifest_path),
            "-sha256", "-cert", "-out", str(request_path),
        ])
        response, content_type = post_timestamp_query(tsa_url, request_path.read_bytes(), timeout=timeout)
        temp_token = Path(temp_dir) / "response.tsr"
        temp_token.write_bytes(response)
        verify_command = ["ts", "-verify", "-data", str(manifest_path), "-in", str(temp_token), "-CAfile", str(ca_file)]
        if untrusted_chain:
            verify_command.extend(["-untrusted", str(untrusted_chain)])
        verified = run_openssl(openssl, verify_command, timeout=timeout)
        token_info = run_openssl(openssl, ["ts", "-reply", "-in", str(temp_token), "-text"], timeout=timeout)
        version = run_openssl(openssl, ["version"]).stdout.strip()

        token_bytes = response
        data_hash = sha256_file(manifest_path)
        token_hash = hashlib.sha256(token_bytes).hexdigest()
        sidecar = {
            "schema": "traceseed.rfc3161-timestamp",
            "version": 1,
            "protocol": "RFC 3161 Time-Stamp Protocol",
            "dataFile": manifest_path.name,
            "dataSha256": data_hash,
            "tsaUrl": tsa_url,
            "tsaResponseContentType": content_type,
            "timestampTokenFile": token_output.name,
            "timestampTokenSha256": token_hash,
            "createdAtLocal": utc_now(),
            "opensslVersion": version,
            "verification": {
                "valid": True,
                "verifiedAtLocal": utc_now(),
                "trustedCaBundleFile": ca_file.name,
                "trustedCaBundleSha256": sha256_file(ca_file),
                "untrustedChainFile": untrusted_chain.name if untrusted_chain else None,
                "untrustedChainSha256": sha256_file(untrusted_chain) if untrusted_chain else None,
                "result": (verified.stdout + verified.stderr).strip(),
                "tokenInfo": (token_info.stdout + token_info.stderr).strip()[:16000],
            },
            "notice": (
                "The TSA receives the manifest digest, not the manifest bytes. The token proves that "
                "the digest was timestamped by the TSA; trust depends on the supplied CA trust bundle."
            ),
        }

        atomic_write(token_output, token_bytes)
        try:
            atomic_write(sidecar_output, (json.dumps(sidecar, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
        except Exception:
            token_output.unlink(missing_ok=True)
            raise

    return token_output, sidecar_output, sidecar


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Create and verify RFC 3161 timestamps for TraceSeed files.")
    subparsers = parser.add_subparsers(dest="action", required=True)

    stamp = subparsers.add_parser("stamp", help="Request and verify a trusted external timestamp.")
    stamp.add_argument("manifest", type=Path)
    stamp.add_argument("--tsa-url", required=True, help="HTTPS RFC 3161 TSA endpoint.")
    stamp.add_argument("--ca-file", type=Path, required=True, help="Trusted TSA root CA bundle in PEM format.")
    stamp.add_argument("--untrusted-chain", type=Path, default=None, help="Optional intermediate TSA certificate chain in PEM format.")
    stamp.add_argument("--token-output", type=Path, default=None)
    stamp.add_argument("--sidecar-output", type=Path, default=None)
    stamp.add_argument("--timeout", type=float, default=30.0)
    stamp.add_argument("--openssl", default=None)
    stamp.add_argument("--force", action="store_true")

    verify = subparsers.add_parser("verify", help="Verify a saved timestamp token against the manifest.")
    verify.add_argument("manifest", type=Path)
    verify.add_argument("token", type=Path)
    verify.add_argument("--ca-file", type=Path, required=True)
    verify.add_argument("--untrusted-chain", type=Path, default=None)
    verify.add_argument("--openssl", default=None)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        if args.action == "stamp":
            if args.timeout < 1 or args.timeout > 300:
                raise ValueError("--timeout must be between 1 and 300 seconds.")
            token, sidecar, result = create_timestamp(
                args.manifest, args.tsa_url, args.ca_file, args.untrusted_chain,
                args.token_output, args.sidecar_output, args.timeout, args.openssl, args.force,
            )
            print("RFC 3161 timestamp verified.")
            print(f"Manifest SHA-256: {result['dataSha256']}")
            print(f"Timestamp token: {token}")
            print(f"Sidecar metadata: {sidecar}")
            print("Keep the manifest, .tsr token, sidecar, and TSA trust bundle together.")
            return 0

        result = verify_token(
            args.manifest, args.token, args.ca_file, args.untrusted_chain, args.openssl,
        )
        print("RFC 3161 timestamp verification: VALID")
        print(f"Manifest SHA-256: {result['manifestSha256']}")
        print(f"Timestamp token SHA-256: {result['timestampTokenSha256']}")
        print(result["opensslVerification"])
        return 0
    except (OSError, ValueError, RuntimeError, FileExistsError) as exc:
        print(f"TraceSeed timestamp error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
