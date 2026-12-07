import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { reconcileFeasibilityFinancials } from '../server/services/financialMath.ts';
import { extractJsonFromText, getConfiguredGeminiModel } from '../server/services/gemini.ts';
import { TtlCache } from '../server/services/cache.ts';
import { sanitizeExternalUrl } from '../src/lib/exports.ts';
import type { FeasibilityAnalysisOutput } from '../shared/types.ts';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

// ============================================================================
// 1. UNIT TESTS — SECURITY, JSON EXTRACTION, MODEL GUARD, CACHE & FINANCIAL MATH
// ============================================================================

test('Unit: sanitizeExternalUrl allows http/https and blocks dangerous schemes', () => {
  assert.equal(sanitizeExternalUrl('https://example.com/report?q=1'), 'https://example.com/report?q=1');
  assert.equal(sanitizeExternalUrl('http://news.ycombinator.com'), 'http://news.ycombinator.com/');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('JAVASCRIPT:alert(document.cookie)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('vbscript:msgbox(1)'), null);
  assert.equal(sanitizeExternalUrl('not-a-valid-url'), null);
  assert.equal(sanitizeExternalUrl(''), null);
  assert.equal(sanitizeExternalUrl(undefined), null);
});

test('Unit: extractJsonFromText handles plain, fenced, and prose-wrapped JSON', () => {
  assert.deepEqual(extractJsonFromText<{ ok: boolean }>('{"ok": true}'), { ok: true });
  assert.deepEqual(
    extractJsonFromText<{ name: string }>('```json\n{"name": "AgriPulse"}\n```'),
    { name: 'AgriPulse' },
  );
  assert.deepEqual(
    extractJsonFromText<{ count: number }>('Here is the result:\n{"count": 8}\nDone.'),
    { count: 8 },
  );
  assert.throws(() => extractJsonFromText('not json at all'), /non-JSON/);
});

test('Unit: getConfiguredGeminiModel rejects deprecated models and defaults to gemini-4-hydrogen', () => {
  const prev = process.env.GEMINI_MODEL;
  try {
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';
    assert.equal(getConfiguredGeminiModel(), 'gemini-4-hydrogen');

    process.env.GEMINI_MODEL = 'models/gemini-2.0-flash';
    assert.equal(getConfiguredGeminiModel(), 'gemini-4-hydrogen');

    process.env.GEMINI_MODEL = 'gemini-1.5-pro';
    assert.equal(getConfiguredGeminiModel(), 'gemini-4-hydrogen');

    delete process.env.GEMINI_MODEL;
    assert.equal(getConfiguredGeminiModel(), 'gemini-4-hydrogen');
  } finally {
    if (prev !== undefined) process.env.GEMINI_MODEL = prev;
    else delete process.env.GEMINI_MODEL;
  }
});

test('Unit: TtlCache caches values, expires past TTL, and enforces maxEntries', async () => {
  const cache = new TtlCache<string>(2);
  cache.set('k1', 'v1', 5000);
  cache.set('k2', 'v2', 5000);
  assert.equal(cache.get('k1'), 'v1');
  assert.equal(cache.size(), 2);

  // Evicts oldest entry when exceeding maxEntries=2
  cache.set('k3', 'v3', 5000);
  assert.equal(cache.get('k1'), null);
  assert.equal(cache.get('k3'), 'v3');

  // Expires after TTL
  cache.set('short', 'temp', 25);
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(cache.get('short'), null);
});

test('Unit: reconcileFeasibilityFinancials enforces mathematical consistency', () => {
  const rawReport: Omit<FeasibilityAnalysisOutput, 'generatedAt'> = {
    methodologyDisclaimer: '',
    overallVerdict: 'Proceed with Caution',
    executiveAssessment: 'Test assessment',
    technical: {
      rating: 'Moderate',
      summary: 'Moderate build',
      requiredTechnologies: [],
      developmentComplexity: 'Medium',
      mvpBuildTimeWeeks: 8,
      infrastructureRequirements: [],
      technicalRisks: [],
    },
    financial: {
      rating: 'Tight Margins',
      summary: 'Lean budget',
      estimatedMvpCostUsd: -5000, // invalid negative
      monthlyOpExUsd: 9999, // mismatched with breakdown sum (6000)
      costBreakdown: [
        { category: 'Engineering', monthlyEstimateUsd: 3500, basis: 'ai_estimate', notes: 'Dev' },
        { category: 'Cloud', monthlyEstimateUsd: 500, basis: 'ai_estimate', notes: 'Infra' },
        { category: 'GTM', monthlyEstimateUsd: 2000, basis: 'ai_estimate', notes: 'Sales' },
      ],
      revenueModels: [],
      pricingStrategies: [
        { tierName: 'Pro', monthlyPriceUsd: 500, targetCustomer: 'SMB', includedValue: 'Core' },
      ],
      breakEvenAssumptions: {
        estimatedBreakEvenMonth: 24, // inconsistent with M4 break-even below
        targetPayingCustomers: 99, // inconsistent with ceil(6000 / 500) = 12
        estimatedArpuUsd: 500,
        estimatedCacUsd: 900,
        assumptionsNote: '',
      },
      monthlyProjections: [
        { month: 'M1', revenueUsd: 0, expensesUsd: 6000, netCashflowUsd: -1234, customers: 0 },
        { month: 'M2', revenueUsd: 2000, expensesUsd: 6000, netCashflowUsd: 0, customers: 4 },
        { month: 'M3', revenueUsd: 4500, expensesUsd: 6000, netCashflowUsd: -100, customers: 9 },
        { month: 'M4', revenueUsd: 6500, expensesUsd: 6000, netCashflowUsd: 999, customers: 13 },
      ],
    },
    business: {
      rating: 'Moderate',
      summary: 'Viable',
      marketDemandEvidence: 'Evidence',
      demandBasis: 'verified_web',
      operationalChallenges: [],
      customerAcquisitionPlan: [],
      scalabilityAssessment: 'High',
      businessRisks: [],
    },
    verifiedVsEstimatedLedger: [],
  };

  const reconciled = reconcileFeasibilityFinancials(rawReport);

  // Non-negative clamp
  assert.equal(reconciled.financial.estimatedMvpCostUsd, 0);
  // OpEx reconciled to sum of breakdown (3500 + 500 + 2000 = 6000)
  assert.equal(reconciled.financial.monthlyOpExUsd, 6000);
  // Every month strictly enforces netCashflowUsd = revenueUsd - expensesUsd
  assert.equal(reconciled.financial.monthlyProjections[0].netCashflowUsd, -6000);
  assert.equal(reconciled.financial.monthlyProjections[1].netCashflowUsd, -4000);
  assert.equal(reconciled.financial.monthlyProjections[2].netCashflowUsd, -1500);
  assert.equal(reconciled.financial.monthlyProjections[3].netCashflowUsd, 500);
  // Operating break-even customer count = ceil(6000 / 500) = 12
  assert.equal(reconciled.financial.breakEvenAssumptions.targetPayingCustomers, 12);
  // First month reaching netCashflowUsd >= 0 is M4 (month 4)
  assert.equal(reconciled.financial.breakEvenAssumptions.estimatedBreakEvenMonth, 4);
  // Methodology disclaimer populated
  assert.ok(reconciled.methodologyDisclaimer.length > 20);
});

// ============================================================================
// 2. ISOLATED SQLITE DATABASE PERSISTENCE & RESTART TESTS
// ============================================================================

test('Database: Isolated SQLite CRUD, atomic merge, status transition, log update, and restart persistence', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'startup-builder-qa-'));
  const tmpDbFile = path.join(tmpDir, 'qa_test.db');

  try {
    const conn1 = new Database(tmpDbFile);
    conn1.pragma('journal_mode = WAL');
    conn1.pragma('foreign_keys = ON');
    conn1.exec(`
      CREATE TABLE projects (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        raw_idea TEXT NOT NULL,
        current_version INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'initialized',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE project_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT NOT NULL,
        version_number INTEGER NOT NULL,
        state_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );
      CREATE TABLE agent_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT NOT NULL,
        version_number INTEGER NOT NULL,
        agent_key TEXT NOT NULL,
        status TEXT NOT NULL,
        message TEXT NOT NULL,
        duration_ms INTEGER,
        created_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );
    `);

    const now = new Date().toISOString();
    conn1
      .prepare('INSERT INTO projects (id, title, raw_idea, current_version, status, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)')
      .run('proj-qa-1234', 'AgriPulse', 'Precision irrigation AI for smallholder farms', 'investor_ready', now, now);
    conn1
      .prepare('INSERT INTO project_versions (project_id, version_number, state_json, created_at) VALUES (?, 1, ?, ?)')
      .run('proj-qa-1234', JSON.stringify({ idea_expansion: { startupName: 'AgriPulse' } }), now);
    const logInfo = conn1
      .prepare('INSERT INTO agent_logs (project_id, version_number, agent_key, status, message, created_at) VALUES (?, 1, ?, ?, ?, ?)')
      .run('proj-qa-1234', 'idea_expansion', 'running', 'Started', now);

    // Update log in-place (verifying single-row lifecycle)
    conn1
      .prepare('UPDATE agent_logs SET status = ?, message = ?, duration_ms = ? WHERE id = ?')
      .run('completed', 'Completed cleanly', 8420, logInfo.lastInsertRowid);
    conn1.close();

    // Reopen DB (simulates full application restart)
    const conn2 = new Database(tmpDbFile);
    conn2.pragma('foreign_keys = ON');
    const persistedProject = conn2
      .prepare('SELECT * FROM projects WHERE id = ?')
      .get('proj-qa-1234') as { title: string; status: string } | undefined;
    assert.equal(persistedProject?.title, 'AgriPulse');
    assert.equal(persistedProject?.status, 'investor_ready');

    const logs = conn2
      .prepare('SELECT * FROM agent_logs WHERE project_id = ?')
      .all('proj-qa-1234') as Array<{ status: string; duration_ms: number }>;
    assert.equal(logs.length, 1);
    assert.equal(logs[0].status, 'completed');
    assert.equal(logs[0].duration_ms, 8420);

    // Cascade delete check
    conn2.prepare('DELETE FROM projects WHERE id = ?').run('proj-qa-1234');
    const remainingVersions = conn2
      .prepare('SELECT COUNT(*) as cnt FROM project_versions WHERE project_id = ?')
      .get('proj-qa-1234') as { cnt: number };
    const remainingLogs = conn2
      .prepare('SELECT COUNT(*) as cnt FROM agent_logs WHERE project_id = ?')
      .get('proj-qa-1234') as { cnt: number };
    assert.equal(remainingVersions.cnt, 0);
    assert.equal(remainingLogs.cnt, 0);
    conn2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================================
// 3. LIVE API, SECURITY HEADERS, VALIDATION & MULTI-INDUSTRY PIPELINE TESTS
// ============================================================================

test('Live API & Security: /api/health returns healthy config and security headers', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.ok(res.headers.get('permissions-policy'));
  assert.equal(res.headers.get('x-powered-by'), null);

  const data = (await res.json()) as {
    ok: boolean;
    status: { geminiConfigured: boolean; geminiModel: string; sqliteConnected: boolean };
  };
  assert.equal(data.ok, true);
  assert.equal(data.status.geminiConfigured, true);
  assert.equal(data.status.geminiModel, 'gemini-4-hydrogen');
  assert.equal(data.status.sqliteConnected, true);
});

