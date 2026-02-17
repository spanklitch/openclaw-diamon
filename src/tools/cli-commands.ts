/**
 * OpenClaw CLI extensions for the Diamon framework.
 *
 * Commands:
 *   openclaw diamon init       — Initialize DIAMON.md in the workspace
 *   openclaw diamon validate   — Interactive validation session
 *   openclaw diamon curate     — Run memory curation cycle
 *   openclaw diamon export     — Export framework in JSON/YAML
 */

import { readFile, writeFile, mkdir, access, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadDiamon, applyConfidenceDecay, getStaleItems } from '../diamon/loader.js';
import { analyzeMemory, archiveOldLogs, buildCurationReport } from '../diamon/curator.js';
import { generateValidationSession } from '../diamon/validator.js';
import { serializeDiamon } from '../diamon/serializer.js';
import type { DiamonFramework, PatternCandidate } from '../diamon/types.js';

/** Resolve the templates directory relative to this module */
function getTemplatesDir(): string {
  // Works in both CJS (__dirname) and ESM (import.meta.url)
  if (typeof __dirname !== 'undefined') {
    return join(__dirname, '..', 'templates');
  }
  // ESM fallback — resolved at build time by the bundler
  return join(process.cwd(), 'src', 'templates');
}

/**
 * openclaw diamon init
 *
 * Initialize a new DIAMON.md in the workspace. Copies the template
 * and sets initial timestamps.
 */
export async function initDiamon(workspacePath: string): Promise<{
  created: string[];
  message: string;
}> {
  const diamonPath = join(workspacePath, 'DIAMON.md');
  const diamonDir = join(workspacePath, '.diamon');

  // Check if DIAMON.md already exists
  try {
    await access(diamonPath);
    return {
      created: [],
      message: 'DIAMON.md already exists in this workspace. Use `openclaw diamon validate` to review.',
    };
  } catch {
    // File doesn't exist, continue
  }

  // Find template
  const templatePath = join(getTemplatesDir(), 'DIAMON.template.md');
  let template: string;
  try {
    template = await readFile(templatePath, 'utf-8');
  } catch {
    // Fallback: generate minimal template inline
    template = generateMinimalTemplate();
  }

  // Substitute timestamps
  const now = new Date().toISOString();
  const content = template
    .replace(/\{\{CREATED\}\}/g, now)
    .replace(/\{\{UPDATED\}\}/g, now);

  // Write files
  await writeFile(diamonPath, content);
  await mkdir(diamonDir, { recursive: true });

  const created = ['DIAMON.md', '.diamon/'];

  // Copy curator template if available
  const curatorTemplatePath = join(getTemplatesDir(), 'CURATOR.template.md');
  try {
    await access(curatorTemplatePath);
    await copyFile(curatorTemplatePath, join(workspacePath, 'CURATOR.md'));
    created.push('CURATOR.md');
  } catch {
    // No curator template available, skip
  }

  return {
    created,
    message:
      `Diamon framework initialized. Created: ${created.join(', ')}.\n` +
      `Edit DIAMON.md to add your core values and decision rules.\n` +
      `Run \`openclaw diamon validate\` when ready to review.`,
  };
}

/**
 * openclaw diamon validate
 *
 * Run an interactive validation session. Returns prompts for pending
 * pattern candidates that the user should confirm or reject.
 */
export async function runValidation(workspacePath: string): Promise<{
  prompts: Array<{ question: string; examples: string[] }>;
  staleItems: Array<{ name: string; confidence: number }>;
  message: string;
}> {
  // Load pending candidates from curation state
  const statePath = join(workspacePath, '.diamon', 'curation-state.json');
  let candidates: PatternCandidate[] = [];

  try {
    const raw = await readFile(statePath, 'utf-8');
    const state = JSON.parse(raw);
    candidates = state.pendingCandidates ?? [];
  } catch {
    // No pending candidates
  }

  // Also check for stale items in the framework
  let staleItems: Array<{ name: string; confidence: number }> = [];
  try {
    const framework = await loadDiamon(workspacePath);
    const decayed = applyConfidenceDecay(framework);
    staleItems = getStaleItems(decayed).map((s) => ({
      name: s.name,
      confidence: Math.round(s.confidence * 1000) / 1000,
    }));
  } catch {
    // No framework loaded
  }

  if (candidates.length === 0 && staleItems.length === 0) {
    return {
      prompts: [],
      staleItems: [],
      message: 'No patterns to validate and no stale items to review. Your framework is current.',
    };
  }

  const prompts = generateValidationSession(candidates);

  return {
    prompts: prompts.map((p) => ({ question: p.question, examples: p.examples })),
    staleItems,
    message:
      `${prompts.length} pattern(s) ready for validation, ${staleItems.length} stale item(s) need revalidation.\n` +
      `Review each prompt and respond with yes/no/modify.`,
  };
}

/**
 * openclaw diamon curate [--force]
 *
 * Manually trigger a memory curation cycle.
 */
