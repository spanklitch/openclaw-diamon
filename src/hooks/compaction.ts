/**
 * OpenClaw hook: trigger memory curation after conversation compaction.
 *
 * When OpenClaw compacts conversation history, this is a natural opportunity
 * to run a curation cycle — extracting patterns from accumulated memory
 * before the raw data ages out.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { analyzeMemory, archiveOldLogs, buildCurationReport } from '../diamon/curator.js';
import type { CurationConfig } from '../diamon/curator.js';
import type { PatternCandidate } from '../diamon/types.js';

const MIN_DAYS_BETWEEN_CURATIONS = 7;
const STATE_FILE = '.diamon/curation-state.json';

interface CurationState {
  lastCuration: string; // ISO timestamp
  pendingCandidates: PatternCandidate[];
}

export interface CompactionContext {
  workspace: {
    root: string;
  };
  session: {
    id: string;
    notify(message: string): void;
  };
}

export const compactionHook = {
  name: 'diamon-curation',
  event: 'after_compaction' as const,

  async handler(ctx: CompactionContext): Promise<void> {
    const stateDir = join(ctx.workspace.root, '.diamon');
    const statePath = join(ctx.workspace.root, STATE_FILE);

    // Load previous state
    let state: CurationState;
    try {
      const raw = await readFile(statePath, 'utf-8');
      state = JSON.parse(raw);
    } catch {
      state = { lastCuration: new Date(0).toISOString(), pendingCandidates: [] };
    }

    // Check if enough time has passed
    const lastCuration = new Date(state.lastCuration);
    const daysSince = (Date.now() - lastCuration.getTime()) / (1000 * 60 * 60 * 24);

    if (daysSince < MIN_DAYS_BETWEEN_CURATIONS) {
      return; // Too soon for another curation
    }

    // Run curation
    const startTime = new Date();
    const memoryPath = join(ctx.workspace.root, 'memory');

    const config: CurationConfig = {
      memoryPath,
      daysSince: 30,
      minFrequency: 3,
      archiveAfterDays: 90,
    };

    const candidates = await analyzeMemory(config);
    const archived = await archiveOldLogs(memoryPath, config.archiveAfterDays);
    const report = buildCurationReport(candidates, archived, startTime);

    // Update state
    await mkdir(stateDir, { recursive: true });
    const newState: CurationState = {
      lastCuration: new Date().toISOString(),
      pendingCandidates: candidates.filter((c) => c.confidence >= 0.7),
    };
    await writeFile(statePath, JSON.stringify(newState, null, 2));

    // Append to curation log
    const logPath = join(stateDir, 'curation-log.jsonl');
    const logLine = JSON.stringify(report) + '\n';
    try {
      const existing = await readFile(logPath, 'utf-8');
      await writeFile(logPath, existing + logLine);
    } catch {
      await writeFile(logPath, logLine);
    }

    // Notify user if there are candidates to validate
    if (newState.pendingCandidates.length > 0) {
      ctx.session.notify(
        `Diamon curation complete: ${candidates.length} patterns extracted, ` +
        `${newState.pendingCandidates.length} ready for validation. ` +
        `Run \`openclaw diamon validate\` to review.`
      );
    }
  },
};
