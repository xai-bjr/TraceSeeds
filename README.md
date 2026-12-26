# TraceSeed

[![Checks](https://github.com/xai-bjr/TraceSeeds/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/xai-bjr/TraceSeeds/actions/workflows/tests.yml)

**A local-first visual provenance workspace for understanding where digital files came from, how they changed, and what evidence is available about their history.**

TraceSeed turns artefact relationships into an explorable graph. It is designed for people who need to review file lineage, compare content fingerprints, record transformations, and exchange a portable provenance manifest.

## Current capabilities (0.2 prototype)

- Interactive relationship graph with pan, zoom, filtering, and connected-node highlighting.
- Import files into a browser-local workspace and calculate actual SHA-256 fingerprints.
- Persist artefact metadata, transformation records, and event history in IndexedDB where supported.
- Record user-described transformations with one or more inputs, one output, tool/version, parameters, timestamp, and notes.
- Validate manifest structure, required artefact references, and acyclic transformation lineage.
- Maintain a hash-linked event history and verify the event chain.
- Export and import versioned JSON provenance manifests.
- Sign manifests with a browser-generated ECDSA P-256 key and verify signatures using the public key embedded in the manifest.
- Re-hash a selected file and compare its bytes with a previously recorded digest.
- Keep the demonstration graph visible or hide it to work with imported artefacts only.
- Export data without uploading file contents to a server.

## Run locally

Requires a modern browser with Web Crypto and IndexedDB support. HTTPS or localhost is required for cryptographic operations.

~~~bash
git clone https://github.com/xai-bjr/TraceSeeds.git
cd TraceSeeds
python -m http.server 8000
~~~

Open http://localhost:8000.

No runtime package installation is required. The Node.js test suite uses built-in modules only.

## How to use the workspace

1. Select **Import files** and choose one or more files. TraceSeed reads each selected file in the browser to calculate its SHA-256 digest. File bytes are not uploaded or retained.
2. Select **Record transform**. Choose one or more input artefacts and an output artefact, then enter the operation name, tool, optional version, parameters, and notes.
3. Select a file node to inspect its recorded digest and lineage. Use **Verify file bytes** to choose a file and compare its current digest and size with the record.
4. Select **Export manifest** to save a portable JSON manifest.
5. Select **Sign & export** to sign the manifest with a local ECDSA P-256 key.
6. Use **Import manifest** to replace the current local workspace from a validated manifest, or **Verify manifest** to inspect an exported manifest without importing it.

Imported manifests replace the current workspace only after confirmation. Export your current manifest first if you want to preserve it.

## Manifest format

The portable format is documented in [docs/manifest-v1.md](docs/manifest-v1.md), with its machine-readable [JSON Schema](docs/manifest-v1.schema.json).

## Integrity model and security boundaries

- **SHA-256 fingerprints** detect byte differences when compared with a trusted recorded digest. A digest does not prove who created a file, where it came from, or when it existed.
- **Transformation records** are user-entered statements. TraceSeed does not automatically observe other applications or independently prove that an operation took place.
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

The test suite covers canonical JSON serialization, SHA-256 output, manifest structure, missing references, cyclic lineage, and event-chain tampering/reordering.

## Roadmap

- Automated watchers/connectors that record transformations from supported applications.
- Import/export adapters for common provenance formats.
- External timestamping and trusted identity verification.
- More complete evidence review, timeline, and comparison tools.
- Cross-browser and accessibility testing.
- Security review before any forensic or regulated use.

These roadmap items are not claimed as implemented.

## Scope disclaimer

TraceSeed is an experimental provenance exploration and integrity-checking tool. It is not a certified forensic product, malware scanner, trusted timestamp authority, digital identity provider, or proof that a file's content is truthful. Do not use it as the sole basis for legal, security, medical, or safety-critical decisions.

## Project

- Brand: TechValorPK
- Portfolio: https://xai-bjr.github.io/TechValorPK-Offical-website/
- Repository: https://github.com/xai-bjr/TraceSeeds
