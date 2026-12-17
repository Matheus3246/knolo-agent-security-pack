// Independently verify every committed layer of knolo-agent-security-pack:
//   1. V5 Knowledge Image byteSha256 + stateRoot pin + `knolo verify`
//   2. CEG/KAR SATISFIED and UNSATISFIED_EVIDENCE_REQUIREMENTS certificates
//   3. KITE WARRANTED_IN_SCOPE and counterfactual flip certificates
//   4. Ordinary and --redact portable receipts (`knolo receipt verify` + `cite`)
//   5. Three explicit tamper-rejection checks (1-byte V5 flip, query plan tamper, KAR root tamper)
//
// Usage: KNOLO_REPO=/path/to/knolo-core node scripts/verify-pack.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const packRoot = path.resolve(here, '..');
const knoloRepo = path.resolve(
  process.env.KNOLO_REPO || path.join(packRoot, '../knolo-core')
);
const cliBin = path.join(knoloRepo, 'packages/cli/bin/knolo.mjs');

const core = await import(
  pathToFileURL(path.join(knoloRepo, 'packages/core/dist/index.js')).href
);
const kar = await import(
  pathToFileURL(
    path.join(knoloRepo, 'packages/core/dist/experimental/kar/index.js')
  ).href
);
const kite = await import(
  pathToFileURL(path.join(knoloRepo, 'packages/core/dist/kite/index.js')).href
);

const verifyDir = path.join(packRoot, 'verification');
const kiteDir = path.join(verifyDir, 'kite');
const receiptsDir = path.join(verifyDir, 'receipts');
const imagePath = path.join(verifyDir, 'skills.v5');

function runCli(args) {
  return spawnSync(process.execPath, [cliBin, ...args], {
    cwd: packRoot,
    encoding: 'utf8',
  });
}

// 1. V5 Knowledge Image & Pin Check
const imageBytes = readFileSync(imagePath);
const byteSha256 = createHash('sha256').update(imageBytes).digest('hex');
const pins = JSON.parse(readFileSync(path.join(verifyDir, 'pins.json'), 'utf8'));
assert.equal(byteSha256, pins.scopes.skills.sha256, 'byteSha256 matches pins.json');
core.verifyKnowledgeImageV5(imageBytes);
const mounted = core.mountKnowledgeImageV5(imageBytes);
assert.equal(mounted.stateRoot, pins.scopes.skills.stateRoot, 'stateRoot matches pins.json');
const cliVerify = runCli(['verify', imagePath]);
assert.equal(cliVerify.status, 0, cliVerify.stderr);

// 2. KAR Verification (SATISFIED & UNSATISFIED_EVIDENCE_REQUIREMENTS)
const sidecar = JSON.parse(
  readFileSync(path.join(verifyDir, 'security.kar.json'), 'utf8')
);
const satPlanDoc = JSON.parse(
  readFileSync(path.join(verifyDir, 'kar-satisfied.plan.json'), 'utf8')
);
const satEval = JSON.parse(
  readFileSync(path.join(verifyDir, 'kar-satisfied.evaluation.json'), 'utf8')
);
const unsatPlanDoc = JSON.parse(
  readFileSync(path.join(verifyDir, 'kar-unsatisfied.plan.json'), 'utf8')
);
const unsatEval = JSON.parse(
  readFileSync(path.join(verifyDir, 'kar-unsatisfied.evaluation.json'), 'utf8')
);

const satCheck = kar.verifyKar({
  image: imageBytes,
  graph: sidecar,
  proposition: satPlanDoc.proposition,
  plan: satPlanDoc.plan,
  result: satEval,
});
assert.equal(satCheck.ok, true, `KAR SATISFIED verify failed: ${satCheck.reason}`);
assert.equal(satEval.status, 'SATISFIED');

