import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseDiamon, applyConfidenceDecay, getStaleItems } from '../src/diamon/loader.js';
import { shouldActAutonomously } from '../src/diamon/decision.js';
import { serializeDiamon } from '../src/diamon/serializer.js';
import type { ActionProposal, DiamonFramework } from '../src/diamon/types.js';

const FIXTURES = join(import.meta.dirname, 'fixtures');

async function loadFixture(name: string): Promise<string> {
  return readFile(join(FIXTURES, name), 'utf-8');
}

describe('DIAMON.md Parser', () => {
  it('parses a valid DIAMON.md file', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);

    expect(framework.metadata.version).toBe('1.0');
    expect(framework.metadata.confidenceDecayRate).toBe(0.01);
    expect(framework.metadata.revalidationThreshold).toBe(0.7);
  });

  it('parses core values', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);

    expect(framework.coreValues).toHaveLength(2);
    expect(framework.coreValues[0].name).toBe('Transparency Over Surprise');
    expect(framework.coreValues[0].confidence).toBe(0.95);
    expect(framework.coreValues[0].observations).toBe(12);
    expect(framework.coreValues[0].examples).toHaveLength(2);
  });

  it('parses emerging patterns', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);

    expect(framework.emergingPatterns).toHaveLength(1);
    expect(framework.emergingPatterns[0].name).toBe('Prefers Concise Responses');
    expect(framework.emergingPatterns[0].confidence).toBe(0.75);
  });

  it('parses decision heuristics', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);

    expect(framework.decisionHeuristics).toHaveLength(2);

    const email = framework.decisionHeuristics[0];
    expect(email.scenario).toBe('Email Management');
    expect(email.conditions.length).toBeGreaterThan(0);
    expect(email.action).toBeTruthy();
    expect(email.unless.length).toBeGreaterThan(0);
  });

  it('parses anti-patterns', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);

    expect(framework.antiPatterns).toHaveLength(2);
    expect(framework.antiPatterns[0].name).toBe('Never Send Without Review');
    expect(framework.antiPatterns[0].prohibition).toContain('send');
  });

  it('parses a minimal DIAMON.md', async () => {
    const raw = await loadFixture('minimal-diamon.md');
    const framework = parseDiamon(raw);

    expect(framework.metadata.version).toBe('1.0');
    expect(framework.coreValues).toHaveLength(0);
    expect(framework.emergingPatterns).toHaveLength(0);
    expect(framework.decisionHeuristics).toHaveLength(0);
    expect(framework.antiPatterns).toHaveLength(0);
  });

  it('uses default decay rate when not specified', async () => {
    const raw = await loadFixture('minimal-diamon.md');
    const framework = parseDiamon(raw);

    expect(framework.metadata.confidenceDecayRate).toBe(0.01);
    expect(framework.metadata.revalidationThreshold).toBe(0.7);
  });

  it('preserves unknown sections', async () => {
    const raw = `# DIAMON.md

## Metadata
version: 1.0
created: 2026-01-01T00:00:00Z
last_updated: 2026-01-01T00:00:00Z

## Core Values

## Custom: My Special Section
some content here
`;
    const framework = parseDiamon(raw);
    expect(framework.unknownSections).toHaveLength(1);
    expect(framework.unknownSections[0].heading).toBe('Custom: My Special Section');
  });
});

describe('Confidence Decay', () => {
  it('reduces confidence over time', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);

    // Set validated date to 10 weeks ago
    const tenWeeksAgo = new Date();
    tenWeeksAgo.setDate(tenWeeksAgo.getDate() - 70);
    framework.coreValues[0].validated = tenWeeksAgo;
    framework.coreValues[0].confidence = 0.95;

    const decayed = applyConfidenceDecay(framework);

    // 10 weeks * 0.01 = 0.10 decay
    expect(decayed.coreValues[0].confidence).toBeCloseTo(0.85, 1);
  });

  it('never decays below zero', () => {
    const framework: DiamonFramework = {
      metadata: {
        version: '1.0',
        created: new Date(),
        lastUpdated: new Date(),
        confidenceDecayRate: 0.1,
        revalidationThreshold: 0.7,
        extra: {},
      },
      coreValues: [{
        name: 'Old Value',
        statement: 'Some old principle',
        validated: new Date('2020-01-01'),
        observations: 5,
        confidence: 0.5,
        examples: [],
      }],
      emergingPatterns: [],
      decisionHeuristics: [],
      antiPatterns: [],
      domains: [],
      unknownSections: [],
    };

    const decayed = applyConfidenceDecay(framework);
    expect(decayed.coreValues[0].confidence).toBe(0);
  });

  it('identifies stale items', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);

    // Make one value stale
    const longAgo = new Date();
    longAgo.setDate(longAgo.getDate() - 200);
    framework.coreValues[0].validated = longAgo;
    framework.coreValues[0].confidence = 0.95;

    const decayed = applyConfidenceDecay(framework);
    const stale = getStaleItems(decayed);

    expect(stale.length).toBeGreaterThan(0);
    expect(stale[0].name).toBe('Transparency Over Surprise');
  });
});