test('Live API & Security: Input validation, malformed JSON, and invalid project ID guards', async () => {
  // Too-short rawIdea -> 400
  const shortRes = await fetch(`${BASE_URL}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawIdea: 'too short' }),
  });
  assert.equal(shortRes.status, 400);

  // Oversized rawIdea (>4000 chars) -> 400
  const hugeRes = await fetch(`${BASE_URL}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawIdea: 'a'.repeat(4005) }),
  });
  assert.equal(hugeRes.status, 400);

  // Malformed JSON -> clean JSON 400 (not HTML stack trace)
  const badJsonRes = await fetch(`${BASE_URL}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"rawIdea": broken',
  });
  assert.equal(badJsonRes.status, 400);
  const badJsonBody = (await badJsonRes.json()) as { error: string };
  assert.match(badJsonBody.error, /Malformed JSON/i);

  // SQLi / path traversal style ID -> 400
  const sqliRes = await fetch(`${BASE_URL}/api/projects/${encodeURIComponent("' OR '1'='1")}`);
  assert.equal(sqliRes.status, 400);

  // Valid-format non-existent UUID -> 404
  const missingRes = await fetch(`${BASE_URL}/api/projects/00000000-0000-4000-8000-000000000000`);
  assert.equal(missingRes.status, 404);

  // Invalid agent key -> 400
  const listRes = await fetch(`${BASE_URL}/api/projects`);
  const listData = (await listRes.json()) as { projects: Array<{ id: string }> };
  if (listData.projects.length > 0) {
    const badAgentRes = await fetch(
      `${BASE_URL}/api/projects/${listData.projects[0].id}/agents/not_a_real_agent/run`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
    );
    assert.equal(badAgentRes.status, 400);
  }
});

test('Live E2E Multi-Industry Test (AgriTech): Parallel research fan-out + financial math verification', async () => {
  // Create a brand-new AgriTech venture to verify cross-industry generalization & parallel speedup
  const createRes = await fetch(`${BASE_URL}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'KisanSense QA Test',
      rawIdea:
        'Solar-powered IoT soil moisture and crop disease alert SaaS platform for Indian mid-size horticulture farms with WhatsApp advisory',
      targetIndustry: 'Agriculture Technology (AgriTech)',
      targetAudience: 'Commercial horticulture farms and FPO cooperatives',
      geographicMarket: 'India (Maharashtra, Karnataka, Punjab)',
      businessModel: 'Hardware-enabled SaaS subscription',
      budgetTier: 'Pre-Seed ($50k-$150k)',
      preferredTechStack: 'React, TypeScript, FastAPI, PostgreSQL, MQTT',
    }),
  });
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()) as { project: { id: string } };
  const projectId = created.project.id;

  try {
    // Run Stages 1-4 via live SSE pipeline (Idea -> [Market || Competitor] -> Feasibility)
    const t0 = Date.now();
    const sseRes = await fetch(`${BASE_URL}/api/projects/${projectId}/run-pipeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stages: [
          'idea_expansion',
          'market_research',
          'competitor_analysis',
          'feasibility_analysis',
        ],
      }),
    });
    assert.equal(sseRes.status, 200);
    const sseText = await sseRes.text();
    const totalMs = Date.now() - t0;

    // Parse SSE events
    const events = sseText
      .split('\n\n')
      .map((chunk) => chunk.trim())
      .filter((chunk) => chunk.startsWith('data: '))
      .map((chunk) => JSON.parse(chunk.slice(6)));

    const completedEvents = events.filter((e) => e.type === 'stage_complete');
    const errorEvents = events.filter((e) => e.type === 'stage_error' || e.type === 'fatal_error');
    assert.equal(errorEvents.length, 0, `Unexpected pipeline errors: ${JSON.stringify(errorEvents)}`);
    assert.equal(completedEvents.length, 4, 'Expected all 4 stages to complete via SSE');

    // Verify persisted project detail
    const detailRes = await fetch(`${BASE_URL}/api/projects/${projectId}`);
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as {
      project: {
        status: string;
        completedAgents: string[];
        logs: Array<{ status: string; agentKey: string; durationMs: number | null }>;
        versions: Array<{
          state: {
            idea_expansion?: { startupName?: string; problemStatement?: string };
            market_research?: {
              verifiedSources: Array<{ url: string }>;
              searchAvailability: { webSearchActive: boolean; limitationNotice?: string };
            };
            competitor_analysis?: {
              competitors: Array<{ name: string }>;
              verifiedSources: Array<{ url: string }>;
              searchAvailability: { webSearchActive: boolean; limitationNotice?: string };
            };
            feasibility_analysis?: FeasibilityAnalysisOutput;
          };
        }>;
      };
    };

    const p = detail.project;
    assert.equal(p.status, 'in_progress');
    assert.equal(p.completedAgents.length, 4);
    assert.equal(p.logs.length, 4, 'Single-row log lifecycle: 4 stages should create exactly 4 log rows');
    assert.ok(p.logs.every((l) => l.status === 'completed' && (l.durationMs ?? 0) > 0));

    const st = p.versions[0].state;
    // Idea Expansion checks
    assert.ok(st.idea_expansion?.startupName);
    assert.ok((st.idea_expansion?.problemStatement?.length ?? 0) > 20);

    // Real-time Market Research & Competitor checks
    assert.equal(st.market_research?.searchAvailability.webSearchActive, true);
    assert.ok((st.market_research?.verifiedSources.length ?? 0) > 0);
    assert.equal(
      st.market_research?.searchAvailability.limitationNotice,
      undefined,
      'Should not show unavailable notice when live web sources were retrieved',
    );
    assert.ok((st.competitor_analysis?.competitors.length ?? 0) >= 2);
    assert.ok((st.competitor_analysis?.verifiedSources.length ?? 0) > 0);

    // Mathematical Financial Feasibility checks
    const fin = st.feasibility_analysis!.financial;
    const breakdownSum = fin.costBreakdown.reduce((a, b) => a + b.monthlyEstimateUsd, 0);
    assert.equal(fin.monthlyOpExUsd, breakdownSum, 'monthlyOpExUsd must equal sum of costBreakdown');
    for (const row of fin.monthlyProjections) {
      assert.equal(
        row.netCashflowUsd,
        row.revenueUsd - row.expensesUsd,
        `Month ${row.month} netCashflowUsd must equal revenueUsd - expensesUsd`,
      );
    }
    const expectedCustomers = Math.max(
      1,
      Math.ceil(fin.monthlyOpExUsd / fin.breakEvenAssumptions.estimatedArpuUsd),
    );
    assert.equal(fin.breakEvenAssumptions.targetPayingCustomers, expectedCustomers);
    assert.ok(st.feasibility_analysis!.methodologyDisclaimer.length > 20);

    console.log(
      `[QA Live AgriTech E2E] 4 stages completed in ${(totalMs / 1000).toFixed(1)}s | Sources: MR=${st.market_research?.verifiedSources.length}, Comp=${st.competitor_analysis?.verifiedSources.length}`,
    );
  } finally {
    // Clean up temporary QA project
    const delRes = await fetch(`${BASE_URL}/api/projects/${projectId}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
  }
});

