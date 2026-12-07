import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AgentExecutionLog,
  AgentKey,
  ProjectVersion,
  StartupProjectDetail,
  StartupProjectSummary,
  StartupStateSnapshot,
} from '../shared/types.ts';
import { AGENT_PIPELINE_ORDER } from '../shared/types.ts';

const dbPath = path.resolve(
  process.cwd(),
  process.env.SQLITE_DB_PATH || './data/startup_builder.db',
);

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    raw_idea TEXT NOT NULL,
    target_industry TEXT NOT NULL DEFAULT 'AI & Software',
    target_audience TEXT NOT NULL DEFAULT 'SMB & Mid-Market Teams',
    geographic_market TEXT NOT NULL DEFAULT 'North America & Europe',
    business_model TEXT NOT NULL DEFAULT 'B2B SaaS Subscription',
    budget_tier TEXT NOT NULL DEFAULT 'Pre-Seed ($50k-$150k)',
    preferred_tech_stack TEXT NOT NULL DEFAULT 'React, TypeScript, FastAPI, PostgreSQL',
    current_version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'initialized',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS project_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    summary_note TEXT NOT NULL,
    feedback_applied TEXT,
    state_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, version_number)
  );

  CREATE TABLE IF NOT EXISTS agent_logs (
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

  CREATE INDEX IF NOT EXISTS idx_versions_project ON project_versions(project_id, version_number);
  CREATE INDEX IF NOT EXISTS idx_logs_project ON agent_logs(project_id, created_at DESC);
`);

// Safe forward migration for existing databases created before new columns existed
const existingCols = new Set(
  (db.prepare(`PRAGMA table_info(projects)`).all() as Array<{ name: string }>).map(
    (c) => c.name,
  ),
);

const migrations: Array<{ col: string; ddl: string }> = [
  {
    col: 'target_audience',
    ddl: `ALTER TABLE projects ADD COLUMN target_audience TEXT NOT NULL DEFAULT 'SMB & Mid-Market Teams'`,
  },
  {
    col: 'geographic_market',
    ddl: `ALTER TABLE projects ADD COLUMN geographic_market TEXT NOT NULL DEFAULT 'North America & Europe'`,
  },
  {
    col: 'business_model',
    ddl: `ALTER TABLE projects ADD COLUMN business_model TEXT NOT NULL DEFAULT 'B2B SaaS Subscription'`,
  },
  {
    col: 'preferred_tech_stack',
    ddl: `ALTER TABLE projects ADD COLUMN preferred_tech_stack TEXT NOT NULL DEFAULT 'React, TypeScript, FastAPI, PostgreSQL'`,
  },
  {
    col: 'user_id',
    ddl: `ALTER TABLE projects ADD COLUMN user_id TEXT`,
  },
];

for (const m of migrations) {
  if (!existingCols.has(m.col)) {
    db.exec(m.ddl);
  }
}

db.exec(`CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, updated_at DESC);`);

// Remove obsolete retired-model (gemini-1.x/2.0/2.5) 404 logs and orphaned restart noise from earlier builds
db.prepare(
  `DELETE FROM agent_logs
   WHERE status = 'error'
     AND (
       message LIKE '%gemini-2.5%'
       OR message LIKE '%gemini-2.0%'
       OR message LIKE '%gemini-1.5%'
       OR message LIKE '%(Interrupted by server restart)%'
     )`,
).run();

// Mark any genuinely orphaned 'running' logs from an interrupted process as error on startup
db.prepare(
  `UPDATE agent_logs
   SET status = 'error',
       message = 'Run interrupted by server restart. Click Retry to run this agent again.'
   WHERE status = 'running'`,
).run();

interface ProjectRow {
  id: string;
  user_id: string | null;
  title: string;
  raw_idea: string;
  target_industry: string;
  target_audience: string;
  geographic_market: string;
  business_model: string;
  budget_tier: string;
  preferred_tech_stack: string;
  current_version: number;
  status: string;
  created_at: string;
  updated_at: string;
}

interface VersionRow {
  id: number;
  project_id: string;
  version_number: number;
  summary_note: string;
  feedback_applied: string | null;
  state_json: string;
  created_at: string;
}

interface LogRow {
  id: number;
  project_id: string;
  version_number: number;
  agent_key: AgentKey;
  status: 'running' | 'completed' | 'error';
  message: string;
  duration_ms: number | null;
  created_at: string;
}

function parseState(raw: string): StartupStateSnapshot {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as StartupStateSnapshot) : {};
  } catch {
    return {};
  }
}

function extractCompletedAgents(state: StartupStateSnapshot): AgentKey[] {
  return AGENT_PIPELINE_ORDER.filter((key) => {
    const val = state[key];
    if (!val) return false;
    // Ignore legacy code-file-only mvp_prototyping snapshots that lack productOverview
    if (key === 'mvp_prototyping' && !(val as { productOverview?: unknown }).productOverview) {
      return false;
    }
    return true;
  });
}

export function createProject(input: {
  userId?: string | null;
  title?: string;
  rawIdea: string;
  targetIndustry?: string;
  targetAudience?: string;
  geographicMarket?: string;
  businessModel?: string;
  budgetTier?: string;
  preferredTechStack?: string;
}): StartupProjectDetail {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const cleanIdea = input.rawIdea.trim();
  const derivedTitle =
    (input.title && input.title.trim()) ||
    cleanIdea.split(/[.!?\n]/)[0].slice(0, 64).trim() ||
    'Untitled Startup Concept';

  const industry = input.targetIndustry?.trim() || 'AI & Software';
  const audience = input.targetAudience?.trim() || 'SMB & Mid-Market Teams';
  const geo = input.geographicMarket?.trim() || 'North America & Europe';
  const model = input.businessModel?.trim() || 'B2B SaaS Subscription';
  const budget = input.budgetTier?.trim() || 'Pre-Seed ($50k-$150k)';
  const stack = input.preferredTechStack?.trim() || 'React, TypeScript, FastAPI, PostgreSQL';
  const ownerId = input.userId ?? null;

  const insertProject = db.prepare(`
    INSERT INTO projects (
      id, user_id, title, raw_idea, target_industry, target_audience, geographic_market,
      business_model, budget_tier, preferred_tech_stack, current_version, status, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'initialized', ?, ?)
  `);
  const insertVersion = db.prepare(`
    INSERT INTO project_versions (project_id, version_number, summary_note, feedback_applied, state_json, created_at)
    VALUES (?, 1, ?, NULL, '{}', ?)
  `);

  const tx = db.transaction(() => {
    insertProject.run(
      id,
      ownerId,
      derivedTitle,
      cleanIdea,
      industry,
      audience,
      geo,
      model,
      budget,
      stack,
      now,
      now,
    );
    insertVersion.run(id, 'Initial startup concept', now);
  });
  tx();

  return getProjectDetail(id, ownerId)!;
}

export function countUserProjects(userId: string): number {
  const row = db
    .prepare(`SELECT COUNT(*) as cnt FROM projects WHERE user_id = ?`)
    .get(userId) as { cnt: number };
  return row?.cnt ?? 0;
}

export function listProjects(userId?: string | null): StartupProjectSummary[] {
  // Strict tenant isolation: authenticated users see only their own projects (plus unassigned legacy projects for admin/demo).
  // Unauthenticated preview sees only unassigned legacy projects (user_id IS NULL).
  const rows = userId
    ? (db
        .prepare(`SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC`)
        .all(userId) as ProjectRow[])
    : (db
        .prepare(`SELECT * FROM projects WHERE user_id IS NULL ORDER BY updated_at DESC`)
        .all() as ProjectRow[]);

  const getLatestVersion = db.prepare(`
    SELECT state_json FROM project_versions
    WHERE project_id = ? AND version_number = ?
  `);

  return rows.map((row) => {
    const ver = getLatestVersion.get(row.id, row.current_version) as
      | { state_json: string }
      | undefined;
    const state = ver ? parseState(ver.state_json) : {};
    return {
      id: row.id,
      title: row.title,
      rawIdea: row.raw_idea,
      targetIndustry: row.target_industry,
      targetAudience: row.target_audience,
      geographicMarket: row.geographic_market,
      businessModel: row.business_model,
      budgetTier: row.budget_tier,
      preferredTechStack: row.preferred_tech_stack,
      currentVersion: row.current_version,
      completedAgents: extractCompletedAgents(state),
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

export function getProjectOwnerId(projectId: string): string | null | undefined {
  const row = db
    .prepare(`SELECT user_id FROM projects WHERE id = ?`)
    .get(projectId) as { user_id: string | null } | undefined;
  if (!row) return undefined;
  return row.user_id;
}

export function getProjectDetail(
  projectId: string,
  requesterUserId?: string | null,
): StartupProjectDetail | null {
  const row = db
    .prepare(`SELECT * FROM projects WHERE id = ?`)
    .get(projectId) as ProjectRow | undefined;

  if (!row) return null;

  // Enforce tenant isolation whenever a project belongs to a registered user
  if (row.user_id !== null && requesterUserId !== undefined && row.user_id !== requesterUserId) {
    return null;
  }

  const versionRows = db
    .prepare(
      `SELECT * FROM project_versions WHERE project_id = ? ORDER BY version_number DESC`,
    )
    .all(projectId) as VersionRow[];

  const logRows = db
    .prepare(
      `SELECT * FROM agent_logs WHERE project_id = ? ORDER BY id DESC LIMIT 120`,
    )
    .all(projectId) as LogRow[];

  const versions: ProjectVersion[] = versionRows.map((v) => ({
    id: v.id,
    projectId: v.project_id,
    versionNumber: v.version_number,
    summaryNote: v.summary_note,
    feedbackApplied: v.feedback_applied,
    state: parseState(v.state_json),
    createdAt: v.created_at,
  }));

  const currentVersionObj =
    versions.find((v) => v.versionNumber === row.current_version) || versions[0];

  const logs: AgentExecutionLog[] = logRows.map((l) => ({
    id: l.id,
    projectId: l.project_id,
    versionNumber: l.version_number,
    agentKey: l.agent_key,
    status: l.status,
    message: l.message,
    durationMs: l.duration_ms,
    createdAt: l.created_at,
  }));

  return {
    id: row.id,
    title: row.title,
    rawIdea: row.raw_idea,
    targetIndustry: row.target_industry,
    targetAudience: row.target_audience,
    geographicMarket: row.geographic_market,
    businessModel: row.business_model,
    budgetTier: row.budget_tier,
    preferredTechStack: row.preferred_tech_stack,
    currentVersion: row.current_version,
    completedAgents: currentVersionObj
      ? extractCompletedAgents(currentVersionObj.state)
      : [],
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    versions,
    logs,
  };
}

export function deleteProject(
  projectId: string,
  requesterUserId?: string | null,
): boolean {
  const owner = getProjectOwnerId(projectId);
  if (owner === undefined) return false;
  if (owner !== null && requesterUserId !== undefined && owner !== requesterUserId) {
    return false;
  }
  const result = db.prepare(`DELETE FROM projects WHERE id = ?`).run(projectId);
  return result.changes > 0;
}

export function saveVersionState(
  projectId: string,
  versionNumber: number,
  state: StartupStateSnapshot,
): void {
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    // Merge with latest DB state atomically so parallel agents never clobber each other
    const existingRow = db
      .prepare(
        `SELECT state_json FROM project_versions WHERE project_id = ? AND version_number = ?`,
      )
      .get(projectId, versionNumber) as { state_json: string } | undefined;

    const merged: StartupStateSnapshot = {
      ...(existingRow ? parseState(existingRow.state_json) : {}),
      ...state,
    };

    const completedCount = extractCompletedAgents(merged).length;
    const status =
      completedCount === AGENT_PIPELINE_ORDER.length
        ? 'investor_ready'
        : completedCount > 0
          ? 'in_progress'
          : 'initialized';

    db.prepare(
      `UPDATE project_versions SET state_json = ? WHERE project_id = ? AND version_number = ?`,
    ).run(JSON.stringify(merged), projectId, versionNumber);

    const startupName = merged.idea_expansion?.startupName;
    if (startupName && startupName.trim()) {
      db.prepare(
        `UPDATE projects SET title = ?, status = ?, updated_at = ? WHERE id = ?`,
      ).run(startupName.trim(), status, now, projectId);
    } else {
      db.prepare(`UPDATE projects SET status = ?, updated_at = ? WHERE id = ?`).run(
        status,
        now,
        projectId,
      );
    }
  });
  tx();
}

export function createNewVersionFromCurrent(
  projectId: string,
  summaryNote: string,
  feedbackApplied: string,
): ProjectVersion {
  const detail = getProjectDetail(projectId);
  if (!detail) {
    throw new Error('Project not found');
  }
  const latest = detail.versions[0];
  const nextVersionNumber = detail.currentVersion + 1;
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO project_versions (project_id, version_number, summary_note, feedback_applied, state_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      projectId,
      nextVersionNumber,
      summaryNote,
      feedbackApplied,
      JSON.stringify(latest?.state || {}),
      now,
    );

    db.prepare(
      `UPDATE projects SET current_version = ?, updated_at = ? WHERE id = ?`,
    ).run(nextVersionNumber, now, projectId);
  });
  tx();

  const updated = getProjectDetail(projectId)!;
  return updated.versions.find((v) => v.versionNumber === nextVersionNumber)!;
}

export function addAgentLog(entry: {
  projectId: string;
  versionNumber: number;
  agentKey: AgentKey;
  status: 'running' | 'completed' | 'error';
  message: string;
  durationMs?: number;
}): AgentExecutionLog {
  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO agent_logs (project_id, version_number, agent_key, status, message, duration_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      entry.projectId,
      entry.versionNumber,
      entry.agentKey,
      entry.status,
      entry.message,
      entry.durationMs ?? null,
      now,
    );

  return {
    id: Number(info.lastInsertRowid),
    projectId: entry.projectId,
    versionNumber: entry.versionNumber,
    agentKey: entry.agentKey,
    status: entry.status,
    message: entry.message,
    durationMs: entry.durationMs ?? null,
    createdAt: now,
  };
}

export function updateAgentLog(
  logId: number,
  updates: {
    status: 'running' | 'completed' | 'error';
    message: string;
    durationMs?: number;
  },
): void {
  db.prepare(
    `UPDATE agent_logs
     SET status = ?, message = ?, duration_ms = ?, created_at = ?
     WHERE id = ?`,
  ).run(
    updates.status,
    updates.message,
    updates.durationMs ?? null,
    new Date().toISOString(),
    logId,
  );
}
