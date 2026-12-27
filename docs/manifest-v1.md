# TraceSeed provenance manifest v1

The portable file format used by TraceSeed is identified by:

- Schema identifier: `traceseed.provenance`
- Version: `1`
- JSON Schema: [manifest-v1.schema.json](manifest-v1.schema.json)

## Top-level records

| Field | Purpose |
|---|---|
| `artifacts` | File metadata and optional SHA-256 content fingerprints. File bytes are not embedded. |
| `transformations` | User-described operations connecting one or more input artefacts to one output artefact. |
| `events` | Hash-linked records of TraceSeed workspace actions. |
| `signature` | Optional ECDSA P-256 signature over the manifest payload, excluding the signature object itself. |

## Transformation semantics

A transformation records the input artefact IDs, output artefact ID, operation name, tool and optional version, parameters, notes, and user-entered event time. The current application labels these as `user-recorded`.

TraceSeed does not infer what an application did internally. A `user-recorded` transformation means the workspace author entered that statement. A `filesystem-observed` transformation means the watcher observed a new content version at a path and linked it to the last observed version at that same path. The latter is not proof that the file was created by a particular tool, user, or workflow.

The transformation graph must be acyclic. Every input and output ID must refer to an artefact in the same manifest.

## Filesystem watcher observations

The optional Python 3.10+ watcher polls one directory and its subdirectories (two seconds by default). It checks file size and host-reported modification metadata during each scan, re-hashes unchanged files every 30 seconds by default, and immediately re-hashes files whose metadata changes. Use `--full-hash-interval 0` to hash every file on every scan. It records files present during its baseline scan, later content changes, and paths no longer present during a scan. On content change, it creates a new artefact version and a `filesystem-observed` transformation connecting the last observed version to the new one.

Watcher events use the same canonical JSON and SHA-256 event-chain construction described above, allowing the browser verifier to check a watcher-created manifest.

Polling is not a complete operating-system audit log:

- Changes that happen and are reversed between scans can be missed.
- The watcher cannot identify the user, process, application, or exact time responsible for a change.
- File modification times are host-reported metadata, not trusted timestamps.
- Files larger than the configured limit and configured/excluded directories are skipped.
- The watcher needs to be running to observe changes; after downtime it can compare current state with the last scan but cannot reconstruct intermediate versions.
- It hashes file contents to detect content changes. It does not copy or retain the contents.

Run it with:

~~~bash
python watcher/traceseed_watch.py ./folder-to-watch --output ./folder-history.traceseed.json
~~~

By default, the manifest is placed beside the watched directory. Keep the manifest outside the watched directory and protect it from modification. Import the generated JSON in the TraceSeed browser app using **Import manifest**.

## Windows Security audit activity

On Windows, the optional Security Event 4663 reader can append OS-reported actor and process attribution to the event log: account/domain/SID, process executable, PID, object path and access rights. It requires a matching folder SACL and Audit File System success policy. The browser graph shows these records as evidence nodes linked to a known artefact when its path is present in the watcher's index.

Windows audit setup and operational limits are documented in [windows-attribution.md](windows-attribution.md). A local administrator can change SACLs/policy or clear local logs; this is not tamper-proof against an administrator.

## Native process execution

The CLI wrapper creates `process-observed` transformation records for explicitly supplied input and output files and records the launched process ID and current account. Raw command arguments are not saved unless the operator opts in. See [native-integrations.md](native-integrations.md).

## External timestamp tokens

An RFC 3161 token is stored beside the manifest, not inside it, so the exact file bytes remain unchanged. Verification uses OpenSSL and a trusted CA bundle selected by the operator. See [external-timestamps.md](external-timestamps.md).

## Event-chain construction

Each event has the following hash payload:

```json
{
  "id": "event identifier",
  "sequence": 1,
  "occurredAt": "ISO-8601 timestamp",
  "type": "artifact.imported",
  "data": {},
  "previousHash": "GENESIS"
}
```

The payload is serialized as canonical JSON (object keys sorted recursively, UTF-8 encoded) and hashed with SHA-256. The first event uses `GENESIS`; each later event uses the previous event's hash. The `hash` field itself is excluded from its own payload.

This detects accidental or unauthorised changes to individual event payloads and ordering when the chain is checked. It does not prevent someone controlling the whole local workspace from replacing the complete event history and recomputing it.

## Digital signatures

TraceSeed 0.2 signs the canonical JSON representation of the complete manifest with the `signature` property omitted. The algorithm is ECDSA over P-256 with SHA-256. Public keys are exported as SubjectPublicKeyInfo (SPKI) and base64 encoded. Web Crypto signatures use the platform's ECDSA signature representation.

A verifier checks that the payload matches the signature and public key included in the manifest. The public key is self-generated in the browser and is not a trusted identity certificate. Verify the key owner separately before relying on a signature.

## Content fingerprints

SHA-256 fingerprints represent the bytes of a file at the moment TraceSeed reads it. A later file verification hashes a newly selected file and compares its digest and size with the stored record.

Matching bytes support a narrow integrity statement: the selected file is byte-identical to the recorded fingerprint (subject to the security properties of SHA-256). Hashes do not prove authorship, origin, creation time, or truth of contents.

## Privacy

The manifest can contain filenames, file types, sizes, timestamps, hashes, tool names, transformation parameters, free-text notes, and event history. Review it before sharing. Do not place passwords, API keys, or confidential details in notes or parameters.

