import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { analyzeMemory, buildCurationReport } from '../src/diamon/curator.js';

const FIXTURES = join(import.meta.dirname, 'fixtures');

describe('Memory Curator', () => {
  it('extracts patterns from memory logs', async () => {
    const candidates = await analyzeMemory({
      memoryPath: join(FIXTURES, 'memory-logs'),
      daysSince: 365, // Look far back to catch all fixtures
      minFrequency: 2,
      archiveAfterDays: 365,
    });

    expect(candidates.length).toBeGreaterThan(0);
  });

  it('respects minimum frequency threshold', async () => {
    const candidates = await analyzeMemory({
      memoryPath: join(FIXTURES, 'memory-logs'),
      daysSince: 365,
      minFrequency: 100, // Very high threshold — nothing should match
      archiveAfterDays: 365,
    });

    expect(candidates).toHaveLength(0);
  });

  it('categorizes patterns correctly', async () => {
    const candidates = await analyzeMemory({
      memoryPath: join(FIXTURES, 'memory-logs'),
      daysSince: 365,
      minFrequency: 2,
      archiveAfterDays: 365,
    });

    for (const c of candidates) {
      expect(['value', 'heuristic', 'anti-pattern']).toContain(c.category);
      expect(c.confidence).toBeGreaterThan(0);
      expect(c.confidence).toBeLessThanOrEqual(1);
      expect(c.evidence.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('includes evidence for each pattern', async () => {
    const candidates = await analyzeMemory({
      memoryPath: join(FIXTURES, 'memory-logs'),
      daysSince: 365,
      minFrequency: 2,
      archiveAfterDays: 365,
    });

    for (const c of candidates) {
      expect(c.evidence.length).toBeGreaterThanOrEqual(2);
      for (const ev of c.evidence) {
        expect(ev).toBeTruthy();
      }
    }
  });

  it('returns empty array for nonexistent memory path', async () => {
    const candidates = await analyzeMemory({
      memoryPath: '/nonexistent/path',
      daysSince: 30,
      minFrequency: 3,
      archiveAfterDays: 90,
    });

    expect(candidates).toHaveLength(0);
  });

  it('builds a curation report', () => {
    const start = new Date();
    const candidates = [
      {
        pattern: 'test pattern',
        evidence: ['ev1', 'ev2', 'ev3'],
        confidence: 0.8,
        category: 'value' as const,
        firstObserved: new Date(),
        observations: 3,
      },
    ];

    const report = buildCurationReport(candidates, 5, start);

    expect(report.curationId).toContain('curation');
    expect(report.patternsExtracted).toBe(1);
    expect(report.candidatesProposed).toBe(1);
    expect(report.logsArchived).toBe(5);
    expect(report.durationSeconds).toBeGreaterThanOrEqual(0);
  });
});
