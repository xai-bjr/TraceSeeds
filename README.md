# TraceSeed

**A visual provenance workspace for understanding where digital files came from, how they changed, and what evidence is available about their history.**

TraceSeed turns file relationships into an explorable map. Instead of treating a folder as a flat list, it helps you inspect source artefacts, transformations, derived files, deliveries, and integrity fingerprints.

> **Current status: interactive UI prototype.** The first release contains a synthetic demonstration graph and browser-local file hashing. It is not yet a complete forensic chain-of-custody system and does not establish ownership, authorship, or the truth of a file's contents.

## What is in this prototype

- A dark, interactive relationship graph inspired by provenance-analysis workspaces.
- Color-coded source, transformation, derived, delivery, and evidence nodes.
- Searchable artefact list and relationship inspector.
- Pan and zoom controls for the graph.
- Filters for graph node categories.
- Keep and remove-from-session controls.
- Browser-local SHA-256 fingerprinting for files you choose to inspect.
- Exportable JSON session manifest.
- Responsive layout for desktop and smaller screens.

## Run locally

The interface is static HTML, CSS, and JavaScript. No package installation is required.

~~~bash
python -m http.server 8000
~~~

Open the local server address shown by Python, usually http://localhost:8000.

You can also deploy the static files with GitHub Pages by selecting the main branch and the root folder in repository Settings → Pages.

## Privacy model of the prototype

- Files selected through Import are read in your browser only to calculate a SHA-256 digest.
- File contents are not uploaded to a server by this prototype.
- The imported file's name, size, type, timestamp, and digest are held in the current browser session only.
- Reloading the page resets imported session data.
- The included graph is synthetic sample data, not a scan of a real device or dataset.

**A SHA-256 digest is a content fingerprint. It can help detect whether bytes changed when compared with a trusted earlier digest, but it does not independently prove who created a file, when it was created, or whether its claims are true.**

## Planned engineering direction

1. Define a versioned provenance manifest schema.
2. Add reproducible import and export with parent-child relationships.
3. Record transformations with tool identity, parameters, timestamps, and input/output digests.
4. Add optional signed attestations and verifiable manifest history.
5. Add local persistence and an explicit evidence review workflow.
6. Build a test suite for graph integrity, manifest validation, and tamper detection.

These are roadmap items, not completed capabilities.

## Technology

- Semantic HTML
- CSS
- Vanilla JavaScript
- SVG for the relationship graph
- Web Crypto API for browser-local SHA-256 hashing

## Safety and scope

TraceSeed is a provenance-exploration prototype. It is not a certified forensic tool, malware scanner, digital-signature authority, or proof-of-authenticity service. Do not use it as the sole basis for legal, security, or safety-critical decisions.

## Project

- Owner: xai-bjr
- Brand: TechValorPK
- Portfolio: https://xai-bjr.github.io/TechValorPK-Offical-website/
- Repository: https://github.com/xai-bjr/TraceSeeds

