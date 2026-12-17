// Build the complete Knolo Agent Security Hardening Pack:
//   1. V5 Knowledge Image (verification/skills.v5, pins.json, policy.json, export-report.json)
//   2. Bound CEG/KAR Evidence Graph (security.ceg.yaml, security.kar.json, SATISFIED & UNSATISFIED plans)
//   3. KITE Epistemic Contract (WARRANTED_IN_SCOPE & counterfactual flip worlds + certificates)
//   4. Portable Receipt Bundles (ordinary + --redact) & knolo-verified-answer-v1 citation
//
// Usage: KNOLO_REPO=/path/to/knolo-core node scripts/build-pack.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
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
const boxBin = path.join(knoloRepo, 'packages/box/bin/knolo-box.mjs');
const cliBin = path.join(knoloRepo, 'packages/cli/bin/knolo.mjs');

const core = await import(
  pathToFileURL(path.join(knoloRepo, 'packages/core/dist/index.js')).href
);
const kar = await import(
  pathToFileURL(
    path.join(knoloRepo, 'packages/core/dist/experimental/kar/index.js')
  ).href
);
const karAuthoring = await import(
  pathToFileURL(
    path.join(
      knoloRepo,
      'packages/core/dist/experimental/kar/authoring/index.js'
    )
  ).href
);
const kite = await import(
  pathToFileURL(path.join(knoloRepo, 'packages/core/dist/kite/index.js')).href
);

const verifyDir = path.join(packRoot, 'verification');
const kiteDir = path.join(verifyDir, 'kite');
const receiptsDir = path.join(verifyDir, 'receipts');
const skillsDir = path.join(packRoot, 'skills');

function runBin(bin, args, envExtra = {}) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: packRoot,
    encoding: 'utf8',
    env: { ...process.env, ...envExtra },
  });
  if (result.status !== 0) {
    process.stdout.write(result.stdout || '');
    process.stderr.write(result.stderr || '');
    throw new Error(`${path.basename(bin)} ${args[0]} exited ${result.status}`);
  }
  return result.stdout;
}

