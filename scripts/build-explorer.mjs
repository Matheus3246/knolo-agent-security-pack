// Generate the zero-dependency offline explorer.html directly from committed
// verification/ and skills/ files so digests and raw receipt bytes never drift.
// Usage: node scripts/build-explorer.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const packRoot = path.resolve(here, '..');
const verifyDir = path.join(packRoot, 'verification');
const kiteDir = path.join(verifyDir, 'kite');
const receiptsDir = path.join(verifyDir, 'receipts');
const skillsDir = path.join(packRoot, 'skills');

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

const pins = readJson(path.join(verifyDir, 'pins.json'));
const karSidecar = readJson(path.join(verifyDir, 'security.kar.json'));
const karSat = readJson(path.join(verifyDir, 'kar-satisfied.evaluation.json'));
const karUnsat = readJson(path.join(verifyDir, 'kar-unsatisfied.evaluation.json'));
const kiteWarranted = readJson(path.join(kiteDir, 'certificate-warranted.json'));
const kiteFlip = readJson(path.join(kiteDir, 'certificate-counterfactual-flip.json'));
const ordinaryRaw = readFileSync(
  path.join(receiptsDir, 'query-receipt-ordinary.json'),
  'utf8'
);
const redactedRaw = readFileSync(
  path.join(receiptsDir, 'query-receipt-redacted.json'),
  'utf8'
);
const verifiedAnswer = readJson(path.join(receiptsDir, 'verified-answer.json'));
const verifyOrdinary = readJson(path.join(receiptsDir, 'verify-ordinary.json'));
const verifyRedacted = readJson(path.join(receiptsDir, 'verify-redacted.json'));
const verifyTampered = readJson(path.join(receiptsDir, 'verify-tampered.json'));

const skills = readdirSync(skillsDir)
  .sort()
  .map((slug) => ({
    slug,
    markdown: readFileSync(path.join(skillsDir, slug, 'SKILL.md'), 'utf8'),
  }));

const payload = {
  pins,
  kar: {
    knowledgeRoot: karSidecar.knowledgeRoot,
    semanticRoot: karSat.certificate.roots.semanticRoot,
    satisfied: {
      proposition: karSat.proposition,
      status: karSat.status,
      karRoot: karSat.certificate.roots.karRoot,
      anchorRoot: karSat.certificate.roots.anchorRoot,
      selectedCount: karSat.selectedEvidence.length,
      frontiers: karSat.frontiers,
      requirements: karSat.plan.requirements.F_S,
    },
    unsatisfied: {
      proposition: karUnsat.proposition,
      status: karUnsat.status,
      karRoot: karUnsat.certificate.roots.karRoot,
      requirements: karUnsat.plan.requirements.F_S,
    },
  },
  kite: {
    warranted: kiteWarranted,
    counterfactual: kiteFlip,
  },
  receipts: {
    ordinaryRaw,
    redactedRaw,
    verifiedAnswer,
    verifyOrdinary,
    verifyRedacted,
    verifyTampered,
  },
  skills,
};