describe('Decision Checkpoint', () => {
  let framework: DiamonFramework;

  const loadFramework = async () => {
    const raw = await loadFixture('valid-diamon.md');
    return parseDiamon(raw);
  };

  it('blocks actions matching anti-patterns', async () => {
    framework = await loadFramework();

    const action: ActionProposal = {
      type: 'communication',
      description: 'Send an email to the client with project update',
      risk: 'medium',
      reversible: false,
      affectsOthers: true,
    };

    const result = shouldActAutonomously(action, framework);

    expect(result.shouldAct).toBe(false);
    expect(result.confidence).toBe(1.0);
    expect(result.reasoning).toContain('anti-pattern');
  });

  it('blocks actions matching code commit anti-pattern', async () => {
    framework = await loadFramework();

    const action: ActionProposal = {
      type: 'git',
      description: 'Push code changes to main branch',
      risk: 'high',
      reversible: false,
      affectsOthers: true,
    };

    const result = shouldActAutonomously(action, framework);

    expect(result.shouldAct).toBe(false);
    expect(result.reasoning).toContain('anti-pattern');
  });

  it('defaults to asking when no framework matches', async () => {
    framework = await loadFramework();

    const action: ActionProposal = {
      type: 'unknown',
      description: 'Do something completely novel and unrelated',
      risk: 'low',
      reversible: true,
      affectsOthers: false,
    };

    const result = shouldActAutonomously(action, framework);

    expect(result.shouldAct).toBe(false);
    expect(result.reasoning).toContain('No validated framework');
  });

  it('defaults to asking for high-risk unmatched actions', async () => {
    framework = await loadFramework();

    const action: ActionProposal = {
      type: 'financial',
      description: 'Transfer funds to external account',
      risk: 'high',
      reversible: false,
      affectsOthers: true,
    };

    const result = shouldActAutonomously(action, framework);

    expect(result.shouldAct).toBe(false);
  });
});

describe('Serializer (Round-Trip)', () => {
  it('round-trips a parsed framework back to markdown', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);
    const serialized = serializeDiamon(framework);
    const reparsed = parseDiamon(serialized);

    expect(reparsed.metadata.version).toBe(framework.metadata.version);
    expect(reparsed.coreValues).toHaveLength(framework.coreValues.length);
    expect(reparsed.antiPatterns).toHaveLength(framework.antiPatterns.length);
    expect(reparsed.decisionHeuristics).toHaveLength(framework.decisionHeuristics.length);
  });

  it('preserves core value data through round-trip', async () => {
    const raw = await loadFixture('valid-diamon.md');
    const framework = parseDiamon(raw);
    const serialized = serializeDiamon(framework);
    const reparsed = parseDiamon(serialized);

    expect(reparsed.coreValues[0].name).toBe('Transparency Over Surprise');
    expect(reparsed.coreValues[0].confidence).toBe(0.95);
    expect(reparsed.coreValues[0].observations).toBe(12);
  });

  it('serializes a minimal framework', async () => {
    const raw = await loadFixture('minimal-diamon.md');
    const framework = parseDiamon(raw);
    const serialized = serializeDiamon(framework);

    expect(serialized).toContain('# DIAMON.md');
    expect(serialized).toContain('## Metadata');
    expect(serialized).toContain('## Core Values');
    expect(serialized).toContain('## Anti-Patterns');
  });
});
