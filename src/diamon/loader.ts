/**
 * Loads and parses DIAMON.md into a structured DiamonFramework.
 * Platform-agnostic — depends only on Node fs and string parsing.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  DiamonFramework,
  DiamonMetadata,
  DiamonValue,
  DiamonHeuristic,
  DiamonAntiPattern,
  DiamonDomain,
} from './types.js';

const DEFAULT_DECAY_RATE = 0.01;
const DEFAULT_REVALIDATION_THRESHOLD = 0.7;

/** Search order for DIAMON.md */
function resolvePaths(workspacePath?: string): string[] {
  const paths: string[] = [];
  if (workspacePath) paths.push(join(workspacePath, 'DIAMON.md'));
  if (process.env.DIAMON_PATH) paths.push(process.env.DIAMON_PATH);
  const home = process.env.HOME ?? process.env.USERPROFILE ?? '';
  if (home) paths.push(join(home, '.config', 'diamon', 'DIAMON.md'));
  return paths;
}

/** Try to load DIAMON.md from the standard search paths */
export async function loadDiamon(workspacePath?: string): Promise<DiamonFramework> {
  const paths = resolvePaths(workspacePath);
  let raw: string | undefined;

  for (const p of paths) {
    try {
      raw = await readFile(p, 'utf-8');
      break;
    } catch {
      // not found at this path, try next
    }
  }

  if (!raw) {
    throw new Error(
      `DIAMON.md not found. Searched: ${paths.join(', ')}`
    );
  }

  return parseDiamon(raw);
}

/** Parse raw markdown into a DiamonFramework */
export function parseDiamon(raw: string): DiamonFramework {
  const sections = splitSections(raw);

  const metadata = parseMetadata(sections.get('Metadata') ?? '');
  const coreValues = parseValues(sections.get('Core Values') ?? '');
  const emergingPatterns = parseValues(sections.get('Emerging Patterns') ?? '');
  const decisionHeuristics = parseHeuristics(sections.get('Decision Heuristics') ?? '');
  const antiPatterns = parseAntiPatterns(sections.get('Anti-Patterns') ?? '');
  const domains = parseDomains(sections);

  const knownHeadings = new Set([
    'Metadata',
    'Core Values',
    'Emerging Patterns',
    'Decision Heuristics',
    'Anti-Patterns',
    'Domain-Specific Frameworks',
  ]);

  const unknownSections: Array<{ heading: string; content: string }> = [];
  for (const [heading, content] of sections) {
    if (!knownHeadings.has(heading) && !heading.startsWith('Domain:')) {
      unknownSections.push({ heading, content });
    }
  }

  return {
    metadata,
    coreValues,
    emergingPatterns,
    decisionHeuristics,
    antiPatterns,
    domains,
    unknownSections,
  };
}

/** Apply time-based confidence decay to all values and patterns */
export function applyConfidenceDecay(framework: DiamonFramework): DiamonFramework {
  const now = new Date();
  const rate = framework.metadata.confidenceDecayRate;

  function decayValue(v: DiamonValue): DiamonValue {
    const weeks = (now.getTime() - v.validated.getTime()) / (7 * 24 * 60 * 60 * 1000);
    const decayed = Math.max(0, v.confidence - weeks * rate);
    return { ...v, confidence: Math.round(decayed * 1000) / 1000 };
  }

  return {
    ...framework,
    coreValues: framework.coreValues.map(decayValue),
    emergingPatterns: framework.emergingPatterns.map(decayValue),
    // Anti-patterns never decay
  };
}

/** Get items that have fallen below the revalidation threshold */
export function getStaleItems(framework: DiamonFramework): DiamonValue[] {
  const threshold = framework.metadata.revalidationThreshold;
  const all = [...framework.coreValues, ...framework.emergingPatterns];
  return all.filter((v) => v.confidence < threshold);
}

// ── Internal parsing helpers ────────────────────────────────────────

