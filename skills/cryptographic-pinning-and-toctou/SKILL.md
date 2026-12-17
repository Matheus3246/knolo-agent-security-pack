# Cryptographic Pinning and TOCTOU Prevention

## Hazard

Loading a knowledge image from disk by filename alone exposes agent runtimes to silent substitution or time-of-check-to-time-of-use (TOCTOU) tampering between initial verification and later retrieval. If a mutable file is swapped on disk without re-checking its content-addressed roots, an agent can serve poisoned passages under an old trust assumption.

## Checklist

1. **Pin `byteSha256`, `stateRoot`, and `policyRoot` together**: Record exact digests in `pins.json` and require the runtime to reject mismatches fail-closed with `IMAGE_INVALID` and zero returned hits.
2. **Verify immutable bytes before mounting**: Read the V5 image bytes into memory, check `byteSha256` against the pin, run `verifyKnowledgeImageV5(bytes)`, and mount from that exact verified byte buffer rather than re-opening the filesystem path.
3. **Bind KAR sidecars cryptographically to the mounted V5 image**: Require exact agreement across `stateRoot`, `objectRoot`, `commitDigest`, and `knowledgeRoot` before evaluating any Committed Evidence Graph against a V5 image.
4. **Test tamper rejection explicitly**: Include automated negative tests that flip a single byte of `skills.v5`, mutate a replayed query plan term in a receipt bundle, and alter a KAR `karRoot`, asserting that every verifier rejects all three cases.
5. **Treat pin failures as hard stops**: Reconnecting an MCP client without repairing the underlying image pin mismatch must keep failing closed; never fall back to an unverified cache.
