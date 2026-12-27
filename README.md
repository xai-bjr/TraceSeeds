# TraceSeed

[![Checks](https://github.com/xai-bjr/TraceSeeds/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/xai-bjr/TraceSeeds/actions/workflows/tests.yml)

**A local-first visual provenance workspace for understanding where digital files came from, how they changed, and what evidence is available about their history.**

TraceSeed turns artefact relationships into an explorable graph. It is designed for people who need to review file lineage, compare content fingerprints, record transformations, and exchange a portable provenance manifest.

## Current capabilities (0.4 prototype)

- Interactive relationship graph with pan, zoom, filtering, and connected-node highlighting.
- Import files into a browser-local workspace and calculate actual SHA-256 fingerprints.
- Persist artefact metadata, transformation records, and event history in IndexedDB where supported.
- Record user-described transformations with one or more inputs, one output, tool/version, parameters, timestamp, and notes.
- Monitor a local directory with the optional Python watcher; record observed file creation, content changes, and deletion as new artefacts and hash-linked events.
- Import watcher-generated manifests into the browser graph; distinguish filesystem-observed changes from user-entered transformation claims.
- On Windows, ingest Security Event 4663 records for the OS-reported account/SID, process executable, PID and access rights on an audited folder.
- Launch native command-line applications through a TraceSeed wrapper that fingerprints inputs and outputs and records process identity, exit code and duration.
- Request and verify external RFC 3161 timestamp tokens for manifest files with OpenSSL and an operator-selected CA trust bundle.
- Run CodeQL static analysis for JavaScript and Python.
- Validate manifest structure, required artefact references, and acyclic transformation lineage.
- Maintain a hash-linked event history and verify the event chain.
- Export and import versioned JSON provenance manifests.
- Sign manifests with a browser-generated ECDSA P-256 key and verify signatures using the public key embedded in the manifest.
- Re-hash a selected file and compare its bytes with a previously recorded digest.
- Keep the demonstration graph visible or hide it to work with imported artefacts only.
- Export data without uploading file contents to a server.

## Run locally

Requires a modern browser with Web Crypto and IndexedDB support. HTTPS or localhost is required for cryptographic operations. The optional filesystem watcher, native process wrapper and RFC 3161 utility require Python 3.10 or newer and use only the Python standard library. Windows attribution also requires elevated PowerShell and Windows Security file-system auditing. RFC 3161 timestamping requires OpenSSL and a TSA endpoint plus trusted CA bundle.

~~~bash
git clone https://github.com/xai-bjr/TraceSeeds.git
cd TraceSeeds
python -m http.server 8000
~~~

Open http://localhost:8000.

No runtime package installation is required. The browser app uses no backend. The Node.js and Python test suites use built-in modules and standard-library tools only.

## How to use the workspace

1. Select **Import files** and choose one or more files. TraceSeed reads each selected file in the browser to calculate its SHA-256 digest. File bytes are not uploaded or retained.
2. Select **Record transform**. Choose one or more input artefacts and an output artefact, then enter the operation name, tool, optional version, parameters, and notes.
3. Select a file node to inspect its recorded digest and lineage. Use **Verify file bytes** to choose a file and compare its current digest and size with the record.
4. Select **Export manifest** to save a portable JSON manifest.
5. Select **Sign & export** to sign the manifest with a local ECDSA P-256 key.
6. Use **Import manifest** to replace the current local workspace from a validated manifest, or **Verify manifest** to inspect an exported manifest without importing it.

Imported manifests replace the current workspace only after confirmation. Export your current manifest first if you want to preserve it.


## Automatic filesystem observation

The local watcher records changes in a folder while it is running. It does not upload or retain file contents.

~~~bash
python watcher/traceseed_watch.py "C:/path/to/folder" --output "C:/path/to/folder-history.traceseed.json"
~~~

- Default poll interval: 2 seconds (`--interval`).
- Stable files are fully re-hashed every 30 seconds by default (`--full-hash-interval`); changes to size or host modification time trigger an immediate hash.
- Files larger than 512 MiB are skipped by default (`--max-file-mb`).
- Common generated directories such as `.git`, `.venv`, `node_modules`, `build`, and `dist` are excluded by default. Add more relative-path globs with `--exclude`.
- Use `--once` for a single baseline/reconciliation scan.
- Keep the manifest outside the watched folder. The default output, when `--output` is omitted, is placed beside the watched directory.

After the watcher creates a manifest, open the TraceSeed browser app and use **Import manifest**. The graph will show the files and observed versions. A `filesystem-observed` edge means the watcher saw different bytes at the same relative path; it does not identify the process or person responsible.

**Polling limitations:** very short-lived changes between scans can be missed. During downtime, the watcher can compare the current state with the last recorded state but cannot reconstruct intermediate versions. Incomplete scans do not generate deletion claims. File modification times are host metadata, not trusted timestamps.


## Process and user attribution (Windows)

Open PowerShell as Administrator and apply a scoped audit SACL to a dedicated folder:

~~~powershell
Set-ExecutionPolicy -Scope Process Bypass
.\watcher\enable_windows_auditing.ps1 -RootPath "D:\TraceSeedWatch"
~~~

Run the watcher elevated with Windows audit enabled:

~~~powershell
python .\watcher\traceseed_watch.py "D:\TraceSeedWatch" --output "D:\TraceSeedWatch-History.traceseed.json" --windows-audit
~~~

Read [Windows attribution setup and limitations](docs/windows-attribution.md) first. Audit Event 4663 depends on a matching SACL; local administrators can change audit policy or clear local logs.

## Native application capture

Wrap a command-line app such as FFmpeg:

~~~powershell
python .\watcher\traceseed_run.py --manifest ".\trace-history.traceseed.json" --tool "FFmpeg" --input ".\original.mp4" --output ".\preview.mp4" -- ffmpeg -y -i ".\original.mp4" -vf scale=1280:-2 ".\preview.mp4"
~~~

Raw command arguments are not stored unless **--record-command** is explicitly supplied. See [native integration guidance](docs/native-integrations.md). GUI applications can be attributed through Windows Security auditing on an audited folder.

## External trusted timestamp

Use an RFC 3161 TSA endpoint and trusted CA bundle selected by you:

~~~powershell
python .\watcher\timestamp_manifest.py stamp ".\trace-history.traceseed.json" --tsa-url "https://YOUR-RFC3161-TSA-ENDPOINT" --ca-file ".\trusted-tsa-roots.pem"
~~~

This produces a separate binary timestamp token (.tsr) and sidecar. Verify it later with the original manifest and same trusted CA bundle. No TSA provider is preselected. See [RFC 3161 timestamping](docs/external-timestamps.md).

## Manifest format

The portable format is documented in [docs/manifest-v1.md](docs/manifest-v1.md), with its machine-readable [JSON Schema](docs/manifest-v1.schema.json).

## Integrity model and security boundaries

- **SHA-256 fingerprints** detect byte differences when compared with a trusted recorded digest. A digest does not prove who created a file, where it came from, or when it existed.
- **User-recorded transformations** are statements entered by the workspace author. **Filesystem-observed transformations** mean the watcher observed a different byte fingerprint at a path between scans. **Windows-attributed access events** come from the host Security log and can identify the OS-reported account and process for a matching SACL event; they are not protected from a local administrator.
- **Hash-linked events** detect changes to the recorded event payloads or ordering when a manifest is verified. They do not prevent a person with control of the local browser profile from replacing the entire workspace and recomputing its history.
- **ECDSA signatures** verify that the manifest payload matches the public key embedded in that manifest. The key is self-generated in the browser; it does not certify the signer's real-world identity. Establish trust in the public key through a separate trusted channel.
- The private signing key is stored in browser-local IndexedDB when supported. Clearing browser site data can remove the key. Signed manifests remain verifiable with their included public key.
- Browser-local storage is not a secure vault. Protect the device account and export important manifests to a separately controlled location.
- Exported manifests can contain filenames, timestamps, hashes, transformation names, parameters, notes, and event history. Review them for sensitive information before sharing; a digital signature does not make the contents safe to disclose.
- The demo graph contains synthetic example relationships. It is not evidence from a real device or investigation.

## Automated tests

~~~bash
npm test
~~~

The Node.js tests cover canonical JSON serialization, SHA-256 output, manifest structure, missing references, cyclic lineage, event-chain tampering, ECDSA signatures, and UI wiring. The Python tests cover filesystem baselines, content revisions, metadata-only changes, deletion observations, incomplete scans, cross-language event-chain verification, Windows audit-field mapping, native process capture, and RFC 3161 client validation. CodeQL scans Python and JavaScript for common code-security issues.

## Roadmap

- Linux auditd and macOS Endpoint Security integrations.
- App-specific connectors and richer multi-output process lineage.
- Trusted signer identity and key revocation support.
- More complete evidence review, timeline, and comparison tools.
- Cross-browser and accessibility testing.
- Independent third-party security review before any forensic or regulated use.

These roadmap items are not claimed as implemented.

## Scope disclaimer

TraceSeed is an experimental provenance exploration and integrity-checking tool. It is not a certified forensic product, malware scanner, trusted timestamp authority, digital identity provider, or proof that a file's content is truthful. Do not use it as the sole basis for legal, security, medical, or safety-critical decisions.

## Project

- Brand: TechValorPK
- Portfolio: https://xai-bjr.github.io/TechValorPK-Offical-website/
- Repository: https://github.com/xai-bjr/TraceSeeds
