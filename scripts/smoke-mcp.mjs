// Apache-2.0. Exercise the published MCP server and CLI without a model or API key.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = join(root, 'node_modules/@knolo/cli/bin/knolo.mjs');
const server = join(root, 'node_modules/@knolo/mcp/bin/knolo-mcp.mjs');
const image = join(root, 'verification/skills.v5');
const policy = join(root, 'verification/policy.json');
const { sha256, stateRoot } = JSON.parse(
  readFileSync(join(root, 'verification/pins.json'), 'utf8')
).scopes.skills;
const query = 'AUDIT_UNAVAILABLE';
const hash = (path) =>
  createHash('sha256').update(readFileSync(path)).digest('hex');
assert.equal(hash(image), sha256, 'image does not match pins.json');

const temp = mkdtempSync(join(tmpdir(), 'knolo-stdio-'));
const config = join(temp, 'config.json');
const auditDir = join(temp, 'audit');
const bundle = join(temp, 'receipt.json');
const client = new Client({ name: 'knolo-security-demo', version: '1.0.0' });

async function call(name, args) {
  const result = await client.callTool({ name, arguments: args });
  assert.ok(!result.isError, JSON.stringify(result.content));
  return result.structuredContent ?? JSON.parse(result.content[0].text);
}

function receipt(...args) {
  return execFileSync(process.execPath, [cli, 'receipt', ...args], {
    encoding: 'utf8',
  });
}

try {
  mkdirSync(auditDir);
  writeFileSync(
    config,
    JSON.stringify({
      agentId: 'demo',
      auditDir,
      mounts: [
        {
          id: 'skills',
          path: image,
          sha256,
          stateRoot,
          policyPath: policy,
          agents: ['demo'],
          principal: 'box:reader',
        },
      ],
    })
  );
  let receiptId;
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [server, '--config', config],
      })
    );
    const search = await call('knolo_search', { query, limit: 1 });
    assert.equal(search.hits.length, 1);
    const hit = search.hits[0];
    assert.equal(hit.imageId, 'skills');
    assert.equal(hit.stateRoot, stateRoot);
    const read = await call('knolo_get', {
      imageId: hit.imageId,
      stateRoot,
      objectId: hit.objectId,
    });
    assert.ok(
      read.content.includes(query),
      'matched playbook must contain the requested diagnostic'
    );
    receiptId = search.receipts[0].receiptId;
    assert.match(receiptId, /^qr_[a-f0-9]+$/);
  } finally {
    await client.close();
  }

  receipt(
    'export',
    receiptId,
    '--audit-dir',
    auditDir,
    '--policy',
    policy,
    '--redact',
    '--out',
    bundle
  );
  rmSync(auditDir, { recursive: true });
  const replay = JSON.parse(receipt('verify', bundle, '--pack', image));
  assert.equal(replay.ok, true);
  assert.equal(replay.receiptId, receiptId);
  assert.equal(replay.redactedCaller, true);
  assert.equal(replay.integrity, 'record-and-replay');
  assert.equal(replay.decision, 'allow');
  const citation = JSON.parse(receipt('cite', bundle, '--pack', image));
  assert.deepEqual(citation.pack, { byteSha256: sha256, stateRoot });
  assert.equal(citation.bundleSha256, 'sha256-' + hash(bundle));
  console.log(JSON.stringify({ query, replay, citation }, null, 2));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
