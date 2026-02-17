/**
 * Validation — handles conversational validation of pattern candidates.
 * Generates human-readable prompts and processes user responses.
 */

import type {
  PatternCandidate,
  ValidationPrompt,
  DiamonValue,
  DiamonAntiPattern,
  DiamonHeuristic,
  DiamonFramework,
} from './types.js';
import { serializeDiamon } from './serializer.js';

/**
 * Generate a natural language validation prompt for a pattern candidate.
 * The prompt is designed to be shown to the user in conversation.
 */
export function generateValidationPrompt(
  candidate: PatternCandidate,
): ValidationPrompt {
  const evidenceCount = candidate.evidence.length;
  const categoryLabel = {
    'value': 'a core value',
    'heuristic': 'a decision rule',
    'anti-pattern': 'a hard boundary',
  }[candidate.category];

  let question: string;

  if (candidate.category === 'anti-pattern') {
    question =
      `I've noticed you consistently avoid or prohibit something: "${candidate.pattern}". ` +
      `I've seen this ${evidenceCount} times. ` +
      `Should I treat this as ${categoryLabel} — something that should always be blocked?`;
  } else if (candidate.category === 'heuristic') {
    question =
      `I've observed a recurring decision pattern: "${candidate.pattern}". ` +
      `This has come up ${evidenceCount} times. ` +
      `Should I use this as ${categoryLabel} for similar situations in the future?`;
  } else {
    question =
      `Based on your behavior, it looks like you value: "${candidate.pattern}". ` +
      `I've seen evidence of this ${evidenceCount} times. ` +
      `Should I add this as ${categoryLabel} to your decision framework?`;
  }

  // Show up to 3 most recent examples
  const examples = candidate.evidence.slice(-3);

  return { candidate, question, examples };
}

/**
 * Process a user's response to a validation prompt.
 *
 * @param response - 'yes' to accept, 'no' to reject, 'modify' to incorporate changes
 * @param candidate - The original pattern candidate
 * @param modification - User's modified version (when response is 'modify')
 * @returns The validated item to add to DIAMON.md, or null if rejected
 */
export function processValidation(
  response: 'yes' | 'no' | 'modify',
  candidate: PatternCandidate,
  modification?: string,
): { type: 'value' | 'heuristic' | 'anti-pattern'; item: DiamonValue | DiamonAntiPattern | DiamonHeuristic } | null {
  if (response === 'no') return null;

  const statement = response === 'modify' && modification ? modification : candidate.pattern;
  const now = new Date();

  if (candidate.category === 'anti-pattern') {
    const item: DiamonAntiPattern = {
      name: deriveAntiPatternName(statement),
      prohibition: statement,
      rationale: `Validated from ${candidate.observations} observations`,
      added: now,
    };
    return { type: 'anti-pattern', item };
  }

  if (candidate.category === 'heuristic') {
    const parsed = parseHeuristicStatement(statement);
    const item: DiamonHeuristic = {
      scenario: deriveScenarioName(statement),
      conditions: parsed.conditions,
      action: parsed.action,
      unless: parsed.unless,
      examples: candidate.evidence.slice(-2),
    };
    return { type: 'heuristic', item };
  }

  // Default: core value
  const item: DiamonValue = {
    name: deriveValueName(statement),
    statement,
    validated: now,
    observations: candidate.observations,
    confidence: 0.95, // validated items start at 0.95
    examples: candidate.evidence.slice(-2),
  };
  return { type: 'value', item };
}

/**
 * Add a validated item to a DiamonFramework and return updated markdown.
 */
export function addToFramework(
  framework: DiamonFramework,
  validated: { type: 'value' | 'heuristic' | 'anti-pattern'; item: DiamonValue | DiamonAntiPattern | DiamonHeuristic },
): DiamonFramework {
  const updated = { ...framework, metadata: { ...framework.metadata, lastUpdated: new Date() } };

  switch (validated.type) {
    case 'value':
      updated.coreValues = [...framework.coreValues, validated.item as DiamonValue];
      // Remove from emerging patterns if it was promoted
      updated.emergingPatterns = framework.emergingPatterns.filter(
        (p) => p.statement !== (validated.item as DiamonValue).statement
      );
      break;
    case 'heuristic':
      updated.decisionHeuristics = [...framework.decisionHeuristics, validated.item as DiamonHeuristic];
      break;
    case 'anti-pattern':
      updated.antiPatterns = [...framework.antiPatterns, validated.item as DiamonAntiPattern];
      break;
  }

  return updated;
}

/**
 * Generate the full set of validation prompts for pending candidates.
 * Filters to only high-confidence candidates worth surfacing.
 */
export function generateValidationSession(
  candidates: PatternCandidate[],
  maxPrompts: number = 5,
): ValidationPrompt[] {
  return candidates
    .filter((c) => c.confidence >= 0.6)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, maxPrompts)
    .map(generateValidationPrompt);
}

// ── Internal helpers ────────────────────────────────────────────────

/** Derive a concise name for a value from its statement */
function deriveValueName(statement: string): string {
  // Take first few meaningful words, title-case them
  const words = statement
    .replace(/[^a-zA-Z\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 4);

  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** Derive a name for an anti-pattern */
function deriveAntiPatternName(prohibition: string): string {
  const cleaned = prohibition
    .replace(/^(never|don't|do not|avoid)\s+/i, '')
    .replace(/[^a-zA-Z\s]/g, '')
    .trim();

  const words = cleaned.split(/\s+/).slice(0, 4);
  return 'Never ' + words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

/** Derive a scenario name from a heuristic statement */
function deriveScenarioName(statement: string): string {
  const words = statement
    .replace(/\b(when|if|then|and|or|unless)\b/gi, '')
    .replace(/[^a-zA-Z\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 4);

  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** Parse a natural language heuristic statement into structured parts */
function parseHeuristicStatement(statement: string): {
  conditions: string[];
  action: string;
  unless: string[];
} {
  const conditions: string[] = [];
  let action = '';
  const unless: string[] = [];

  const lines = statement.split(/\n|(?=\bwhen\b|\bthen\b|\bunless\b)/i);

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^when\b/i.test(trimmed)) {
      conditions.push(trimmed.replace(/^when\s+/i, ''));
    } else if (/^and\b/i.test(trimmed)) {
      conditions.push(trimmed.replace(/^and\s+/i, ''));
    } else if (/^then\b/i.test(trimmed)) {
      action = trimmed.replace(/^then\s+/i, '');
    } else if (/^unless\b/i.test(trimmed)) {
      unless.push(trimmed.replace(/^unless\s+/i, ''));
    } else if (!action && trimmed) {
      // If no WHEN/THEN structure, treat whole thing as a condition
      conditions.push(trimmed);
    }
  }

  if (!action && conditions.length > 0) {
    action = conditions.pop()!;
  }

  return { conditions, action, unless };
}
