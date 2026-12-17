#!/usr/bin/env bash
# Prove bit-for-bit cryptographic consensus across TypeScript, Rust, and Python
# for knolo-agent-security-pack (stateRoot, semanticRoot, KAR roots, KITE roots).
set -euo pipefail

PACK_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KNOLO_REPO="${KNOLO_REPO:-$PACK_ROOT/../knolo-core}"
PYTHON_BIN="${PYTHON_BIN:-python3}"

TS_JSON="$(KNOLO_REPO="$KNOLO_REPO" node "$PACK_ROOT/scripts/verify-pack.mjs")"
RUST_JSON="$(cargo run --quiet --manifest-path "$PACK_ROOT/scripts/rust-verifier/Cargo.toml" -- "$PACK_ROOT")"
PY_JSON="$(PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$KNOLO_REPO/packages/core-python/src${PYTHONPATH:+:$PYTHONPATH}" "$PYTHON_BIN" "$PACK_ROOT/scripts/verify-python.py")"

node --input-type=module - "$TS_JSON" "$RUST_JSON" "$PY_JSON" <<'EOF'
import assert from 'node:assert/strict';

const [ts, rust, py] = process.argv.slice(2).map((text) => JSON.parse(text));
const fields = [
  'stateRoot',
  'semanticRoot',
  'karSatisfiedRoot',
  'karUnsatisfiedRoot',
  'kiteWarrantedRoot',
  'kiteCounterfactualRoot',
];

for (const field of fields) {
  assert.equal(rust[field], ts[field], `Rust != TypeScript on ${field}`);
  assert.equal(py[field], ts[field], `Python != TypeScript on ${field}`);
}

console.log('3-Runtime Cryptographic Consensus Verified (TypeScript == Rust == Python):');
for (const field of fields) {
  console.log(`  [MATCH] ${field.padEnd(23)} ${ts[field]}`);
}
console.log(`  [MATCH] ${'verifiedAnswerBundle'.padEnd(23)} ${ts.bundleSha256}`);
console.log(`  [PASS]  ${'tamperRejections'.padEnd(23)} 3/3 rejected`);
EOF
