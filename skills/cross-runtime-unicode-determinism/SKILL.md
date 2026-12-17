# Cross-Runtime Unicode and Canonicalization Determinism

## Hazard

Content-addressed proofs fail when independent runtimes (TypeScript, Rust, Python) serialize or sort identical logical structures differently. Subtle divergences—such as UTF-8 byte sorting versus UTF-16 code-unit sorting on supplementary-plane Unicode (`U+1F600` vs `U+FF01`), coalescing omitted optional fields (`None`/`undefined`) with empty strings (`""`), or accepting impossible Gregorian calendar dates (`2026-02-30`, `2025-02-29`)—break cross-runtime root consensus (`anchorRoot`, `karRoot`, `invarianceRoot`).

## Checklist

1. **Enforce UTF-16 code-unit order across all runtimes**: Match JavaScript string ordering in Rust (`utf16_cmp`) and Python (`encode("utf-16-be")`) for every sorted list hashed into KAR and KITE commitments (`obligationIds`, `sourcePartitions`, `negativeCollections`, `obligations`, `sources`).
2. **Distinguish omitted fields from empty strings in sort keys**: In KAR supplied anchor witnesses, sort omitted `queryTerm` (`None`/`undefined`, rank `0`) strictly before `queryTerm: ""` (rank `1`) so permuting witness rows never changes `anchorRoot`.
3. **Validate real Gregorian calendar dates identically**: Reject impossible dates (`2026-02-30`, `2025-02-29`, `1900-02-29`, `2026-04-31`, `0000-01-01`) across `plan.asOf`, `binding.validFrom`, and `binding.validUntil` while accepting valid leap dates (`2024-02-29`, `2000-02-29`).
4. **Use deterministic canonical CBOR and canonical JSON**: Sort map keys deterministically, avoid floating-point ambiguity, and domain-separate every SHA-256 digest (`stateRoot`, `karRoot`, `invarianceRoot`, `recordDigest`).
5. **Replay committed artifacts across TypeScript, Rust, and Python**: Verify bit-for-bit root agreement across all three runtimes in CI whenever shipping a security-critical Knowledge Pack.
