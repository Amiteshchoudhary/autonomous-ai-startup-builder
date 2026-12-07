import crypto from 'node:crypto';
import * as esbuild from 'esbuild';
import { Type } from '@google/genai';
import type { Schema } from '@google/genai';
import type {
  GeneratedApp,
  StartupProjectDetail,
  VibeProjectFile,
  VibeTestCase,
  VibeTestReport,
} from '../../shared/types.ts';
import { generateStructuredJson } from './gemini.ts';

interface GeneratedFilesPayload {
  appName: string;
  description: string;
  framework: string;
  summary: string;
  files: Array<{
    path: string;
    language: string;
    content: string;
  }>;
}

interface EditedFilesPayload {
  summary: string;
  assistantReply: string;
  updatedFiles: Array<{
    path: string;
    language: string;
    content: string;
  }>;
  deletePaths?: string[];
}

const GENERATE_APP_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    appName: { type: Type.STRING },
    description: { type: Type.STRING },
    framework: { type: Type.STRING },
    summary: { type: Type.STRING },
    files: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          path: { type: Type.STRING },
          language: { type: Type.STRING },
          content: { type: Type.STRING },
        },
        required: ['path', 'language', 'content'],
      },
    },
  },
  required: ['appName', 'description', 'framework', 'summary', 'files'],
};

const EDIT_APP_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    assistantReply: { type: Type.STRING },
    updatedFiles: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          path: { type: Type.STRING },
          language: { type: Type.STRING },
          content: { type: Type.STRING },
        },
        required: ['path', 'language', 'content'],
      },
    },
    deletePaths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['summary', 'assistantReply', 'updatedFiles'],
};

function sanitizeFilePath(raw: string): string {
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\.\.\//g, '');
  return cleaned || 'index.html';
}

export async function generateVibeAppFiles(input: {
  prompt: string;
  startupProject?: StartupProjectDetail | null;
}): Promise<GeneratedFilesPayload> {
  let startupContext = '';
  if (input.startupProject) {
    const activeVersion =
      input.startupProject.versions.find(
        (v) => v.versionNumber === input.startupProject!.currentVersion,
      ) || input.startupProject.versions[0];
    const state = activeVersion?.state || {};
    startupContext = `
STARTUP RESEARCH & ARCHITECTURE CONTEXT (USE THIS TO BUILD A REAL MVP):
- Startup Title: ${input.startupProject.title}
- Industry: ${input.startupProject.targetIndustry} | Audience: ${input.startupProject.targetAudience} | Market: ${input.startupProject.geographicMarket}
- Business Model: ${input.startupProject.businessModel}
- Idea Expansion: ${state.idea_expansion ? JSON.stringify({
      name: state.idea_expansion.startupName,
      tagline: state.idea_expansion.tagline,
      problem: state.idea_expansion.problemStatement,
      solution: state.idea_expansion.proposedSolution,
      features: state.idea_expansion.innovativeFeatures?.slice(0, 5),
    }) : 'N/A'}
- MVP Architecture Stack: ${state.mvp_architecture ? JSON.stringify(state.mvp_architecture.techStack?.slice(0, 5)) : 'N/A'}
- MVP Blueprint Screens: ${state.mvp_prototyping ? JSON.stringify(state.mvp_prototyping.frontendArchitecture?.keyScreens?.slice(0, 6)) : 'N/A'}
- Database Tables: ${state.mvp_prototyping ? JSON.stringify(state.mvp_prototyping.databaseSchema?.slice(0, 5)) : 'N/A'}
`;
  }

  const systemInstruction = `You are a Principal Full-Stack Vibe Coding Engineer building complete, responsive, interactive web applications that render immediately inside an isolated browser sandbox iframe.

STRICT REQUIREMENTS:
1. Always generate at least these 6 real files:
   - "index.html" (complete semantic HTML5 with <meta name="viewport" content="width=device-width, initial-scale=1.0">, <link rel="stylesheet" href="styles.css">, and <script src="app.js" defer></script>)
   - "styles.css" (beautiful, clean, responsive CSS with mobile @media queries, crisp typography, polished cards, interactive buttons, and high contrast — NO broken external font or CDN dependencies required)
   - "app.js" (clean, strictly valid ES2020 Vanilla JavaScript implementing full interactive UI state, working tabs/views, working forms/modals, live filtering/search, simulated stateful actions, and DOM rendering — NEVER use eval(), new Function(), or external API calls that fail offline)
   - "api-spec.json" (valid JSON OpenAPI-style specification of the backend REST endpoints for this application)
   - "schema.sql" (valid SQLite/PostgreSQL CREATE TABLE schema with PRIMARY KEYs matching the app's domain)
   - "README.md" (clear setup, architecture, and deployment documentation)
2. Every script in app.js MUST parse cleanly with esbuild (zero syntax errors) and run safely inside <iframe sandbox="allow-scripts">.
3. Do NOT use React JSX inside .js files because the browser iframe loads index.html + styles.css + app.js natively without a bundler. Use clean Vanilla JS DOM manipulation with rich real interactivity!
4. Never include hardcoded API keys, eval(), or javascript: URLs.`;

  const userPrompt = `${startupContext}

USER APPLICATION REQUEST:
${input.prompt}

Return a complete, production-quality multi-file web application JSON payload.`;

  const result = await generateStructuredJson<GeneratedFilesPayload>({
    systemInstruction,
    prompt: userPrompt,
    responseSchema: GENERATE_APP_SCHEMA,
    timeoutMs: 85_000,
  });

  const files = (result.files || []).map((f) => ({
    path: sanitizeFilePath(f.path),
    language: f.language || inferLanguage(f.path),
    content: f.content || '',
  }));

  if (!files.some((f) => f.path === 'index.html')) {
    throw new Error('AI code generator did not produce an index.html entrypoint. Please retry.');
  }

  return {
    appName: result.appName?.trim() || input.startupProject?.title || 'AI Generated App',
    description: result.description?.trim() || input.prompt.slice(0, 180),
    framework: result.framework?.trim() || 'HTML5 + Modern CSS + Vanilla JS',
    summary: result.summary?.trim() || 'Generated complete multi-file web application.',
    files,
  };
}