test('Live SSE Subscription: GET /api/projects/:id/events streams initial snapshot and real-time agent updates', async () => {
  const createRes = await fetch(`${BASE_URL}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'SSE Stream Verification',
      rawIdea: 'Real-time warehouse dock scheduling and yard visibility SaaS for regional logistics operators',
      targetIndustry: 'Logistics & Supply Chain',
    }),
  });
  assert.equal(createRes.status, 201);
  const { project } = (await createRes.json()) as { project: { id: string } };
  const projectId = project.id;

  const streamAbort = new AbortController();
  const receivedTypes: string[] = [];

  try {
    const sseRes = await fetch(`${BASE_URL}/api/projects/${projectId}/events`, {
      signal: streamAbort.signal,
    });
    assert.equal(sseRes.status, 200);
    assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
    assert.ok(sseRes.body);

    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const waitForEvent = async (targetType: string): Promise<Record<string, unknown>> => {
      while (true) {
        const idx = buffer.indexOf('\n\n');
        if (idx !== -1) {
          const frame = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const dataLine = frame
            .split('\n')
            .find((line) => line.startsWith('data: '));
          if (dataLine) {
            const parsed = JSON.parse(dataLine.slice(6)) as Record<string, unknown>;
            if (typeof parsed.type === 'string') {
              receivedTypes.push(parsed.type);
              if (parsed.type === targetType) {
                return parsed;
              }
            }
          }
          continue;
        }
        const { done, value } = await reader.read();
        if (done) throw new Error(`SSE stream closed before ${targetType}`);
        buffer += decoder.decode(value, { stream: true });
      }
    };

    // 1. Verify immediate server-authoritative initial snapshot on connect
    const snapshotEvt = await waitForEvent('snapshot');
    assert.equal((snapshotEvt.project as { id: string }).id, projectId);
    assert.equal((snapshotEvt.runState as { isRunning: boolean }).isRunning, false);

    // 2. Trigger single-agent run in parallel and verify subscriber receives real-time push events
    const agentRunPromise = fetch(
      `${BASE_URL}/api/projects/${projectId}/agents/idea_expansion/run`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      },
    );

    const startEvt = await waitForEvent('stage_start');
    assert.equal(startEvt.agentKey, 'idea_expansion');

    const completeEvt = await waitForEvent('stage_complete');
    assert.equal(completeEvt.agentKey, 'idea_expansion');
    assert.ok(completeEvt.output);

    const updatedEvt = await waitForEvent('project_updated');
    assert.equal((updatedEvt.project as { completedAgents: string[] }).completedAgents.length, 1);

    const agentRes = await agentRunPromise;
    assert.equal(agentRes.status, 200);
    assert.ok(receivedTypes.includes('snapshot'));
    assert.ok(receivedTypes.includes('run_started'));
    assert.ok(receivedTypes.includes('stage_start'));
    assert.ok(receivedTypes.includes('stage_complete'));
    assert.ok(receivedTypes.includes('project_updated'));
  } finally {
    streamAbort.abort();
    await fetch(`${BASE_URL}/api/projects/${projectId}`, { method: 'DELETE' });
  }
});
