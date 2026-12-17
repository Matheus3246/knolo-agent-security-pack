# Secret Scanning and Receipt Redaction

## Hazard

Operational audit logs and exported receipt bundles often travel into pull requests, bug reports, or public review threads. Unredacted query receipts include caller metadata (`agentId`, `runId`) and can accidentally expose internal identifiers or sensitive query strings if engineers export raw audit records without reviewing what stays committed in the proof.

## Checklist

1. **Export shared receipts with `--redact`**: Use `knolo receipt export <receipt-id> --redact` before publishing a receipt bundle externally. `--redact` omits the `caller` object and `recordDigest` while retaining `record-and-replay` integrity against the pinned V5 image.
2. **Remember that query text stays in redacted bundles**: Because the search expression and query plan are part of the deterministic replay proof, `--redact` keeps the query string intact. Never share a receipt—even redacted—if the query text itself contains confidential data, customer identifiers, or secrets.
3. **Scan pack sources before building V5 images**: Reject API keys, OAuth tokens, private PEM keys, bearer headers, and internal absolute paths before packing `skills/` into `skills.v5`.
4. **Normalize build reports for reproducibility**: Strip machine-specific absolute paths from exported manifests (`export-report.json`, `pins.json`) so independent reviewers can verify bundles without leaking developer usernames or directory layouts.
5. **Bind answers to bundles with `knolo receipt cite`**: Publish the `knolo-verified-answer-v1` object (`bundleSha256`, `byteSha256`, `stateRoot`) so verifiers can confirm bundle integrity offline before inspecting excerpts.
