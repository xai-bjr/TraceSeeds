# Trusted external timestamps (RFC 3161)

TraceSeed can request a timestamp token from an RFC 3161 Time-Stamping Authority (TSA) and verify it against a CA trust bundle that you supply.

The timestamp is stored separately from the manifest so the manifest bytes do not change after they have been timestamped.

## Requirements

- Python 3.10 or newer.
- OpenSSL available in PATH (or supply **--openssl**).
- An RFC 3161 TSA HTTPS endpoint.
- The TSA's trusted root CA certificate bundle in PEM format, obtained from the provider through a trusted channel.
- An intermediate certificate bundle when required by the provider.

TraceSeed does not hard-code a TSA provider or CA root. A timestamp is only as trustworthy as the TSA and trust roots you choose.

## Create a timestamp

~~~powershell
python .\watcher\timestamp_manifest.py stamp ".\trace-history.traceseed.json" --tsa-url "https://YOUR-RFC3161-TSA-ENDPOINT" --ca-file ".\trusted-tsa-roots.pem"
~~~

Add **--untrusted-chain ".\tsa-intermediates.pem"** if the provider requires an intermediate chain file.

The tool:
1. Uses OpenSSL to create a SHA-256 RFC 3161 timestamp request for the manifest.
2. Sends the timestamp request over HTTPS. The TSA receives the digest, not the manifest bytes.
3. Saves the binary timestamp response as **trace-history.traceseed.json.tsr**.
4. Verifies the response against the original manifest and the supplied CA trust bundle.
5. Writes a companion **trace-history.traceseed.json.timestamp.json** sidecar containing hashes, the TSA endpoint, OpenSSL verification output, and token metadata.

The script refuses to overwrite existing token or sidecar files unless you use **--force**.

## Verify later

Keep the original manifest, .tsr token, sidecar and trusted CA bundle together.

~~~powershell
python .\watcher\timestamp_manifest.py verify ".\trace-history.traceseed.json" ".\trace-history.traceseed.json.tsr" --ca-file ".\trusted-tsa-roots.pem"
~~~

Add the same **--untrusted-chain** option when required. Verification checks that the token refers to the exact manifest bytes and that the TSA signature chains to the CA bundle you supplied. If the manifest changes, verification should fail.

## Trust and privacy notes

- The TSA receives a cryptographic digest, not the manifest content. It can still see the request time, network address, and endpoint metadata.
- Obtain the CA trust bundle from the TSA provider and verify its provenance independently. Do not use an arbitrary certificate just because a verification command accepts it.
- The token's generation time is certified under the TSA's policy and certificate chain. This does not prove when a file was originally created or whether its content is true.
- A timestamp token is not a signer identity certificate for the person who created the manifest.
- The sidecar is convenient metadata, not the trust anchor. Preserve and verify the binary .tsr token with the original manifest and trusted CA bundle.
- GitHub CI tests the URL validation, hashing and file-handling logic. It does not contact a real TSA or independently validate a provider in this repository.

## OpenSSL reference

OpenSSL documents RFC 3161 request generation and response verification through **openssl ts -query** and **openssl ts -verify**: [OpenSSL TS command](https://docs.openssl.org/master/man1/openssl-ts/).