export async function editVibeAppFiles(input: {
  app: GeneratedApp;
  instruction: string;
  targetFilePath?: string;
}): Promise<EditedFilesPayload> {
  const fileContext = input.app.files
    .map(
      (f) =>
        `=== FILE: ${f.path} (${f.language}) ===\n${f.content.slice(0, 14_000)}\n=== END FILE ===`,
    )
    .join('\n\n');

  const systemInstruction = `You are a Principal Full-Stack Vibe Coding Assistant performing surgical, context-aware modifications to an existing multi-file web application.

RULES:
1. Return ONLY the files that need to be created or modified inside "updatedFiles" (each with its COMPLETE updated file content — never partial diffs or "// rest of file" placeholders).
2. Preserve working existing functionality unless the user explicitly asks to replace it.
3. Ensure all JavaScript in .js files has zero syntax errors, valid CSS in .css files, valid HTML5 in index.html, and valid JSON in .json files.
4. Never introduce eval(), new Function(), hardcoded secrets, or javascript: URLs.
5. Provide a concise "summary" (under 100 chars for version history) and a helpful "assistantReply" explaining exactly what changed.`;

  const prompt = `APPLICATION: ${input.app.name} (${input.app.description})
${input.targetFilePath ? `USER FOCUSED FILE: ${input.targetFilePath}` : ''}

CURRENT PROJECT FILES:
${fileContext}

USER MODIFICATION / FIX REQUEST:
${input.instruction}

Return the structured JSON with summary, assistantReply, and updatedFiles.`;

  const result = await generateStructuredJson<EditedFilesPayload>({
    systemInstruction,
    prompt,
    responseSchema: EDIT_APP_SCHEMA,
    timeoutMs: 80_000,
  });

  const updatedFiles = (result.updatedFiles || []).map((f) => ({
    path: sanitizeFilePath(f.path),
    language: f.language || inferLanguage(f.path),
    content: f.content || '',
  }));

  if (updatedFiles.length === 0) {
    throw new Error('AI assistant did not return any file modifications. Try a more specific prompt.');
  }

  return {
    summary: result.summary?.trim().slice(0, 120) || 'Applied conversational AI code update',
    assistantReply:
      result.assistantReply?.trim() ||
      `Updated ${updatedFiles.map((f) => f.path).join(', ')}.`,
    updatedFiles,
    deletePaths: Array.isArray(result.deletePaths)
      ? result.deletePaths.map(sanitizeFilePath)
      : undefined,
  };
}

