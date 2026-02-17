/**
 * OpenClaw hook: surface validation prompts during conversation.
 *
 * When there are pending pattern candidates from curation, this hook
 * injects a gentle prompt asking the user if they'd like to validate.
 * It doesn't interrupt — it waits for natural conversation breaks.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { generateValidationSession } from '../diamon/validator.js';
import type { PatternCandidate, ValidationPrompt } from '../diamon/types.js';

const STATE_FILE = '.diamon/curation-state.json';

export interface HeartbeatContext {
  workspace: {
    root: string;
  };
  session: {
    id: string;
    turnCount: number;
    appendMessage(message: string): void;
  };
}

export const validationHook = {
  name: 'diamon-validation-prompt',
  event: 'heartbeat' as const,

  /** Only trigger every N turns, and only if there are pending candidates */
  async handler(ctx: HeartbeatContext): Promise<void> {
    // Don't interrupt too frequently — check every 10 turns
    if (ctx.session.turnCount % 10 !== 0) return;

    const statePath = join(ctx.workspace.root, STATE_FILE);

    let pendingCandidates: PatternCandidate[];
    try {
      const raw = await readFile(statePath, 'utf-8');
      const state = JSON.parse(raw);
      pendingCandidates = state.pendingCandidates ?? [];
    } catch {
      return; // No state file, nothing to do
    }

    if (pendingCandidates.length === 0) return;

    // Generate prompts for the top candidates
    const prompts = generateValidationSession(pendingCandidates, 2);
    if (prompts.length === 0) return;

    // Surface the first prompt gently
    const prompt = prompts[0];
    const message = formatValidationMessage(prompt);
    ctx.session.appendMessage(message);
  },
};

/** Format a validation prompt as a conversational message */
function formatValidationMessage(prompt: ValidationPrompt): string {
  const lines = [
    '---',
    `**Diamon Framework** — I have a pattern to validate:`,
    '',
    prompt.question,
    '',
  ];

  if (prompt.examples.length > 0) {
    lines.push('Recent examples:');
    for (const ex of prompt.examples) {
      lines.push(`- ${ex}`);
    }
    lines.push('');
  }

  lines.push('You can respond with **yes**, **no**, or suggest a **modification**.');
  lines.push('---');

  return lines.join('\n');
}