const publisher = mkdtempSync(path.join(os.tmpdir(), 'knolo-agent-sec-pub-'));
try {
  const configPath = path.join(publisher, 'box.config.json');
  const managed = path.join(publisher, 'managed-skills');
  mkdirSync(managed, { recursive: true });
  mkdirSync(kiteDir, { recursive: true });
  mkdirSync(receiptsDir, { recursive: true });

  const boxEnv = { HOME: publisher, USERPROFILE: publisher };
  runBin(
    boxBin,
    [
      'init',
      '--config',
      configPath,
      '--skills',
      skillsDir,
      '--managed-skills',
      managed,
      '--agent',
      'publisher',
      '--force',
    ],
    boxEnv
  );
  runBin(boxBin, ['build', '--config', configPath], boxEnv);
  runBin(cliBin, ['verify', path.join(publisher, '.knolo/box/skills.v5')], boxEnv);
  runBin(
    boxBin,
    [
      'export',
      '--config',
      configPath,
      '--out',
      verifyDir,
      '--license',
      'Apache-2.0',
    ],
    boxEnv
  );

  copyFileSync(
    path.join(publisher, '.knolo/box/pins.json'),
    path.join(verifyDir, 'pins.json')
  );
  copyFileSync(
    path.join(publisher, '.knolo/box/policy.json'),
    path.join(verifyDir, 'policy.json')
  );

  // Normalize export-report.json so paths are deterministic and leak no host paths.
  const reportPath = path.join(verifyDir, 'export-report.json');
  const report = JSON.parse(readFileSync(reportPath, 'utf8'));
  for (const img of report.images ?? []) {
    if (img.path) img.path = `verification/${img.scope}.v5`;
  }
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  const imagePath = path.join(verifyDir, 'skills.v5');
  const policyPath = path.join(verifyDir, 'policy.json');
  const pinsPath = path.join(verifyDir, 'pins.json');
  const imageBytes = readFileSync(imagePath);
  const byteSha256 = createHash('sha256').update(imageBytes).digest('hex');
  const pins = JSON.parse(readFileSync(pinsPath, 'utf8'));
  const policy = JSON.parse(readFileSync(policyPath, 'utf8'));
  assert.equal(byteSha256, pins.scopes.skills.sha256);

  core.verifyKnowledgeImageV5(imageBytes);
  const mounted = core.mountKnowledgeImageV5(imageBytes);
  assert.equal(mounted.stateRoot, pins.scopes.skills.stateRoot);

  // Discover exact checklist chunk objectIds recorded by knolo-box so CEG binds cleanly.
  const findChecklistObjectId = (slug) => {
    const matches = mounted.objects.filter(
      (obj) =>
        obj.kind === 'chunk' &&
        typeof obj.meta?.path === 'string' &&
        obj.meta.path.includes(slug)
    );
    const checklist =
      matches.find((obj) =>
        Buffer.from(obj.bytes).toString('utf8').includes('## Checklist')
      ) || matches[matches.length - 1];
    if (!checklist) {
      throw new Error(`Could not locate chunk matching "${slug}" in skills.v5`);
    }
    return checklist.id;
  };

  const protoObj = findChecklistObjectId('mcp-schema-and-prototype-guards');
  const pinObj = findChecklistObjectId('cryptographic-pinning-and-toctou');
  const redactObj = findChecklistObjectId(
    'secret-scanning-and-receipt-redaction'
  );
  const unicodeObj = findChecklistObjectId(
    'cross-runtime-unicode-determinism'
  );

  // Layer 2: Committed Evidence Graph (CEG) & KAR sidecar bound to skills.v5.
  const cegSource = `format: ceg-source-1
concepts:
  agent-host:
    label: MCP Agent Host
  prototype-guard:
    label: Schema and Prototype Guard
  pin-guard:
    label: Cryptographic Image Pinning
  redaction-guard:
    label: Receipt Redaction Hygiene
  determinism-guard:
    label: Cross-Runtime Determinism
evidence:
  proto-skill:
    objectId: ${protoObj}
  pin-skill:
    objectId: ${pinObj}
  redact-skill:
    objectId: ${redactObj}
  unicode-skill:
    objectId: ${unicodeObj}
relations:
  - from: agent-host
    type: enforces
    to: prototype-guard
  - from: agent-host
    type: enforces
    to: pin-guard
  - from: agent-host
    type: enforces
    to: redaction-guard
  - from: agent-host
    type: enforces
    to: determinism-guard
bindings:
  - concept: prototype-guard
    evidence: proto-skill
    requirements:
      - reject-own-proto-keys
  - concept: pin-guard
    evidence: pin-skill
    requirements:
      - pin-v5-stateroot
  - concept: redaction-guard
    evidence: redact-skill
    requirements:
      - redact-shared-receipts
  - concept: determinism-guard
    evidence: unicode-skill
    requirements:
      - utf16-cross-runtime-parity
requirements:
  - reject-own-proto-keys
  - pin-v5-stateroot
  - redact-shared-receipts
  - utf16-cross-runtime-parity
`;
  writeFileSync(path.join(verifyDir, 'security.ceg.yaml'), cegSource);

  const parsedCeg = karAuthoring.parseCegSource(cegSource);
  assert.equal(
    parsedCeg.ok,
    true,
    `CEG parse failed: ${JSON.stringify(parsedCeg.diagnostics)}`
  );
  const compiledCeg = karAuthoring.compileCegSource({
    source: parsedCeg.source,
    image: imageBytes,
  });
  assert.equal(
    compiledCeg.ok,
    true,
    `CEG compile failed: ${JSON.stringify(compiledCeg.diagnostics)}`
  );
  const sidecar = compiledCeg.sidecar;
  writeFileSync(
    path.join(verifyDir, 'security.kar.json'),
    `${JSON.stringify(sidecar, null, 2)}\n`
  );

  const anchorNodeId = karAuthoring.cegNodeId('agent-host');
  const baseBounds = {
    maxAnchorNodes: 8,
    maxClosureNodes: 32,
    maxClosureEdges: 32,
    maxFrontierEvidence: 8,
    maxRequirementsPerFrontier: 8,
    maxEvidenceBindings: 16,
    maxCoverVisits: 1000,
  };

  const satisfiedPlan = {
    version: 1,
    anchor: {
      mode: 'supplied',
      witness: [{ nodeId: anchorNodeId, queryTerm: 'mcp-agent-hardening' }],
    },
    frontierMap: { enforces: 'F_S' },
    depth: 2,
    cardinalityBound: 8,
    coverageMode: 'requirements',
    requirements: {
      F_S: [
        'reject-own-proto-keys',
        'pin-v5-stateroot',
        'redact-shared-receipts',
        'utf16-cross-runtime-parity',
      ],
      F_O: [],
      F_Q: [],
      F_T: [],
      F_A: [],
    },
    floors: { F_S: '1', F_O: '0', F_Q: '0', F_T: '0', F_A: '0' },
    profile: 'minimum-cover',
    asOf: '2026-12-17',
    minAuthority: null,
    bounds: baseBounds,
    lexical: null,
  };

  const unsatisfiedPlan = {
    ...structuredClone(satisfiedPlan),
    requirements: {
      F_S: [
        'reject-own-proto-keys',
        'pin-v5-stateroot',
        'hardware-tpm-attestation',
      ],
      F_O: [],
      F_Q: [],
      F_T: [],
      F_A: [],
    },
    floors: { F_S: '1', F_O: '0', F_Q: '0', F_T: '0', F_A: '0' },
  };

  const karSession = kar.createKarSession({ image: imageBytes, graph: sidecar });
  const satisfiedProp =
    'Does the MCP agent hardening pack satisfy prototype-guard, pinning, redaction, and cross-runtime determinism evidence requirements?';
  const unsatisfiedProp =
    'Does the MCP agent hardening pack satisfy hardware TPM attestation evidence requirements?';

  const satEval = kar.evaluateKar(karSession, {
    proposition: satisfiedProp,
    plan: satisfiedPlan,
  });
  assert.equal(satEval.status, 'SATISFIED');
  const satVerify = kar.verifyKar({
    image: imageBytes,
    graph: sidecar,
    proposition: satisfiedProp,
    plan: satisfiedPlan,
    result: satEval,
  });
  assert.equal(satVerify.ok, true, `KAR sat verify failed: ${satVerify.reason}`);

  const unsatEval = kar.evaluateKar(karSession, {
    proposition: unsatisfiedProp,
    plan: unsatisfiedPlan,
  });
  assert.equal(unsatEval.status, 'UNSATISFIED_EVIDENCE_REQUIREMENTS');
  const unsatVerify = kar.verifyKar({
    image: imageBytes,
    graph: sidecar,
    proposition: unsatisfiedProp,
    plan: unsatisfiedPlan,
    result: unsatEval,
  });
  assert.equal(
    unsatVerify.ok,
    true,
    `KAR unsat verify failed: ${unsatVerify.reason}`
  );

  writeFileSync(
    path.join(verifyDir, 'kar-satisfied.plan.json'),
    `${JSON.stringify({ proposition: satisfiedProp, plan: satisfiedPlan }, null, 2)}\n`
  );
  writeFileSync(
    path.join(verifyDir, 'kar-satisfied.evaluation.json'),
    `${JSON.stringify(satEval, null, 2)}\n`
  );
  writeFileSync(
    path.join(verifyDir, 'kar-unsatisfied.plan.json'),
    `${JSON.stringify({ proposition: unsatisfiedProp, plan: unsatisfiedPlan }, null, 2)}\n`
  );
  writeFileSync(
    path.join(verifyDir, 'kar-unsatisfied.evaluation.json'),
    `${JSON.stringify(unsatEval, null, 2)}\n`
  );

  // Layer 3: KITE Epistemic Contract bound to skills.v5 stateRoot + KAR semanticRoot.
  const kiteContract = {
    format: 'knolo-kite-contract-1',
    question:
      'Are MCP prototype-pollution guards and V5 cryptographic pinning requirements met without declared override conflicts?',
    obligations: [
      { id: 'proto-guard', kind: 'authority', term: 'prototype guards' },
      { id: 'pin-guard', kind: 'authority', term: 'stateRoot' },
      {
        id: 'override-waiver',
        kind: 'qualification',
        term: 'override waiver granted',
      },
    ],
  };
  const kiteRules = {
    format: 'knolo-kite-rules-1',
    proposition: 'mcp-runtime-hardening-baseline',
    support: ['proto-guard'],
    oppose: ['override-waiver'],
    require: ['proto-guard', 'pin-guard'],
    conflicts: [{ left: 'proto-guard', right: 'override-waiver' }],
    completeness: [
      {
        id: 'waiver-register',
        collection: 'security-waivers',
        obligationId: 'override-waiver',
      },
    ],
  };
  const kiteCompleteness = {
    format: 'knolo-kite-completeness-1',
    declarations: [
      {
        id: 'waiver-register',
        collection: 'security-waivers',
        signed: true,
      },
    ],
  };
  const kiteChangesInvariant = {
    format: 'knolo-kite-changes-1',
    changes: [],
  };
  const kiteChangesFlip = {
    format: 'knolo-kite-changes-1',
    changes: [
      {
        id: 'retract-pin-guard',
        kind: 'retract',
        obligationId: 'pin-guard',
      },
    ],
  };

  const warrantedSession = kite.createKiteSession({
    image: imageBytes,
    graph: { semanticRoot: karSession.roots.semanticRoot },
    contract: kiteContract,
    rules: kiteRules,
    completeness: kiteCompleteness,
    changes: kiteChangesInvariant,
  });
  const warrantedResult = await kite.evaluateKiteSession(warrantedSession, {
    asOf: '2026-12-17',
  });
  assert.equal(warrantedResult.verdict, 'WARRANTED_IN_SCOPE');
  assert.equal(
    warrantedResult.certificate.semanticRoot,
    karSession.roots.semanticRoot
  );
  const warrantedCheck = await kite.verifyKiteCertificate({
    image: imageBytes,
    graph: { semanticRoot: karSession.roots.semanticRoot },
    contract: kiteContract,
    rules: kiteRules,
    completeness: kiteCompleteness,
    changes: kiteChangesInvariant,
    asOf: '2026-12-17',
    certificate: warrantedResult.certificate,
  });
  assert.equal(warrantedCheck.ok, true, warrantedCheck.message);

  const flipSession = kite.createKiteSession({
    image: imageBytes,
    graph: { semanticRoot: karSession.roots.semanticRoot },
    contract: kiteContract,
    rules: kiteRules,
    completeness: kiteCompleteness,
    changes: kiteChangesFlip,
  });
  const flipResult = await kite.evaluateKiteSession(flipSession, {
    asOf: '2026-12-17',
  });
  assert.equal(flipResult.verdict, 'SUPPORTED_OPEN_WORLD');
  assert.deepEqual(flipResult.certificate.witness, ['retract-pin-guard']);
  const flipCheck = await kite.verifyKiteCertificate({
    image: imageBytes,
    graph: { semanticRoot: karSession.roots.semanticRoot },
    contract: kiteContract,
    rules: kiteRules,
    completeness: kiteCompleteness,
    changes: kiteChangesFlip,
    asOf: '2026-12-17',
    certificate: flipResult.certificate,
  });
  assert.equal(flipCheck.ok, true, flipCheck.message);

  const kiteDiscover = await import(
    pathToFileURL(path.join(knoloRepo, 'packages/core/dist/kite/discover.js')).href
  );
  const mountedKite = kiteDiscover.mountKiteImage(imageBytes);
  const discoveredObligations = [];
  for (const ob of warrantedSession.contract.obligations) {
    const found = await kiteDiscover.discoverObligation(mountedKite, ob);
    discoveredObligations.push({
      id: ob.id,
      kind: ob.kind,
      met: found.hitIds.length > 0,
      hitIds: found.hitIds,
      sources: found.sources,
    });
  }

  const worldWarranted = {
    format: 'knolo-kite-world-1',
    question: warrantedSession.contract.question,
    asOf: '2026-12-17',
    stateRoot: mounted.stateRoot,
    semanticRoot: warrantedSession.semanticRoot,
    obligations: discoveredObligations,
    rules: warrantedSession.rules,
    completeness: warrantedSession.completeness,
    changes: warrantedSession.changes.changes,
    bounds: warrantedSession.bounds,
  };
  assert.equal(
    kite.deriveKiteWorld(worldWarranted).invarianceRoot,
    warrantedResult.certificate.invarianceRoot
  );

  const worldFlip = {
    ...worldWarranted,
    changes: flipSession.changes.changes,
    bounds: flipSession.bounds,
  };
  assert.equal(
    kite.deriveKiteWorld(worldFlip).invarianceRoot,
    flipResult.certificate.invarianceRoot
  );

  writeFileSync(
    path.join(kiteDir, 'contract.json'),
    `${JSON.stringify(kiteContract, null, 2)}\n`
  );
  writeFileSync(
    path.join(kiteDir, 'rules.json'),
    `${JSON.stringify(kiteRules, null, 2)}\n`
  );
  writeFileSync(
    path.join(kiteDir, 'completeness.json'),
    `${JSON.stringify(kiteCompleteness, null, 2)}\n`
  );
  writeFileSync(
    path.join(kiteDir, 'changes-invariant.json'),
    `${JSON.stringify(kiteChangesInvariant, null, 2)}\n`
  );
  writeFileSync(
    path.join(kiteDir, 'changes-flip.json'),
    `${JSON.stringify(kiteChangesFlip, null, 2)}\n`
  );
  writeFileSync(
    path.join(kiteDir, 'world-warranted.json'),
    `${JSON.stringify(worldWarranted, null, 2)}\n`
  );
  writeFileSync(
    path.join(kiteDir, 'certificate-warranted.json'),
    `${JSON.stringify(warrantedResult.certificate, null, 2)}\n`
  );
  writeFileSync(
    path.join(kiteDir, 'world-counterfactual-flip.json'),
    `${JSON.stringify(worldFlip, null, 2)}\n`
  );
  writeFileSync(
    path.join(kiteDir, 'certificate-counterfactual-flip.json'),
    `${JSON.stringify(flipResult.certificate, null, 2)}\n`
  );

  // Layer 4: Query receipt export (ordinary + --redact), verify, and cite via @knolo/cli.
  const expression = 'FROM chunk SEARCH "AUDIT_UNAVAILABLE" LIMIT 5';
  const queryResult = core.queryKnowledgeImageV5(mounted, expression);
  const authorization = core.evaluateKnowledgeQueryPolicyV5(
    mounted,
    queryResult,
    policy,
    'box:reader',
    'query'
  );
  assert.ok(authorization.allowedHits.length > 0, 'expected AUDIT_UNAVAILABLE hit');

  const hit = authorization.allowedHits[0];
  const receiptId = 'qr_20261217a1b2c3d4e5f60718';
  const receiptBody = {
    version: 'openclaw-knolo-query-v1',
    receiptId,
    createdAt: '2026-12-17T18:00:00.000Z',
    imageId: 'skills',
    byteSha256,
    stateRoot: mounted.stateRoot,
    caller: {
      agentId: 'security-auditor',
      runId: 'knolo-agent-security-pack-demo',
    },
    query: expression,
    match: 'all',
    hitCount: authorization.allowedHits.length,
    durationMs: 2,
    queryResult,
    authorization,
    returned: [{ objectId: hit.objectId, start: 0, end: 160 }],
  };
  const rawReceipt = {
    ...receiptBody,
    recordDigest: core.digestDomain(
      'openclaw-query-receipt',
      core.canonicalCbor(receiptBody)
    ),
  };

  const auditDir = path.join(publisher, 'audit');
  mkdirSync(auditDir, { recursive: true });
  writeFileSync(
    path.join(auditDir, `${receiptId}.json`),
    `${JSON.stringify(rawReceipt, null, 2)}\n`
  );

  const ordinaryOut = path.join(receiptsDir, 'query-receipt-ordinary.json');
  const redactedOut = path.join(receiptsDir, 'query-receipt-redacted.json');
  const citeOut = path.join(receiptsDir, 'verified-answer.json');
  rmSync(ordinaryOut, { force: true });
  rmSync(redactedOut, { force: true });
  rmSync(citeOut, { force: true });

  runBin(cliBin, [
    'receipt',
    'export',
    receiptId,
    '--audit-dir',
    auditDir,
    '--policy',
    policyPath,
    '--out',
    ordinaryOut,
  ]);
  runBin(cliBin, [
    'receipt',
    'export',
    receiptId,
    '--audit-dir',
    auditDir,
    '--policy',
    policyPath,
    '--redact',
    '--out',
    redactedOut,
  ]);

  const verifyOrdinaryOut = runBin(cliBin, [
    'receipt',
    'verify',
    ordinaryOut,
    '--pack',
    imagePath,
  ]);
  const verifyRedactedOut = runBin(cliBin, [
    'receipt',
    'verify',
    redactedOut,
    '--pack',
    imagePath,
  ]);
  const citeStdout = runBin(cliBin, [
    'receipt',
    'cite',
    redactedOut,
    '--pack',
    imagePath,
    '--out',
    citeOut,
  ]);
  const citeReport = JSON.parse(citeStdout);
  assert.equal(citeReport.version, 'knolo-verified-answer-v1');

  writeFileSync(
    path.join(receiptsDir, 'verify-ordinary.json'),
    `${JSON.stringify(JSON.parse(verifyOrdinaryOut), null, 2)}\n`
  );
  writeFileSync(
    path.join(receiptsDir, 'verify-redacted.json'),
    `${JSON.stringify(JSON.parse(verifyRedactedOut), null, 2)}\n`
  );

  console.log(
    JSON.stringify(
      {
        ok: true,
        byteSha256,
        stateRoot: mounted.stateRoot,
        policyRoot: mounted.policyRoot ?? pins.scopes.skills.policyRoot,
        knowledgeRoot: sidecar.knowledgeRoot,
        semanticRoot: karSession.roots.semanticRoot,
        karSatisfiedRoot: satEval.certificate.roots.karRoot,
        karUnsatisfiedRoot: unsatEval.certificate.roots.karRoot,
        kiteWarrantedRoot: warrantedResult.certificate.invarianceRoot,
        kiteCounterfactualRoot: flipResult.certificate.invarianceRoot,
        verifiedAnswerBundleSha256: citeReport.bundleSha256,
      },
      null,
      2
    )
  );
} finally {
  rmSync(publisher, { recursive: true, force: true });
}
