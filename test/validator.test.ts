import { describe, it, expect } from 'vitest';
import {
  generateValidationPrompt,
  processValidation,
  generateValidationSession,
} from '../src/diamon/validator.js';
import type { PatternCandidate } from '../src/diamon/types.js';

function makeCandidate(overrides: Partial<PatternCandidate> = {}): PatternCandidate {
  return {
    pattern: 'user prefers concise responses',
    evidence: [
      '2026-02-01: "too verbose"',
      '2026-02-05: "shorter please"',
      '2026-02-10: rejected long explanation',
    ],
    confidence: 0.8,
    category: 'value',
    firstObserved: new Date('2026-02-01'),
    observations: 3,
    ...overrides,
  };
}

describe('Validation Prompt Generation', () => {
  it('generates a prompt for a value candidate', () => {
    const candidate = makeCandidate();
    const prompt = generateValidationPrompt(candidate);

    expect(prompt.question).toContain('value');
    expect(prompt.question).toContain('3 times');
    expect(prompt.examples).toHaveLength(3);
  });

  it('generates a prompt for an anti-pattern candidate', () => {
    const candidate = makeCandidate({
      category: 'anti-pattern',
      pattern: 'never push code without review',
    });
    const prompt = generateValidationPrompt(candidate);

    expect(prompt.question).toContain('avoid or prohibit');
    expect(prompt.question).toContain('hard boundary');
  });

  it('generates a prompt for a heuristic candidate', () => {
    const candidate = makeCandidate({
      category: 'heuristic',
      pattern: 'when email is urgent then draft a reply',
    });
    const prompt = generateValidationPrompt(candidate);

    expect(prompt.question).toContain('decision pattern');
    expect(prompt.question).toContain('decision rule');
  });

  it('limits examples to 3 most recent', () => {
    const candidate = makeCandidate({
      evidence: [
        'ev1', 'ev2', 'ev3', 'ev4', 'ev5',
      ],
    });
    const prompt = generateValidationPrompt(candidate);

    expect(prompt.examples).toHaveLength(3);
    expect(prompt.examples[0]).toBe('ev3'); // last 3
    expect(prompt.examples[2]).toBe('ev5');
  });
});

describe('Validation Processing', () => {
  it('promotes to value on "yes"', () => {
    const candidate = makeCandidate();
    const result = processValidation('yes', candidate);

    expect(result).not.toBeNull();
    expect(result!.type).toBe('value');
    expect((result!.item as any).confidence).toBe(0.95);
  });

  it('returns null on "no"', () => {
    const candidate = makeCandidate();
    const result = processValidation('no', candidate);

    expect(result).toBeNull();
  });

  it('uses modification on "modify"', () => {
    const candidate = makeCandidate();
    const result = processValidation('modify', candidate, 'I prefer brief, actionable responses');

    expect(result).not.toBeNull();
    expect((result!.item as any).statement).toBe('I prefer brief, actionable responses');
  });

  it('creates anti-pattern on "yes" for anti-pattern candidate', () => {
    const candidate = makeCandidate({ category: 'anti-pattern', pattern: 'never push without review' });
    const result = processValidation('yes', candidate);

    expect(result).not.toBeNull();
    expect(result!.type).toBe('anti-pattern');
    expect((result!.item as any).prohibition).toBe('never push without review');
  });

  it('creates heuristic on "yes" for heuristic candidate', () => {
    const candidate = makeCandidate({
      category: 'heuristic',
      pattern: 'when email is urgent then draft reply',
    });
    const result = processValidation('yes', candidate);

    expect(result).not.toBeNull();
    expect(result!.type).toBe('heuristic');
  });
});

describe('Validation Session', () => {
  it('generates up to maxPrompts prompts', () => {
    const candidates = Array.from({ length: 10 }, (_, i) =>
      makeCandidate({ pattern: `pattern ${i}`, confidence: 0.6 + i * 0.03 })
    );

    const session = generateValidationSession(candidates, 3);
    expect(session).toHaveLength(3);
  });

  it('filters out low-confidence candidates', () => {
    const candidates = [
      makeCandidate({ confidence: 0.3 }),
      makeCandidate({ confidence: 0.8 }),
    ];

    const session = generateValidationSession(candidates);
    expect(session).toHaveLength(1);
    expect(session[0].candidate.confidence).toBe(0.8);
  });

  it('sorts by confidence descending', () => {
    const candidates = [
      makeCandidate({ pattern: 'low', confidence: 0.65 }),
      makeCandidate({ pattern: 'high', confidence: 0.9 }),
      makeCandidate({ pattern: 'mid', confidence: 0.75 }),
    ];

    const session = generateValidationSession(candidates);
    expect(session[0].candidate.confidence).toBe(0.9);
    expect(session[1].candidate.confidence).toBe(0.75);
    expect(session[2].candidate.confidence).toBe(0.65);
  });
});