const unsatCheck = kar.verifyKar({
  image: imageBytes,
  graph: sidecar,
  proposition: unsatPlanDoc.proposition,
  plan: unsatPlanDoc.plan,
  result: unsatEval,
});
assert.equal(
  unsatCheck.ok,
  true,
  `KAR UNSATISFIED verify failed: ${unsatCheck.reason}`
);
assert.equal(unsatEval.status, 'UNSATISFIED_EVIDENCE_REQUIREMENTS');

// 3. KITE Verification (WARRANTED_IN_SCOPE & SUPPORTED_OPEN_WORLD counterfactual flip)
const kiteContract = JSON.parse(
  readFileSync(path.join(kiteDir, 'contract.json'), 'utf8')
);
const kiteRules = JSON.parse(readFileSync(path.join(kiteDir, 'rules.json'), 'utf8'));
const kiteCompleteness = JSON.parse(
  readFileSync(path.join(kiteDir, 'completeness.json'), 'utf8')
);
const kiteChangesInv = JSON.parse(
  readFileSync(path.join(kiteDir, 'changes-invariant.json'), 'utf8')
);
const kiteChangesFlip = JSON.parse(
  readFileSync(path.join(kiteDir, 'changes-flip.json'), 'utf8')
);
const certWarranted = JSON.parse(
  readFileSync(path.join(kiteDir, 'certificate-warranted.json'), 'utf8')
);
const certFlip = JSON.parse(
  readFileSync(path.join(kiteDir, 'certificate-counterfactual-flip.json'), 'utf8')
);

const semanticRoot = satEval.certificate.roots.semanticRoot;
const kiteWarrantedCheck = await kite.verifyKiteCertificate({
  image: imageBytes,
  graph: { semanticRoot },
  contract: kiteContract,
  rules: kiteRules,
  completeness: kiteCompleteness,
  changes: kiteChangesInv,
  asOf: '2026-12-17',
  certificate: certWarranted,
});
assert.equal(kiteWarrantedCheck.ok, true, kiteWarrantedCheck.message);
assert.equal(certWarranted.verdict, 'WARRANTED_IN_SCOPE');

const kiteFlipCheck = await kite.verifyKiteCertificate({
  image: imageBytes,
  graph: { semanticRoot },
  contract: kiteContract,
  rules: kiteRules,
  completeness: kiteCompleteness,
  changes: kiteChangesFlip,
  asOf: '2026-12-17',
  certificate: certFlip,
});
assert.equal(kiteFlipCheck.ok, true, kiteFlipCheck.message);
assert.equal(certFlip.verdict, 'SUPPORTED_OPEN_WORLD');
assert.deepEqual(certFlip.witness, ['retract-pin-guard']);

// 4. Receipt Verification (ordinary + --redact) & Cite Check
const ordinaryPath = path.join(receiptsDir, 'query-receipt-ordinary.json');
const redactedPath = path.join(receiptsDir, 'query-receipt-redacted.json');
const committedCite = JSON.parse(
  readFileSync(path.join(receiptsDir, 'verified-answer.json'), 'utf8')
);

const verifyOrd = runCli(['receipt', 'verify', ordinaryPath, '--pack', imagePath]);
assert.equal(verifyOrd.status, 0, verifyOrd.stderr);
const ordReport = JSON.parse(verifyOrd.stdout);
assert.equal(ordReport.ok, true);
assert.equal(ordReport.integrity, 'record-and-replay');
assert.equal(ordReport.redactedCaller, false);

const verifyRed = runCli(['receipt', 'verify', redactedPath, '--pack', imagePath]);
assert.equal(verifyRed.status, 0, verifyRed.stderr);
const redReport = JSON.parse(verifyRed.stdout);
assert.equal(redReport.ok, true);
assert.equal(redReport.integrity, 'record-and-replay');
assert.equal(redReport.redactedCaller, true);
for (const [variant, report] of [['ordinary', ordReport], ['redacted', redReport]]) {
  const filename = `verify-${variant}.json`;
  const saved = JSON.parse(readFileSync(path.join(receiptsDir, filename), 'utf8'));
  assert.deepEqual(saved, report, `${filename} differs from receipt replay`);
}