export async function runCuration(
  workspacePath: string,
  force: boolean = false,
): Promise<{
  report: ReturnType<typeof buildCurationReport>;
  candidates: PatternCandidate[];
  message: string;
}> {
  const memoryPath = join(workspacePath, 'memory');

  // Check memory directory exists
  try {
    await access(memoryPath);
  } catch {
    return {
      report: buildCurationReport([], 0, new Date()),
      candidates: [],
      message: 'No memory directory found. Curation requires daily log files in memory/.',
    };
  }

  const startTime = new Date();

  const candidates = await analyzeMemory({
    memoryPath,
    daysSince: 30,
    minFrequency: force ? 2 : 3,
    archiveAfterDays: 90,
  });

  const archived = await archiveOldLogs(memoryPath, 90);
  const report = buildCurationReport(candidates, archived, startTime);

  // Save candidates to state
  const stateDir = join(workspacePath, '.diamon');
  await mkdir(stateDir, { recursive: true });

  const statePath = join(stateDir, 'curation-state.json');
  const state = {
    lastCuration: new Date().toISOString(),
    pendingCandidates: candidates.filter((c) => c.confidence >= 0.7),
  };
  await writeFile(statePath, JSON.stringify(state, null, 2));

  // Append to log
  const logPath = join(stateDir, 'curation-log.jsonl');
  const logLine = JSON.stringify(report) + '\n';
  try {
    const existing = await readFile(logPath, 'utf-8');
    await writeFile(logPath, existing + logLine);
  } catch {
    await writeFile(logPath, logLine);
  }

  return {
    report,
    candidates,
    message:
      `Curation complete in ${report.durationSeconds}s.\n` +
      `Patterns extracted: ${report.patternsExtracted}\n` +
      `Candidates for validation: ${report.candidatesProposed}\n` +
      `Logs archived: ${report.logsArchived}`,
  };
}

/**
 * openclaw diamon export [--format json|yaml|markdown]
 *
 * Export the framework in a portable format.
 */
export async function exportDiamon(
  workspacePath: string,
  format: 'json' | 'yaml' | 'markdown' = 'json',
): Promise<{ content: string; format: string }> {
  const framework = await loadDiamon(workspacePath);
  const decayed = applyConfidenceDecay(framework);

  switch (format) {
    case 'markdown':
      return { content: serializeDiamon(decayed), format: 'markdown' };

    case 'yaml':
      // Simple YAML serialization (no external deps)
      return { content: toSimpleYaml(decayed), format: 'yaml' };

    case 'json':
    default:
      return { content: JSON.stringify(decayed, dateReplacer, 2), format: 'json' };
  }
}

// ── Internal helpers ────────────────────────────────────────────────

function generateMinimalTemplate(): string {
  return `# DIAMON.md

## Metadata
version: 1.0
created: {{CREATED}}
last_updated: {{UPDATED}}
confidence_decay_rate: 0.01
revalidation_threshold: 0.7

## Core Values
<!-- Add your validated principles here -->

## Emerging Patterns
<!-- Patterns observed from your behavior, pending validation -->

## Decision Heuristics
<!-- WHEN/THEN/UNLESS rules for recurring decisions -->

## Anti-Patterns
<!-- Explicit prohibitions — things that should never happen -->

## Domain-Specific Frameworks
<!-- Optional: specialized rules for specific contexts -->
`;
}

function dateReplacer(_key: string, value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  return value;
}

function toSimpleYaml(obj: unknown, indent: number = 0): string {
  const pad = '  '.repeat(indent);

  if (obj === null || obj === undefined) return `${pad}null\n`;
  if (typeof obj === 'string') return `${pad}"${obj}"\n`;
  if (typeof obj === 'number' || typeof obj === 'boolean') return `${pad}${obj}\n`;
  if (obj instanceof Date) return `${pad}"${obj.toISOString()}"\n`;

  if (Array.isArray(obj)) {
    if (obj.length === 0) return `${pad}[]\n`;
    return obj.map((item) => {
      if (typeof item === 'object' && item !== null) {
        return `${pad}-\n${toSimpleYaml(item, indent + 1)}`;
      }
      return `${pad}- ${typeof item === 'string' ? `"${item}"` : item}\n`;
    }).join('');
  }

  if (typeof obj === 'object') {
    const entries = Object.entries(obj as Record<string, unknown>);
    if (entries.length === 0) return `${pad}{}\n`;
    return entries.map(([key, val]) => {
      if (typeof val === 'object' && val !== null && !(val instanceof Date)) {
        return `${pad}${key}:\n${toSimpleYaml(val, indent + 1)}`;
      }
      const valStr = val instanceof Date
        ? `"${val.toISOString()}"`
        : typeof val === 'string'
          ? `"${val}"`
          : String(val);
      return `${pad}${key}: ${valStr}\n`;
    }).join('');
  }

  return `${pad}${String(obj)}\n`;
}
