# TraceSeed threat model and security-review status

**Status:** internal engineering review draft. This is not an independent security audit, penetration test, forensic validation, or certification.

## Scope

This review covers:
- Static browser application, local IndexedDB workspace and Web Crypto signing.
- JSON provenance manifests and the event hash chain.
- Python filesystem watcher.
- Optional Windows Security Event 4663 ingestion.
- Native command-line process wrapper.
- RFC 3161 timestamp client and verifier.
- GitHub Actions test and CodeQL workflows.

## Assets

1. Source and derived file fingerprints.
2. Provenance relationships and transformation statements.
3. Actor/process metadata from local OS audit records.
4. Event-chain history.
5. Browser ECDSA private signing key.
6. RFC 3161 timestamp tokens and their trust-chain material.
7. User filenames, paths, account names, process names, notes and command metadata.

## Trust boundaries and assumptions

- The browser application and Python tools run on a host controlled by the user.
- The local OS and its Security log are trusted only to the extent that the host is not compromised and the actor does not have sufficient privilege to alter the audit configuration or logs.
- A Windows Event 4663 record is an OS-generated audit record for a matching SACL. It can report subject SID/account, object name, process ID and process executable. TraceSeed cannot independently prove the OS event is genuine after the event is exported.
- A filesystem polling record proves only that the watcher observed a particular state at a scan. It does not reconstruct changes between scans.
- A process-wrapper record proves only that the wrapper observed its own launched process and the before/after file fingerprints. It does not sandbox the application or observe all child-process activity.
- A self-generated browser signing key identifies a key, not a real-world person.
- An RFC 3161 token can provide an externally signed time assertion for a digest when verified against a trusted TSA certificate chain. Trust in the TSA and CA bundle is external to TraceSeed.

## Threats and controls

| Threat | Current control | Residual risk |
|---|---|---|
| File bytes change after import | SHA-256 re-verification | No proof of source or authorship |
| Manifest fields or event records are altered | Event hash chain and optional ECDSA manifest signature | A local attacker with full control can replace and re-hash an unsigned workspace; key trust is external |
| Fake or untrusted timestamp response | OpenSSL verification against user-supplied trusted CA bundle | Provider choice and CA acquisition must be independently verified |
| Windows attribution disabled or incomplete | Scoped SACL setup and Event 4663 cursor | Admins can change SACL/policy, clear logs, or bypass event capture |
| Secrets leak through command arguments | Arguments redacted by default; explicit opt-in to store them | Executable paths, filenames and user identity can still be sensitive |
| Compromised host | No claim of protection | A compromised host can falsify local observations and keys |

## High-priority residual risks

- Windows PowerShell setup and Security log ingestion need validation on supported real Windows versions and filesystems.
- Windows Security log retention, event volume and log-clear monitoring need operational testing.
- RFC 3161 TSA interoperability needs testing with selected providers and trusted roots.
- Browser import, persistence and signature workflows need cross-browser testing.
- Process wrapper behaviour with child processes, timeouts, in-place outputs and non-zero exits needs broader testing.
- An independent reviewer should inspect the code, threat model, Windows audit setup, timestamp trust flow, and release process before any forensic, legal, regulated, or high-assurance use.

## Security review status

Implemented in repository:
- Dependency-free unit tests for core integrity, watcher, Windows event mapping, native process execution and timestamp input handling.
- GitHub CodeQL workflow for JavaScript and Python static analysis.
- Explicit security boundaries and local data handling documentation.

Not completed:
- Independent third-party security review.
- Penetration test.
- Verified real-world TSA interoperability test using a provider and CA chain selected by the project owner.
- Live Windows audit integration test on the project owner's machine.
- Formal assurance or certification.

Do not describe TraceSeed as independently audited or forensically certified until a qualified external review has been completed and its scope and findings have been published.