const citeRun = runCli(['receipt', 'cite', redactedPath, '--pack', imagePath]);
assert.equal(citeRun.status, 0, citeRun.stderr);
const liveCite = JSON.parse(citeRun.stdout);
assert.equal(liveCite.version, 'knolo-verified-answer-v1');
assert.deepEqual(liveCite, committedCite, 'committed citation must match receipt cite');
assert.equal(liveCite.pack.stateRoot, mounted.stateRoot);
assert.equal(liveCite.pack.byteSha256, byteSha256);

// 5. Three Explicit Tamper Tests
const tmp = mkdtempSync(path.join(os.tmpdir(), 'knolo-agent-sec-tamper-'));
try {
  // Tamper 1: 1-byte flip in skills.v5
  const flippedBytes = Buffer.from(imageBytes);
  flippedBytes[flippedBytes.length - 1] ^= 0x01;
  assert.throws(() => core.verifyKnowledgeImageV5(flippedBytes));
  const flippedImagePath = path.join(tmp, 'flipped.v5');
  writeFileSync(flippedImagePath, flippedBytes);
  const flippedVerify = runCli([
    'receipt',
    'verify',
    redactedPath,
    '--pack',
    flippedImagePath,
  ]);
  assert.notEqual(flippedVerify.status, 0, '1-byte flipped image must fail receipt verify');

  // Tamper 2: Altered query plan term in receipt bundle
  const tamperedBundle = JSON.parse(readFileSync(redactedPath, 'utf8'));
  tamperedBundle.receipt.queryResult.plan.terms = ['nonexistentterm'];
  const tamperedBundlePath = path.join(tmp, 'tampered.receipt.json');
  writeFileSync(tamperedBundlePath, `${JSON.stringify(tamperedBundle, null, 2)}\n`);
  const tamperedBundleVerify = runCli([
    'receipt',
    'verify',
    tamperedBundlePath,
    '--pack',
    imagePath,
  ]);
  assert.notEqual(
    tamperedBundleVerify.status,
    0,
    'tampered receipt query plan must fail verify'
  );
  assert.match(
    tamperedBundleVerify.stderr,
    /query result mismatch/i,
    'the verifier must reject the altered plan, not fail for an unrelated reason'
  );

  // Tamper 3: Mutated karRoot in KAR evaluation
  const tamperedKar = structuredClone(satEval);
  const origRoot = tamperedKar.certificate.roots.karRoot;
  tamperedKar.certificate.roots.karRoot =
    origRoot.slice(0, -1) + (origRoot.endsWith('0') ? '1' : '0');
  const tamperedKarCheck = kar.verifyKar({
    image: imageBytes,
    graph: sidecar,
    proposition: satPlanDoc.proposition,
    plan: satPlanDoc.plan,
    result: tamperedKar,
  });
  assert.equal(tamperedKarCheck.ok, false, 'tampered karRoot must fail KAR verify');

  console.log(
    JSON.stringify(
      {
        runtime: 'typescript',
        ok: true,
        byteSha256,
        stateRoot: mounted.stateRoot,
        semanticRoot,
        karSatisfiedRoot: satEval.certificate.roots.karRoot,
        karUnsatisfiedRoot: unsatEval.certificate.roots.karRoot,
        kiteWarrantedRoot: certWarranted.invarianceRoot,
        kiteCounterfactualRoot: certFlip.invarianceRoot,
        bundleSha256: liveCite.bundleSha256,
        ordinaryVerified: ordReport.ok,
        redactedVerified: redReport.ok,
        tamperChecks: {
          oneByteImageFlipRejected: flippedVerify.status !== 0,
          receiptPlanTamperRejected: tamperedBundleVerify.status !== 0,
          karRootTamperRejected: !tamperedKarCheck.ok,
        },
      },
      null,
      2
    )
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