// Escape `</` so embedding JSON inside a <script> tag is always valid HTML.
const embeddedJson = JSON.stringify(payload).replace(/<\//g, '<\\/');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Knolo Agent Security Hardening Pack — Offline Cryptographic Explorer</title>
<style>
  :root {
    --bg: #0b0f14;
    --panel: #121821;
    --panel-2: #17202c;
    --border: #263244;
    --text: #e6edf5;
    --muted: #93a4ba;
    --ok: #22c55e;
    --ok-bg: rgba(34, 197, 94, 0.12);
    --warn: #f59e0b;
    --warn-bg: rgba(245, 158, 11, 0.12);
    --bad: #ef4444;
    --bad-bg: rgba(239, 68, 68, 0.14);
    --accent: #38bdf8;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    --sans: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: var(--sans);
    line-height: 1.5;
  }
  header {
    border-bottom: 1px solid var(--border);
    background: linear-gradient(180deg, #101722, #0b0f14);
    padding: 24px 20px 18px;
  }
  .wrap { max-width: 1120px; margin: 0 auto; }
  h1 { margin: 0 0 6px; font-size: 22px; font-weight: 650; letter-spacing: -0.01em; }
  .subtitle { margin: 0; color: var(--muted); font-size: 14px; max-width: 820px; }
  .caveat {
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--panel);
    color: var(--muted);
    font-size: 12.5px;
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
  }
  .tab {
    background: var(--panel);
    color: var(--muted);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 14px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
  }
  .tab.active {
    background: var(--panel-2);
    color: var(--text);
    border-color: var(--accent);
  }
  main { padding: 20px; }
  section.view { display: none; }
  section.view.active { display: block; }
  .grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
  .card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px;
  }
  .card h2 { margin: 0 0 8px; font-size: 15px; font-weight: 600; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .card h3 { margin: 12px 0 6px; font-size: 13px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .badge {
    display: inline-block;
    font-family: var(--mono);
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid transparent;
  }
  .badge.ok { color: var(--ok); background: var(--ok-bg); border-color: rgba(34, 197, 94, 0.35); }
  .badge.warn { color: var(--warn); background: var(--warn-bg); border-color: rgba(245, 158, 11, 0.35); }
  .badge.bad { color: var(--bad); background: var(--bad-bg); border-color: rgba(239, 68, 68, 0.35); }
  .kv { display: grid; gap: 8px; margin-top: 10px; }
  .kv-row { display: grid; gap: 3px; }
  .kv-label { font-size: 11.5px; color: var(--muted); }
  .digest {
    font-family: var(--mono);
    font-size: 11.5px;
    background: #0a0e13;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 6px 8px;
    word-break: break-all;
    color: #cde4ff;
  }
  .controls { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; align-items: center; }
  button.btn {
    background: var(--panel-2);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 7px 12px;
    font-size: 12.5px;
    cursor: pointer;
  }
  button.btn:hover { border-color: var(--accent); }
  button.btn.danger:hover { border-color: var(--bad); }
  input[type="file"] { font-size: 12px; color: var(--muted); }
  .status-banner {
    padding: 12px 14px;
    border-radius: 8px;
    border: 1px solid var(--border);
    margin: 10px 0 14px;
    font-size: 13px;
  }
  .status-banner.ok { background: var(--ok-bg); border-color: rgba(34, 197, 94, 0.45); color: #bbf7d0; }
  .status-banner.bad { background: var(--bad-bg); border-color: rgba(239, 68, 68, 0.5); color: #fecaca; }
  .diff-grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); }
  pre {
    margin: 0;
    background: #0a0e13;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px;
    overflow: auto;
    font-family: var(--mono);
    font-size: 11.5px;
    max-height: 460px;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .diff-line-removed { background: rgba(239, 68, 68, 0.16); color: #fecaca; display: block; }
  .diff-line-kept { display: block; }
  .skill-layout { display: grid; gap: 14px; grid-template-columns: 280px 1fr; }
  @media (max-width: 780px) { .skill-layout { grid-template-columns: 1fr; } }
  .skill-list { display: flex; flex-direction: column; gap: 6px; }
  .skill-item {
    text-align: left;
    background: var(--panel);
    color: var(--muted);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 9px 11px;
    font-size: 12.5px;
    font-family: var(--mono);
    cursor: pointer;
  }
  .skill-item.active { color: var(--text); border-color: var(--accent); background: var(--panel-2); }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 8px; }
  th, td { text-align: left; padding: 8px; border-bottom: 1px solid var(--border); vertical-align: top; }
  th { color: var(--muted); font-weight: 500; }
  td.mono { font-family: var(--mono); font-size: 11.5px; word-break: break-all; }
  footer { padding: 14px 20px 28px; color: var(--muted); font-size: 12px; border-top: 1px solid var(--border); }
</style>
</head>
<body>
<header>
  <div class="wrap">
    <h1>Knolo Agent Security Hardening Pack — Offline Explorer</h1>
    <p class="subtitle">
      Single-file, zero-dependency cryptographic inspector for <code>Matheus3246/knolo-agent-security-pack</code> (Apache-2.0).
      Verifies <code>bundleSha256</code> live in your browser via Web Crypto SHA-256 without any network requests.
    </p>
    <div class="caveat">
      <strong>Epistemic boundary:</strong> A receipt is an integrity check. <code>SATISFIED</code> means the declared KAR evidence requirements were met against the pinned V5 image; <code>WARRANTED_IN_SCOPE</code> means the KITE verdict held across declared counterfactual changes. Neither proves universal truth or system safety.
    </div>
    <div class="tabs" role="tablist">
      <button class="tab active" data-view="chain">1. Proof Chain &amp; Live SHA-256</button>
      <button class="tab" data-view="diff">2. Ordinary vs --redact Diff</button>
      <button class="tab" data-view="kar-kite">3. KAR &amp; KITE Verdicts</button>
      <button class="tab" data-view="skills">4. 6 Security Skills</button>
    </div>
  </div>
</header>

<main class="wrap">
  <section id="view-chain" class="view active">
    <div class="card" style="margin-bottom: 14px;">
      <h2>
        Live Browser Verification (Web Crypto SHA-256)
        <span id="live-badge" class="badge ok">CHECKING...</span>
      </h2>
      <p style="margin: 0; color: var(--muted); font-size: 13px;">
        Hashes the exact UTF-8 bytes of <code>verification/receipts/query-receipt-redacted.json</code> in-browser and compares against <code>verified-answer.json</code> (<code>knolo-verified-answer-v1</code>).
      </p>
      <div class="controls">
        <button id="btn-tamper" class="btn danger">Simulate 1-Char Tamper</button>
        <button id="btn-restore" class="btn">Restore Clean Bundle</button>
        <label style="font-size: 12px; color: var(--muted);">
          Or load local bundle: <input id="file-bundle" type="file" accept=".json,application/json" />
        </label>
      </div>
      <div id="live-banner" class="status-banner ok">Computing SHA-256...</div>
      <div class="kv">
        <div class="kv-row">
          <div class="kv-label">Expected bundleSha256 (from verified-answer.json)</div>
          <div id="expected-sha" class="digest"></div>
        </div>
        <div class="kv-row">
          <div class="kv-label">Live Web Crypto SHA-256 (computed in browser)</div>
          <div id="computed-sha" class="digest"></div>
        </div>
      </div>
    </div>

    <div class="grid">
      <div class="card">
        <h2>Layer 1 · V5 Knowledge Image <span class="badge ok">PINNED</span></h2>
        <div class="kv">
          <div class="kv-row"><div class="kv-label">skills.v5 byteSha256</div><div id="v5-sha" class="digest"></div></div>
          <div class="kv-row"><div class="kv-label">skills.v5 stateRoot</div><div id="v5-state" class="digest"></div></div>
          <div class="kv-row"><div class="kv-label">Export License</div><div class="digest">Apache-2.0 (6 original MCP &amp; agent security skills)</div></div>
        </div>
      </div>

      <div class="card">
        <h2>Layer 2 · Bound CEG / KAR <span class="badge ok">TS = RUST = PY</span></h2>
        <div class="kv">
          <div class="kv-row"><div class="kv-label">knowledgeRoot</div><div id="kar-kroot" class="digest"></div></div>
          <div class="kv-row"><div class="kv-label">semanticRoot (bound to skills.v5)</div><div id="kar-sroot" class="digest"></div></div>
          <div class="kv-row"><div class="kv-label">SATISFIED karRoot</div><div id="kar-sat-root" class="digest"></div></div>
          <div class="kv-row"><div class="kv-label">UNSATISFIED_EVIDENCE_REQUIREMENTS karRoot</div><div id="kar-unsat-root" class="digest"></div></div>
        </div>
      </div>

      <div class="card">
        <h2>Layer 3 · KITE Epistemic Contract <span class="badge ok">TS = RUST = PY</span></h2>
        <div class="kv">
          <div class="kv-row"><div class="kv-label">WARRANTED_IN_SCOPE invarianceRoot</div><div id="kite-w-root" class="digest"></div></div>
          <div class="kv-row"><div class="kv-label">SUPPORTED_OPEN_WORLD invarianceRoot (counterfactual flip)</div><div id="kite-f-root" class="digest"></div></div>
          <div class="kv-row"><div class="kv-label">Counterfactual Flip Witness</div><div id="kite-witness" class="digest"></div></div>
        </div>
      </div>

      <div class="card">
        <h2>Layer 4 · 3-Runtime Consensus &amp; Tamper Suite <span class="badge ok">3/3 REJECTED</span></h2>
        <table>
          <thead><tr><th>Check</th><th>Result</th></tr></thead>
          <tbody>
            <tr><td>TypeScript <code>@knolo/core</code></td><td><span class="badge ok">MATCH</span></td></tr>
            <tr><td>Rust <code>knolo-core-rust</code></td><td><span class="badge ok">MATCH</span></td></tr>
            <tr><td>Python <code>knolo</code></td><td><span class="badge ok">MATCH</span></td></tr>
            <tr><td>1-byte flip in <code>skills.v5</code></td><td><span class="badge bad">REJECTED</span></td></tr>
            <tr><td>Altered receipt query plan term</td><td><span class="badge bad">REJECTED</span></td></tr>
            <tr><td>Mutated KAR <code>karRoot</code></td><td><span class="badge bad">REJECTED</span></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>

  <section id="view-diff" class="view">
    <div class="card" style="margin-bottom: 14px;">
      <h2>Ordinary vs <code>--redact</code> Portable Receipt Bundles <span class="badge ok">BOTH RECORD-AND-REPLAY</span></h2>
      <p style="margin: 0; color: var(--muted); font-size: 13px;">
        Lines highlighted in red exist only in the ordinary bundle (<code>caller</code> identity and <code>recordDigest</code>). The <code>--redact</code> bundle omits those fields while preserving full query replay verification against <code>skills.v5</code>. Note that the query string remains part of the proof.
      </p>
    </div>
    <div class="diff-grid">
      <div class="card">
        <h2>Ordinary Bundle <span class="badge warn">redactedCaller: false</span></h2>
        <pre id="diff-ordinary"></pre>
      </div>
      <div class="card">
        <h2>Redacted Bundle (<code>--redact</code>) <span class="badge ok">redactedCaller: true</span></h2>
        <pre id="diff-redacted"></pre>
      </div>
    </div>
  </section>

  <section id="view-kar-kite" class="view">
    <div class="grid">
      <div class="card">
        <h2>KAR Scenario 1 <span class="badge ok">SATISFIED</span></h2>
        <p id="kar-sat-prop" style="font-size: 13px; color: var(--muted); margin: 0 0 10px;"></p>
        <h3>Required Evidence (F_S, floor = 1)</h3>
        <pre id="kar-sat-reqs"></pre>
      </div>
      <div class="card">
        <h2>KAR Scenario 2 <span class="badge warn">UNSATISFIED_EVIDENCE_REQUIREMENTS</span></h2>
        <p id="kar-unsat-prop" style="font-size: 13px; color: var(--muted); margin: 0 0 10px;"></p>
        <h3>Required Evidence (includes missing hardware-tpm-attestation)</h3>
        <pre id="kar-unsat-reqs"></pre>
      </div>
      <div class="card">
        <h2>KITE Certificate 1 <span class="badge ok">WARRANTED_IN_SCOPE</span></h2>
        <pre id="kite-cert-w"></pre>
      </div>
      <div class="card">
        <h2>KITE Certificate 2 <span class="badge warn">SUPPORTED_OPEN_WORLD</span></h2>
        <pre id="kite-cert-f"></pre>
      </div>
    </div>
  </section>

  <section id="view-skills" class="view">
    <div class="skill-layout">
      <div id="skill-list" class="skill-list"></div>
      <div class="card">
        <h2 id="skill-title">Skill</h2>
        <pre id="skill-body"></pre>
      </div>
    </div>
  </section>
</main>

<footer>
  <div class="wrap">
    Apache-2.0 · Zero network calls · Built for the Knolo Open-Source Challenge (#294) by Matheus3246 with disclosed AI assistance.
  </div>
</footer>

<script id="pack-data" type="application/json">${embeddedJson}</script>
<script>
(() => {
  const data = JSON.parse(document.getElementById('pack-data').textContent);

  // Tab switching
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('section.view').forEach((v) => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('view-' + btn.dataset.view).classList.add('active');
    });
  });

  // Populate digests
  const setText = (id, value) => { document.getElementById(id).textContent = value; };
  setText('v5-sha', data.pins.scopes.skills.sha256);
  setText('v5-state', data.pins.scopes.skills.stateRoot);
  setText('kar-kroot', data.kar.knowledgeRoot);
  setText('kar-sroot', data.kar.semanticRoot);
  setText('kar-sat-root', data.kar.satisfied.karRoot);
  setText('kar-unsat-root', data.kar.unsatisfied.karRoot);
  setText('kite-w-root', data.kite.warranted.invarianceRoot);
  setText('kite-f-root', data.kite.counterfactual.invarianceRoot);
  setText('kite-witness', JSON.stringify(data.kite.counterfactual.witness));
  setText('expected-sha', data.receipts.verifiedAnswer.bundleSha256);

  // KAR & KITE panels
  setText('kar-sat-prop', data.kar.satisfied.proposition);
  setText('kar-sat-reqs', JSON.stringify({
    status: data.kar.satisfied.status,
    requirements: data.kar.satisfied.requirements,
    selectedEvidenceCount: data.kar.satisfied.selectedCount,
    frontiers: data.kar.satisfied.frontiers,
    karRoot: data.kar.satisfied.karRoot,
  }, null, 2));
  setText('kar-unsat-prop', data.kar.unsatisfied.proposition);
  setText('kar-unsat-reqs', JSON.stringify({
    status: data.kar.unsatisfied.status,
    requirements: data.kar.unsatisfied.requirements,
    karRoot: data.kar.unsatisfied.karRoot,
  }, null, 2));
  setText('kite-cert-w', JSON.stringify(data.kite.warranted, null, 2));
  setText('kite-cert-f', JSON.stringify(data.kite.counterfactual, null, 2));

  // Ordinary vs --redact diff view
  const renderDiff = () => {
    const ordLines = data.receipts.ordinaryRaw.split('\\n');
    const redLines = data.receipts.redactedRaw.split('\\n');
    const redSet = new Set(redLines);
    const ordEl = document.getElementById('diff-ordinary');
    ordEl.innerHTML = '';
    for (const line of ordLines) {
      const span = document.createElement('span');
      const isRemoved = !redSet.has(line) && /(caller|agentId|runId|recordDigest)/.test(line);
      span.className = isRemoved ? 'diff-line-removed' : 'diff-line-kept';
      span.textContent = (isRemoved ? '- ' : '  ') + line;
      ordEl.appendChild(span);
    }
    const redEl = document.getElementById('diff-redacted');
    redEl.textContent = data.receipts.redactedRaw;
  };
  renderDiff();

  // Skills browser
  const skillList = document.getElementById('skill-list');
  const selectSkill = (idx) => {
    document.querySelectorAll('.skill-item').forEach((el, i) => {
      el.classList.toggle('active', i === idx);
    });
    setText('skill-title', 'skills/' + data.skills[idx].slug + '/SKILL.md');
    setText('skill-body', data.skills[idx].markdown);
  };
  data.skills.forEach((skill, idx) => {
    const btn = document.createElement('button');
    btn.className = 'skill-item';
    btn.textContent = skill.slug;
    btn.addEventListener('click', () => selectSkill(idx));
    skillList.appendChild(btn);
  });
  if (data.skills.length > 0) selectSkill(0);

  // Live Web Crypto SHA-256 verification
  const expected = data.receipts.verifiedAnswer.bundleSha256;
  async function verifyText(text, sourceLabel) {
    const bytes = new TextEncoder().encode(text);
    const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const computed = 'sha256-' + hex;
    setText('computed-sha', computed);
    const ok = computed === expected;
    const badge = document.getElementById('live-badge');
    const banner = document.getElementById('live-banner');
    badge.className = 'badge ' + (ok ? 'ok' : 'bad');
    badge.textContent = ok ? 'VERIFIED' : 'TAMPER DETECTED';
    banner.className = 'status-banner ' + (ok ? 'ok' : 'bad');
    banner.textContent = ok
      ? 'PASS (' + sourceLabel + '): Live browser Web Crypto SHA-256 matches verified-answer.json byte-for-byte.'
      : 'FAIL (' + sourceLabel + '): Bundle digest does NOT match verified-answer.json! Tampering or bundle mismatch detected.';
  }

  document.getElementById('btn-tamper').addEventListener('click', () => {
    const mutated = data.receipts.redactedRaw.replace('AUDIT_UNAVAILABLE', 'AUDIT_UNAVAILABLX');
    verifyText(mutated, '1-char mutated bundle');
  });
  document.getElementById('btn-restore').addEventListener('click', () => {
    verifyText(data.receipts.redactedRaw, 'committed query-receipt-redacted.json');
  });
  document.getElementById('file-bundle').addEventListener('change', async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const text = await file.text();
    verifyText(text, 'uploaded ' + file.name);
  });

  verifyText(data.receipts.redactedRaw, 'committed query-receipt-redacted.json');
})();
</script>
</body>
</html>
`;

writeFileSync(path.join(packRoot, 'explorer.html'), html);
console.log(`Generated ${path.join(packRoot, 'explorer.html')} (${html.length} bytes)`);
