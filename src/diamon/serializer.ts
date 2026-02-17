/**
 * Serialize a DiamonFramework back to DIAMON.md markdown format.
 * Enables round-tripping: parse → modify → serialize without data loss.
 */

import type {
  DiamonFramework,
  DiamonValue,
  DiamonHeuristic,
  DiamonAntiPattern,
  DiamonDomain,
} from './types.js';

/** Serialize a full DiamonFramework to markdown */
export function serializeDiamon(framework: DiamonFramework): string {
  const parts: string[] = ['# DIAMON.md', ''];

  parts.push(serializeMetadata(framework));
  parts.push(serializeCoreValues(framework.coreValues));
  parts.push(serializeEmergingPatterns(framework.emergingPatterns));
  parts.push(serializeHeuristics(framework.decisionHeuristics));
  parts.push(serializeAntiPatterns(framework.antiPatterns));

  if (framework.domains.length > 0) {
    parts.push(serializeDomains(framework.domains));
  }

  for (const section of framework.unknownSections) {
    parts.push(`## ${section.heading}\n\n${section.content}`);
  }

  return parts.join('\n') + '\n';
}

function serializeMetadata(framework: DiamonFramework): string {
  const m = framework.metadata;
  const lines = [
    '## Metadata',
    `version: ${m.version}`,
    `created: ${m.created.toISOString()}`,
    `last_updated: ${m.lastUpdated.toISOString()}`,
    `confidence_decay_rate: ${m.confidenceDecayRate}`,
    `revalidation_threshold: ${m.revalidationThreshold}`,
  ];

  for (const [key, value] of Object.entries(m.extra)) {
    lines.push(`${key}: ${value}`);
  }

  return lines.join('\n') + '\n';
}

function serializeCoreValues(values: DiamonValue[]): string {
  if (values.length === 0) return '## Core Values\n';
  const lines = ['## Core Values', ''];

  for (const v of values) {
    lines.push(`### ${v.name}`);
    lines.push(`- **Statement**: ${v.statement}`);
    lines.push(`- **Validated**: ${v.validated.toISOString()}`);
    lines.push(`- **Observations**: ${v.observations}`);
    lines.push(`- **Confidence**: ${v.confidence}`);
    if (v.context) lines.push(`- **Context**: ${v.context}`);
    if (v.examples.length > 0) {
      lines.push('- **Examples**:');
      for (const ex of v.examples) {
        lines.push(`  - ${ex}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

function serializeEmergingPatterns(patterns: DiamonValue[]): string {
  if (patterns.length === 0) return '## Emerging Patterns\n';
  const lines = ['## Emerging Patterns', ''];

  for (const p of patterns) {
    lines.push(`### ${p.name}`);
    lines.push(`- **Statement**: ${p.statement}`);
    lines.push(`- **First Observed**: ${p.validated.toISOString()}`);
    lines.push(`- **Observations**: ${p.observations}`);
    lines.push(`- **Confidence**: ${p.confidence}`);
    if (p.examples.length > 0) {
      lines.push('- **Supporting Evidence**:');
      for (const ev of p.examples) {
        lines.push(`  - ${ev}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

function serializeHeuristics(heuristics: DiamonHeuristic[]): string {
  if (heuristics.length === 0) return '## Decision Heuristics\n';
  const lines = ['## Decision Heuristics', ''];

  for (const h of heuristics) {
    lines.push(`### ${h.scenario}`);

    if (h.conditions.length > 0) {
      lines.push(`WHEN ${h.conditions[0]}`);
      for (let i = 1; i < h.conditions.length; i++) {
        lines.push(`  AND ${h.conditions[i]}`);
      }
    }
    if (h.action) {
      lines.push(`THEN ${h.action}`);
    }
    for (const u of h.unless) {
      lines.push(`UNLESS ${u}`);
    }

    if (h.examples.length > 0) {
      lines.push('');
      lines.push('**Examples**:');
      for (const ex of h.examples) {
        lines.push(`- ${ex}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

function serializeAntiPatterns(antiPatterns: DiamonAntiPattern[]): string {
  if (antiPatterns.length === 0) return '## Anti-Patterns\n';
  const lines = ['## Anti-Patterns', ''];

  for (const ap of antiPatterns) {
    lines.push(`### ${ap.name}`);
    lines.push(`- **Prohibition**: ${ap.prohibition}`);
    lines.push(`- **Rationale**: ${ap.rationale}`);
    lines.push(`- **Added**: ${ap.added.toISOString()}`);
    lines.push('');
  }

  return lines.join('\n');
}

function serializeDomains(domains: DiamonDomain[]): string {
  const lines = ['## Domain-Specific Frameworks', ''];

  for (const d of domains) {
    lines.push(`### ${d.name}`);
    // Use raw content if available, otherwise serialize sub-structures
    if (d.raw) {
      lines.push(d.raw);
    } else {
      if (d.values.length > 0) {
        for (const v of d.values) {
          lines.push(`- **${v.name}**: ${v.statement} (confidence: ${v.confidence})`);
        }
      }
      if (d.heuristics.length > 0) {
        for (const h of d.heuristics) {
          lines.push(`- ${h.scenario}: ${h.action}`);
        }
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}