/** Split markdown into h2 sections */
function splitSections(raw: string): Map<string, string> {
  const sections = new Map<string, string>();
  const lines = raw.split('\n');
  let currentHeading = '';
  let currentContent: string[] = [];

  for (const line of lines) {
    const h2Match = line.match(/^## (.+)$/);
    if (h2Match) {
      if (currentHeading) {
        sections.set(currentHeading, currentContent.join('\n').trim());
      }
      currentHeading = h2Match[1].trim();
      currentContent = [];
    } else {
      currentContent.push(line);
    }
  }

  if (currentHeading) {
    sections.set(currentHeading, currentContent.join('\n').trim());
  }

  return sections;
}

/** Parse the Metadata section */
function parseMetadata(raw: string): DiamonMetadata {
  const fields = parseKeyValueLines(raw);
  return {
    version: fields.get('version') ?? '1.0',
    created: parseDate(fields.get('created')),
    lastUpdated: parseDate(fields.get('last_updated')),
    confidenceDecayRate: parseFloat(fields.get('confidence_decay_rate') ?? String(DEFAULT_DECAY_RATE)),
    revalidationThreshold: parseFloat(fields.get('revalidation_threshold') ?? String(DEFAULT_REVALIDATION_THRESHOLD)),
    extra: Object.fromEntries(
      [...fields.entries()].filter(
        ([k]) => !['version', 'created', 'last_updated', 'confidence_decay_rate', 'revalidation_threshold'].includes(k)
      )
    ),
  };
}

/** Parse a section containing h3-delimited value/pattern entries */
function parseValues(raw: string): DiamonValue[] {
  if (!raw) return [];
  const entries = splitH3(raw);
  return entries.map(({ name, content }) => {
    const fields = parseBoldFields(content);
    return {
      name,
      statement: fields.get('Statement') ?? '',
      validated: parseDate(fields.get('Validated')),
      observations: parseInt(fields.get('Observations') ?? '0', 10),
      confidence: parseFloat(fields.get('Confidence') ?? '0.5'),
      context: fields.get('Context'),
      examples: parseListItems(fields.get('Examples') ?? fields.get('Supporting Evidence') ?? ''),
    };
  });
}

/** Parse decision heuristics section */
function parseHeuristics(raw: string): DiamonHeuristic[] {
  if (!raw) return [];
  const entries = splitH3(raw);
  return entries.map(({ name, content }) => {
    const conditions: string[] = [];
    let action = '';
    const unless: string[] = [];
    const examples: string[] = [];

    let inExamples = false;
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (trimmed.startsWith('WHEN ')) {
        conditions.push(trimmed.slice(5));
      } else if (trimmed.startsWith('AND ')) {
        conditions.push(trimmed.slice(4));
      } else if (trimmed.startsWith('THEN ')) {
        action = trimmed.slice(5);
      } else if (trimmed.startsWith('UNLESS ')) {
        unless.push(trimmed.slice(7));
      } else if (trimmed.startsWith('**Examples**')) {
        inExamples = true;
      } else if (inExamples && trimmed.startsWith('- ')) {
        examples.push(trimmed.slice(2));
      }
    }

    return { scenario: name, conditions, action, unless, examples };
  });
}

/** Parse anti-patterns section */
function parseAntiPatterns(raw: string): DiamonAntiPattern[] {
  if (!raw) return [];
  const entries = splitH3(raw);
  return entries.map(({ name, content }) => {
    const fields = parseBoldFields(content);
    return {
      name,
      prohibition: fields.get('Prohibition') ?? '',
      rationale: fields.get('Rationale') ?? '',
      added: parseDate(fields.get('Added')),
    };
  });
}

/** Parse domain-specific frameworks from within the Domain-Specific Frameworks section */
function parseDomains(sections: Map<string, string>): DiamonDomain[] {
  const domainSection = sections.get('Domain-Specific Frameworks');
  if (!domainSection) return [];

  const entries = splitH3(domainSection);
  return entries.map(({ name, content }) => ({
    name,
    values: parseValues(content),
    heuristics: parseHeuristics(content),
    antiPatterns: parseAntiPatterns(content),
    raw: content,
  }));
}

// ── Utility functions ───────────────────────────────────────────────

function splitH3(raw: string): Array<{ name: string; content: string }> {
  const entries: Array<{ name: string; content: string }> = [];
  const lines = raw.split('\n');
  let currentName = '';
  let currentLines: string[] = [];

  for (const line of lines) {
    const h3Match = line.match(/^### (.+)$/);
    if (h3Match) {
      if (currentName) {
        entries.push({ name: currentName, content: currentLines.join('\n').trim() });
      }
      currentName = h3Match[1].trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }

  if (currentName) {
    entries.push({ name: currentName, content: currentLines.join('\n').trim() });
  }

  return entries;
}

function parseKeyValueLines(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of raw.split('\n')) {
    const match = line.match(/^(\w[\w_]*):\s*(.+)$/);
    if (match) {
      map.set(match[1], match[2].trim());
    }
  }
  return map;
}

function parseBoldFields(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  const lines = raw.split('\n');
  let currentKey = '';
  let currentValue: string[] = [];

  for (const line of lines) {
    const boldMatch = line.match(/^-\s+\*\*(.+?)\*\*:\s*(.*)$/);
    if (boldMatch) {
      if (currentKey) {
        map.set(currentKey, currentValue.join('\n').trim());
      }
      currentKey = boldMatch[1];
      currentValue = [boldMatch[2]];
    } else if (currentKey && line.match(/^\s+-\s+/)) {
      currentValue.push(line);
    }
  }

  if (currentKey) {
    map.set(currentKey, currentValue.join('\n').trim());
  }

  return map;
}

function parseListItems(raw: string): string[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2));
}

function parseDate(value: string | undefined): Date {
  if (!value) return new Date(0);
  const d = new Date(value);
  return isNaN(d.getTime()) ? new Date(0) : d;
}
