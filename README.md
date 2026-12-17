# Knolo Agent Security Hardening Pack

[![Verify Knolo Security Pack](https://github.com/Matheus3246/knolo-agent-security-pack/actions/workflows/verify.yml/badge.svg)](https://github.com/Matheus3246/knolo-agent-security-pack/actions/workflows/verify.yml)

An open-licensed (**Apache-2.0**) [Knolo](https://github.com/HiveForensics-AI/knolo-core) V5 Knowledge Pack covering practical **MCP & AI Agent Runtime Security Hardening**, built to verify all four Knolo cryptographic layers on one corpus and prove **bit-for-bit root agreement across TypeScript, Rust, and Python**.

> **Epistemic boundary:** A receipt is an integrity check. `SATISFIED` means the declared KAR evidence requirements were met against the pinned image; `WARRANTED_IN_SCOPE` means the KITE verdict held across declared counterfactual changes. None of these checks prove universal truth or system safety.

## What is inside

### 1. Six Original Security Playbooks (`skills/`)

1. [`mcp-schema-and-prototype-guards`](skills/mcp-schema-and-prototype-guards/SKILL.md) — own `__proto__`/constructor key rejection, `Object.hasOwn` enforcement, out-of-band caller binding, fail-closed `AUDIT_UNAVAILABLE`.
2. [`prompt-injection-and-tool-isolation`](skills/prompt-injection-and-tool-isolation/SKILL.md) — untrusted retrieved data boundaries, read-only default mounts, private memory separation, deny-default policy.
3. [`ssrf-and-egress-controls`](skills/ssrf-and-egress-controls/SKILL.md) — offline verification guarantees, post-DNS private/loopback/metadata IP blocking, redirect re-validation, build-vs-publish isolation.
4. [`secret-scanning-and-receipt-redaction`](skills/secret-scanning-and-receipt-redaction/SKILL.md) — `--redact` portable receipt hygiene, query-text retention awareness, normalized build manifests, `knolo-verified-answer-v1` citations.
5. [`cryptographic-pinning-and-toctou`](skills/cryptographic-pinning-and-toctou/SKILL.md) — `byteSha256` + `stateRoot` + `policyRoot` pinning, in-memory verified mounting, KAR sidecar binding, tamper rejection tests.
6. [`cross-runtime-unicode-determinism`](skills/cross-runtime-unicode-determinism/SKILL.md) — UTF-16 vs UTF-8 sorting parity, KAR witness ordering (`None` before `""`), strict Gregorian calendar dates, canonical CBOR/JSON across TS/Rust/Python.

### 2. Full 4-Layer Cryptographic Proof Chain (`verification/`)

| Layer | Artifact | Verified Digest / Outcome |
| --- | --- | --- |
| **V5 Image Pin** | [`verification/skills.v5`](verification/skills.v5) · [`pins.json`](verification/pins.json) | `byteSha256`: `ec887b23d645b37e874b4ddf53d0bc6ba59023c4015a6768647a67844406e0da`<br>`stateRoot`: `sha256-451ab58935d71ae26ef2b15fa05d912967a957b67b57bcf5d4d580fcb845a43e` |
| **CEG / KAR Graph** | [`verification/security.ceg.yaml`](verification/security.ceg.yaml) · [`security.kar.json`](verification/security.kar.json) | `knowledgeRoot`: `sha256-a642b8b4cd12e08e5e37bca31c72ab2fa9931f90b20f311d8cd5682d1a821699`<br>`semanticRoot`: `sha256-6f8a7b889f1bf4cee26fb657b16541bfe0840565afddee59985faca71e111b7a` |
| **KAR (`SATISFIED`)** | [`kar-satisfied.plan.json`](verification/kar-satisfied.plan.json) · [`kar-satisfied.evaluation.json`](verification/kar-satisfied.evaluation.json) | `karRoot`: `sha256-d19d2734db976141a2d87a578b376ebed732ca9782379a2f2f3c95318394d4e7` |
| **KAR (`UNSATISFIED`)** | [`kar-unsatisfied.plan.json`](verification/kar-unsatisfied.plan.json) · [`kar-unsatisfied.evaluation.json`](verification/kar-unsatisfied.evaluation.json) | `karRoot`: `sha256-9cde9513c3758a73ba426e0dd8b58bb37b697ae3b13a12b1ca12444a49d19b66` (missing `hardware-tpm-attestation`) |
| **KITE (Invariant)** | [`kite/world-warranted.json`](verification/kite/world-warranted.json) · [`certificate-warranted.json`](verification/kite/certificate-warranted.json) | `WARRANTED_IN_SCOPE` · `invarianceRoot`: `sha256-c2234c42499946308ab6359f273839c35e756199de5787fe1cdad75a0c3e99b9` (bound to `semanticRoot`) |
| **KITE (Counterfactual)** | [`kite/world-counterfactual-flip.json`](verification/kite/world-counterfactual-flip.json) · [`certificate-counterfactual-flip.json`](verification/kite/certificate-counterfactual-flip.json) | `SUPPORTED_OPEN_WORLD` · `witness`: `["retract-pin-guard"]` · `invarianceRoot`: `sha256-8658290d6a65f54d5d163ce2a661356c6361e620ec7ae108b52935ceaf0995d5` |
| **Portable Receipts** | [`query-receipt-ordinary.json`](verification/receipts/query-receipt-ordinary.json) · [`query-receipt-redacted.json`](verification/receipts/query-receipt-redacted.json) | Both `ok: true`, `integrity: "record-and-replay"`, `decision: "allow"` (`redactedCaller: false` vs `true`) |
| **Verified Answer** | [`verified-answer.json`](verification/receipts/verified-answer.json) | `knolo-verified-answer-v1` · `bundleSha256`: `sha256-028827a78cc80949c4c2c227840ab92207d333bed2d686858249b4d14e649dd9` |

### 3. Offline Interactive Explorer (`explorer.html`)

Open [`explorer.html`](explorer.html) directly in any browser (zero external scripts or network calls), or inspect the live static build at **[`https://matheus3246.github.io/knolo-agent-security-pack/explorer.html`](https://matheus3246.github.io/knolo-agent-security-pack/explorer.html)**, to:
- Recompute `bundleSha256` live in-browser via Web Crypto SHA-256 against `verified-answer.json`.
- Click **Simulate 1-Char Tamper** (or load a local `.json` bundle) to observe immediate digest mismatch detection.
- Inspect the side-by-side **Ordinary vs `--redact`** receipt diff, KAR/KITE decisions, and all six skills.

## Replay a fresh MCP query

Use Node 22 or later from the repository root. Only installation needs network access.

```sh
npm install --no-save --ignore-scripts @knolo/cli@6.2.12 @knolo/mcp@0.2.5 @modelcontextprotocol/sdk@1.26.0
node scripts/smoke-mcp.mjs
```

The demo mounts the two pins from `verification/pins.json` over stdio as
`box:reader`, searches for `AUDIT_UNAVAILABLE`, and reads the hit at the
pinned state root. It stops MCP, exports the new receipt with `--redact`,
deletes the temporary audit directory, then verifies and cites the bundle.
It checks the citation digest against the exported bytes. Expect
`decision: allow`, `integrity: record-and-replay`, and `redactedCaller: true`.
Caller redaction leaves the query visible. Use public search terms only.

Each run produces a new receipt ID and digest. The committed examples below
use fixed audit records generated by the build script for repeatable comparison.
The smoke leaves those examples untouched.

## Quick Local Verification (CLI Only)

With `@knolo/cli` installed (or `npx -y @knolo/cli@6.2.12`):

```bash
# 1. Verify the pinned V5 Knowledge Image offline
knolo verify verification/skills.v5

# 2. Verify both the ordinary and --redact portable receipt bundles
knolo receipt verify verification/receipts/query-receipt-ordinary.json --pack verification/skills.v5
knolo receipt verify verification/receipts/query-receipt-redacted.json --pack verification/skills.v5

# 3. Reproduce the knolo-verified-answer-v1 citation object
knolo receipt cite verification/receipts/query-receipt-redacted.json --pack verification/skills.v5
```

Expected `knolo receipt verify` output on the redacted bundle:

```json
{
  "ok": true,
  "version": "knolo-receipt-bundle-v1",
  "type": "openclaw-knolo-query-v1",
  "receiptId": "qr_20261217a1b2c3d4e5f60718",
  "byteSha256": "ec887b23d645b37e874b4ddf53d0bc6ba59023c4015a6768647a67844406e0da",
  "stateRoot": "sha256-451ab58935d71ae26ef2b15fa05d912967a957b67b57bcf5d4d580fcb845a43e",
  "principal": "box:reader",
  "redactedCaller": true,
  "integrity": "record-and-replay",
  "decision": "allow"
}
```

Expected `knolo receipt cite` output:

```json
{
  "version": "knolo-verified-answer-v1",
  "bundleSha256": "sha256-028827a78cc80949c4c2c227840ab92207d333bed2d686858249b4d14e649dd9",
  "pack": {
    "byteSha256": "ec887b23d645b37e874b4ddf53d0bc6ba59023c4015a6768647a67844406e0da",
    "stateRoot": "sha256-451ab58935d71ae26ef2b15fa05d912967a957b67b57bcf5d4d580fcb845a43e"
  }
}
```

## Full 3-Runtime Consensus & Tamper Suite

Point `KNOLO_REPO` at a built checkout of [`HiveForensics-AI/knolo-core`](https://github.com/HiveForensics-AI/knolo-core):

```bash
# Re-verify all 4 layers + 3 tamper tests (1-byte V5 flip, query plan tamper, KAR root tamper)
KNOLO_REPO=/path/to/knolo-core node scripts/verify-pack.mjs

# Prove bit-for-bit agreement across TypeScript, Rust, and Python
KNOLO_REPO=/path/to/knolo-core bash scripts/verify-all-runtimes.sh

# Rebuild all artifacts + explorer.html from scratch
KNOLO_REPO=/path/to/knolo-core node scripts/build-pack.mjs
node scripts/build-explorer.mjs
```

## Companion Composed Pack

- **Derived Incident Response Pack + Security Reviewer Persona:** [`Matheus3246/knolo-agent-ir-composed-pack`](https://github.com/Matheus3246/knolo-agent-ir-composed-pack) — cites this repository's exact `verification/skills.v5` (`stateRoot` `sha256-451ab58935d71ae26ef2b15fa05d912967a957b67b57bcf5d4d580fcb845a43e`) via `knolo compose` + `knolo attest` (`compositionRoot` `sha256-08d0d1e81efd40706269bbd8d1144420542e3e7c66b4cc9e0cdefe828d745e7b`) and includes a signed `knolo persona` Security Reviewer voice pack.

## AI-Assistance Disclosure & License

- **Entrant:** `Matheus3246` (human author/maintainer reviewing, verifying, and submitting this pack for [`HiveForensics-AI/knolo-core#294`](https://github.com/HiveForensics-AI/knolo-core/issues/294)).
- **AI Assistance:** Drafted and verified with AI coding assistance (Antigravity); all skill content is original, contains zero secrets or private data, and every artifact was independently generated and verified locally across TypeScript, Rust, and Python.
- Codex added and tested the live MCP demo and artifact verification checks for [#294](https://github.com/HiveForensics-AI/knolo-core/issues/294).
- **License:** [Apache-2.0](LICENSE)