export function inferLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.md')) return 'markdown';
  return 'plaintext';
}

/**
 * Isolated Automated Application Validator (Module 6 & Module 9):
 * NEVER executes untrusted AI-generated code on the Node.js server!
 * Runs real AST/syntax validation via esbuild.transform + structural HTML/JSON/SQL/Security/Responsive checks.
 */
export async function runIsolatedAppTests(
  appId: string,
  files: VibeProjectFile[],
): Promise<VibeTestReport> {
  const started = Date.now();
  const cases: VibeTestCase[] = [];
  const fileMap = new Map(files.map((f) => [f.path, f]));

  // 1. HTML Entrypoint & Asset Link Integrity
  const indexHtml = fileMap.get('index.html');
  if (!indexHtml || !indexHtml.content.trim()) {
    cases.push({
      id: 'html_entrypoint',
      category: 'HTML',
      name: 'HTML Entrypoint (index.html)',
      status: 'failed',
      details: 'Missing required index.html entrypoint file.',
      file: 'index.html',
      suggestedFix: 'Create index.html with valid HTML5 document structure.',
    });
  } else {
    const html = indexHtml.content;
    const hasDoctype = /<!doctype\s+html>/i.test(html);
    const hasTitle = /<title>[^<]+<\/title>/i.test(html);
    const hasBody = /<body[\s>]/i.test(html) && /<\/body>/i.test(html);
    const hasViewport = /name=["']viewport["']/i.test(html);

    cases.push({
      id: 'html_structure',
      category: 'HTML',
      name: 'HTML5 Document Structure',
      status: hasDoctype && hasTitle && hasBody ? 'passed' : 'failed',
      details:
        hasDoctype && hasTitle && hasBody
          ? 'Valid <!DOCTYPE html>, <title>, and balanced <body> tags detected.'
          : 'index.html is missing <!DOCTYPE html>, <title>, or closing </body> tag.',
      file: 'index.html',
      suggestedFix: hasDoctype && hasTitle && hasBody
        ? undefined
        : 'Add <!DOCTYPE html>, a descriptive <title>, and ensure <body>...</body> is closed.',
    });

    cases.push({
      id: 'responsive_viewport',
      category: 'Responsive',
      name: 'Mobile Viewport Meta Tag',
      status: hasViewport ? 'passed' : 'warning',
      details: hasViewport
        ? 'Responsive viewport meta tag configured for mobile & tablet screens.'
        : 'Missing <meta name="viewport" content="width=device-width, initial-scale=1.0">.',
      file: 'index.html',
      suggestedFix: hasViewport
        ? undefined
        : 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> inside <head>.',
    });

    // Verify local script & stylesheet links exist in project files
    const missingRefs: string[] = [];
    for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)) {
      const ref = match[1].trim();
      if (
        !ref ||
        ref.startsWith('http://') ||
        ref.startsWith('https://') ||
        ref.startsWith('#') ||
        ref.startsWith('data:') ||
        ref.startsWith('mailto:')
      ) {
        continue;
      }
      const cleanRef = ref.replace(/^\.?\//, '').split('?')[0];
      if (!fileMap.has(cleanRef)) {
        missingRefs.push(cleanRef);
      }
    }
    cases.push({
      id: 'html_local_assets',
      category: 'HTML',
      name: 'Local Asset Link Integrity',
      status: missingRefs.length === 0 ? 'passed' : 'failed',
      details:
        missingRefs.length === 0
          ? 'All local CSS and JS assets referenced by index.html exist in workspace.'
          : `Referenced local file(s) not found: ${missingRefs.join(', ')}`,
      file: 'index.html',
      suggestedFix:
        missingRefs.length > 0
          ? `Create the missing files (${missingRefs.join(', ')}) or fix their paths in index.html.`
          : undefined,
    });
  }

  // 2. Real JavaScript / TypeScript AST & Syntax Validation via esbuild.transform
  const jsFiles = files.filter((f) => /\.(js|mjs|ts)$/i.test(f.path));
  if (jsFiles.length === 0) {
    cases.push({
      id: 'js_presence',
      category: 'Syntax',
      name: 'Application Script Presence',
      status: 'warning',
      details: 'No JavaScript or TypeScript files found in application.',
    });
  } else {
    for (const jf of jsFiles) {
      try {
        await esbuild.transform(jf.content, {
          loader: jf.path.endsWith('.ts') ? 'ts' : 'js',
          target: 'es2020',
          sourcefile: jf.path,
        });
        cases.push({
          id: `syntax_${jf.path}`,
          category: 'Syntax',
          name: `JS/TS Syntax Check (${jf.path})`,
          status: 'passed',
          details: `esbuild AST parse succeeded cleanly (${jf.content.split('\n').length} lines).`,
          file: jf.path,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        cases.push({
          id: `syntax_${jf.path}`,
          category: 'Syntax',
          name: `JS/TS Syntax Check (${jf.path})`,
          status: 'failed',
          details: msg.slice(0, 320),
          file: jf.path,
          suggestedFix: `Fix the syntax error in ${jf.path}: ${msg.slice(0, 200)}`,
        });
      }
    }
  }

  // 3. Real CSS Validation + Responsive Media Query Check via esbuild.transform
  const cssFiles = files.filter((f) => /\.css$/i.test(f.path));
  let hasMediaQuery = false;
  for (const cf of cssFiles) {
    if (/@media\b/i.test(cf.content)) hasMediaQuery = true;
    try {
      const res = await esbuild.transform(cf.content, {
        loader: 'css',
        sourcefile: cf.path,
      });
      const warnCount = res.warnings.length;
      cases.push({
        id: `css_${cf.path}`,
        category: 'Syntax',
        name: `CSS Validation (${cf.path})`,
        status: warnCount === 0 ? 'passed' : 'warning',
        details:
          warnCount === 0
            ? `Valid CSS parsed by esbuild (${cf.content.split('\n').length} lines).`
            : `CSS parsed with ${warnCount} warning(s): ${res.warnings[0]?.text || ''}`,
        file: cf.path,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      cases.push({
        id: `css_${cf.path}`,
        category: 'Syntax',
        name: `CSS Validation (${cf.path})`,
        status: 'failed',
        details: msg.slice(0, 280),
        file: cf.path,
        suggestedFix: `Fix malformed CSS rule in ${cf.path}.`,
      });
    }
  }

  if (cssFiles.length > 0) {
    cases.push({
      id: 'responsive_css',
      category: 'Responsive',
      name: 'Responsive Layout Breakpoints',
      status: hasMediaQuery ? 'passed' : 'warning',
      details: hasMediaQuery
        ? 'Detected responsive @media breakpoints for mobile/tablet viewports.'
        : 'No @media breakpoints found in CSS; layout may overflow on narrow phones.',
      file: cssFiles[0].path,
      suggestedFix: hasMediaQuery
        ? undefined
        : 'Add @media (max-width: 768px) rules to stack multi-column grids on mobile screens.',
    });
  }

  // 4. JSON File Validation (API Spec, Manifests, Package)
  const jsonFiles = files.filter((f) => /\.json$/i.test(f.path));
  for (const jf of jsonFiles) {
    try {
      JSON.parse(jf.content);
      cases.push({
        id: `json_${jf.path}`,
        category: 'JSON',
        name: `JSON Spec Integrity (${jf.path})`,
        status: 'passed',
        details: 'Valid well-formed JSON document.',
        file: jf.path,
      });
    } catch (err) {
      cases.push({
        id: `json_${jf.path}`,
        category: 'JSON',
        name: `JSON Spec Integrity (${jf.path})`,
        status: 'failed',
        details: err instanceof Error ? err.message : 'Invalid JSON syntax.',
        file: jf.path,
        suggestedFix: `Repair malformed JSON syntax in ${jf.path}.`,
      });
    }
  }

  // 5. SQL Schema Validation
  const sqlFiles = files.filter((f) => /\.sql$/i.test(f.path));
  for (const sf of sqlFiles) {
    const hasCreateTable = /CREATE\s+TABLE/i.test(sf.content);
    const hasDropDb = /DROP\s+DATABASE/i.test(sf.content);
    const openParens = (sf.content.match(/\(/g) || []).length;
    const closeParens = (sf.content.match(/\)/g) || []).length;
    const balanced = openParens === closeParens;

    cases.push({
      id: `sql_${sf.path}`,
      category: 'Database',
      name: `Database Schema Check (${sf.path})`,
      status: hasCreateTable && !hasDropDb && balanced ? 'passed' : 'failed',
      details:
        hasCreateTable && !hasDropDb && balanced
          ? 'Valid CREATE TABLE statements with balanced parentheses and no destructive statements.'
          : !balanced
            ? 'Unbalanced parentheses detected in SQL schema.'
            : hasDropDb
              ? 'Unsafe DROP DATABASE statement detected.'
              : 'No CREATE TABLE definition found in SQL schema.',
      file: sf.path,
      suggestedFix:
        hasCreateTable && !hasDropDb && balanced
          ? undefined
          : `Ensure ${sf.path} contains valid CREATE TABLE definitions with balanced parentheses.`,
    });
  }

  // 6. Static Security Hygiene Audit
  const securityFindings: string[] = [];
  for (const f of files) {
    if (/\b(?:eval|Function)\s*\(/i.test(f.content) && /\.(js|ts|html)$/i.test(f.path)) {
      securityFindings.push(`${f.path}: dynamic eval()/Function() detected`);
    }
    if (/javascript\s*:/i.test(f.content) && /\.(html|js)$/i.test(f.path)) {
      securityFindings.push(`${f.path}: unsafe javascript: URI detected`);
    }
    if (/(?:sk_live_|rzp_live_|AIzaSy[0-9A-Za-z_-]{20})/i.test(f.content)) {
      securityFindings.push(`${f.path}: possible hardcoded live API secret detected`);
    }
  }

  cases.push({
    id: 'security_static_audit',
    category: 'Security',
    name: 'Static Security & Secret Hygiene Audit',
    status: securityFindings.length === 0 ? 'passed' : 'failed',
    details:
      securityFindings.length === 0
        ? 'No eval(), javascript: URIs, or hardcoded live secrets found across workspace files.'
        : securityFindings.join('; '),
    suggestedFix:
      securityFindings.length > 0
        ? 'Remove dynamic eval()/Function(), replace javascript: links with event listeners, and move secrets to backend environment variables.'
        : undefined,
  });

  const passedCount = cases.filter((c) => c.status === 'passed').length;
  const failedCount = cases.filter((c) => c.status === 'failed').length;
  const warningCount = cases.filter((c) => c.status === 'warning').length;
  const status: 'passed' | 'failed' = failedCount === 0 ? 'passed' : 'failed';

  return {
    id: crypto.randomUUID(),
    appId,
    status,
    passedCount,
    failedCount,
    warningCount,
    durationMs: Math.max(1, Date.now() - started),
    cases,
    summary:
      failedCount === 0
        ? `All ${passedCount} automated checks passed (${warningCount} advisory warnings). Ready for sandbox preview & launch.`
        : `${failedCount} critical issue(s) found across ${cases.length} checks. Click Auto-Fix with AI to repair automatically.`,
    createdAt: new Date().toISOString(),
  };
}
