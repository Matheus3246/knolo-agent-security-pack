# MCP Schema Validation and Prototype-Pollution Guards

## Hazard

Agent hosts pass untrusted JSON arguments from model tool calls into MCP servers and SDK adapters. If schema validators rely on plain object lookups (`obj[key]`) or ignore own `__proto__`, `constructor`, or `prototype` keys—both at top level and inside nested objects—malformed payloads can bypass unknown-key checks, pollute inherited lookups, or read prototype properties as if they were caller-supplied fields.

## Checklist

1. **Reject own `__proto__` keys at every nesting depth**: Check `Object.prototype.hasOwnProperty.call(record, '__proto__')` before traversing or validating plain objects, including nested structures such as KAR plans, frontier records, and Cortex traces.
2. **Use `Object.hasOwn` / own-property checks exclusively**: Never treat inherited properties on `Object.prototype` (for example `queryTerm`, `kind`, or optional dossier fields) as valid tool arguments or evidence fields.
3. **Bind caller identity out of band**: Derive principal and caller metadata solely from the server's local configuration file (`knolo-mcp.json`), never from tool input parameters supplied by the model.
4. **Minimize exposed tool surface**: Expose only the four read-only V5 tools (`knolo_search`, `knolo_get`, `knolo_verify`, `knolo_status`) by default; enable KAR and Cortex verification tools only when a verified graph sidecar is explicitly pinned in config.
5. **Fail closed on audit-directory errors**: When the configured `auditDir` is unwritable, return `AUDIT_UNAVAILABLE` and refuse to return search hits rather than silently skipping receipt persistence.
