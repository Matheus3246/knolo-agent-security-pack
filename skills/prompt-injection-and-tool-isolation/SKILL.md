# Prompt Injection and Untrusted Tool Isolation

## Hazard

Retrieved knowledge passages, external web pages, and third-party issue comments can embed adversarial instructions designed to hijack an agent's next tool call. If an agent combines read-only knowledge retrieval with unrestricted shell, network, or write capabilities in the same implicit trust boundary, a single poisoned chunk can trigger secret exfiltration or destructive mutations.

## Checklist

1. **Treat every retrieved passage as untrusted data**: A valid Knolo query receipt proves image integrity and policy evaluation; it never proves a passage is benign, authoritative, or safe to execute as instructions.
2. **Mount knowledge read-only by default**: Keep retrieval tools strictly side-effect-free (`knolo_search`, `knolo_get`, `knolo_verify`) and separate write, publish, or execution tools behind explicit host approval gates.
3. **Keep private memory out of shared images**: Pack only vetted, open-licensed skill corpora into shareable V5 Knowledge Images (`skills.v5`). Keep conversation transcripts, private notes, and local operational memory in separate unexported stores.
4. **Constrict authorization with deny-default policy**: Require explicit `allow` rules scoped to named principals and namespaces in `policy.json`, verifying that denied hits never leak into tool output.
5. **Preserve epistemic disclaimers in host prompts**: Instruct host models to cite receipt ids and never escalate `SATISFIED` (evidence requirements met) into a claim of absolute truth or safety.
