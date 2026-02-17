/**
 * Memory curation — analyzes memory files and extracts patterns for Diamon.
 * Platform-agnostic core logic; platform-specific scheduling handled by hooks.
 */

import { readFile, readdir, stat, mkdir, rename } from 'node:fs/promises';
import { join, basename } from 'node:path';
import type { PatternCandidate, CurationReport } from './types.js';

/** Configuration for curation behavior */
export interface CurationConfig {
  /** Path to memory directory containing daily logs */
  memoryPath: string;
  /** Only analyze logs from the last N days */
  daysSince: number;
  /** Minimum pattern frequency to consider */
  minFrequency: number;
  /** Archive logs older than N days (after pattern extraction) */
  archiveAfterDays: number;
}

const DEFAULT_CONFIG: Partial<CurationConfig> = {
  daysSince: 30,
  minFrequency: 3,
  archiveAfterDays: 90,
};

/**
 * Analyze memory files and extract behavioral patterns.
 *
 * This function performs the pattern recognition phase of curation:
 * - Reads daily log files from the memory directory
 * - Extracts repeated decisions, feedback patterns, value signals
 * - Returns candidates with frequency counts and evidence
 *
 * Note: In a full implementation, this would delegate to the host LLM
 * for semantic pattern extraction. This version uses rule-based heuristics.
 */
export async function analyzeMemory(
  config: CurationConfig,
): Promise<PatternCandidate[]> {
  const opts = { ...DEFAULT_CONFIG, ...config };
  const logs = await loadRecentLogs(opts.memoryPath, opts.daysSince!);

  if (logs.length === 0) return [];

  const patterns = new Map<string, { evidence: string[]; firstSeen: Date }>();

  for (const log of logs) {
    const signals = extractSignals(log.content);
    for (const signal of signals) {
      const key = normalizeSignal(signal.text);
      const existing = patterns.get(key);
      if (existing) {
        existing.evidence.push(`${log.date}: ${signal.text}`);
      } else {
        patterns.set(key, {
          evidence: [`${log.date}: ${signal.text}`],
          firstSeen: new Date(log.date),
        });
      }
    }
  }

  const candidates: PatternCandidate[] = [];
  for (const [pattern, data] of patterns) {
    if (data.evidence.length >= opts.minFrequency!) {
      candidates.push({
        pattern,
        evidence: data.evidence,
        confidence: Math.min(0.9, data.evidence.length / (logs.length * 0.5)),
        category: categorizePattern(pattern),
        firstObserved: data.firstSeen,
        observations: data.evidence.length,
      });
    }
  }

  return candidates.sort((a, b) => b.confidence - a.confidence);
}

/**
 * Archive old logs after patterns have been extracted.
 * Moves files to memory/archive/ to reduce clutter while preserving history.
 */
export async function archiveOldLogs(
  memoryPath: string,
  archiveAfterDays: number,
): Promise<number> {
  const archivePath = join(memoryPath, 'archive');
  await mkdir(archivePath, { recursive: true });

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - archiveAfterDays);

  const files = await readdir(memoryPath);
  let archived = 0;

  for (const file of files) {
    const dateMatch = file.match(/^(\d{4}-\d{2}-\d{2})\.md$/);
    if (!dateMatch) continue;

    const fileDate = new Date(dateMatch[1]);
    if (fileDate < cutoff) {
      const src = join(memoryPath, file);
      const dest = join(archivePath, file);
      await rename(src, dest);
      archived++;
    }
  }

  return archived;
}

/**
 * Generate a curation report summarizing what happened.
 */
export function buildCurationReport(
  candidates: PatternCandidate[],
  archivedCount: number,
  startTime: Date,
): CurationReport {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];

  return {
    curationId: `${dateStr}-curation`,
    timestamp: now,
    durationSeconds: Math.round((now.getTime() - startTime.getTime()) / 1000),
    patternsExtracted: candidates.length,
    memoryCompressedMb: 0, // calculated by caller if needed
    candidatesProposed: candidates.filter((c) => c.confidence >= 0.7).length,
    logsArchived: archivedCount,
  };
}

// ── Internal helpers ────────────────────────────────────────────────

interface LogFile {
  date: string;
  content: string;
}

async function loadRecentLogs(memoryPath: string, daysSince: number): Promise<LogFile[]> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysSince);

  let files: string[];
  try {
    files = await readdir(memoryPath);
  } catch {
    return [];
  }

  const logs: LogFile[] = [];
  for (const file of files) {
    const dateMatch = file.match(/^(\d{4}-\d{2}-\d{2})\.md$/);
    if (!dateMatch) continue;

    const fileDate = new Date(dateMatch[1]);
    if (fileDate < cutoff) continue;

    const filePath = join(memoryPath, file);
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) continue;

    const content = await readFile(filePath, 'utf-8');
    logs.push({ date: dateMatch[1], content });
  }

  return logs.sort((a, b) => a.date.localeCompare(b.date));
}

interface Signal {
  text: string;
  type: 'preference' | 'decision' | 'feedback' | 'value';
}

/**
 * Extract behavioral signals from log content.
 * Looks for patterns like "I prefer...", "Always...", "Never...",
 * decision descriptions, and feedback patterns.
 */
function extractSignals(content: string): Signal[] {
  const signals: Signal[] = [];
  const lines = content.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();

    // Preference signals
    if (/\b(prefer|always|like to|want to|rather)\b/i.test(trimmed)) {
      signals.push({ text: trimmed, type: 'preference' });
    }
    // Anti-preference signals
    if (/\b(never|don't like|avoid|hate|refuse)\b/i.test(trimmed)) {
      signals.push({ text: trimmed, type: 'value' });
    }
    // Decision signals
    if (/\b(decided|chose|picked|selected|went with)\b/i.test(trimmed)) {
      signals.push({ text: trimmed, type: 'decision' });
    }
    // Feedback signals
    if (/\b(too (verbose|long|short|complex)|good|bad|wrong|right|correct)\b/i.test(trimmed)) {
      signals.push({ text: trimmed, type: 'feedback' });
    }
  }

  return signals;
}

/** Normalize a signal for deduplication (rough grouping) */
function normalizeSignal(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

/** Categorize a pattern based on its language */
function categorizePattern(pattern: string): 'value' | 'heuristic' | 'anti-pattern' {
  if (/\b(never|dont|refuse|avoid)\b/.test(pattern)) return 'anti-pattern';
  if (/\b(when|if|then|unless)\b/.test(pattern)) return 'heuristic';
  return 'value';
}
