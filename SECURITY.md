# Security Policy

## Supported version

Security fixes are currently targeted at the latest code on the main branch. TraceSeed is an experimental prototype, not a certified forensic product.

## Reporting a vulnerability

Please do not publish an unpatched vulnerability or sensitive evidence data in a public issue. Use GitHub's **Report a vulnerability** feature on this repository when available. If private vulnerability reporting is not enabled, contact the repository maintainer using the contact link in the TechValorPK profile and include only the minimum information required to reproduce the issue.

Do not send private files, passwords, API keys, account credentials, or personal data in a report.

## Security boundaries

- Imported file contents are fingerprinted locally; the browser application does not upload them.
- Local browser storage is not a secure vault.
- A local signing key does not prove real-world signer identity.
- Windows audit evidence depends on host audit policy and SACL configuration.
- RFC 3161 timestamp trust depends on the TSA and CA trust bundle selected by the operator.
- User-exported manifests can contain file names, paths, account identities, process names, command metadata and notes.

Read [the threat model and security-review status](docs/threat-model.md) before relying on TraceSeed.

