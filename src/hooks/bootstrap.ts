/**
 * OpenClaw hook: inject DIAMON.md into agent context at session start.
 *
 * This hook runs during agent bootstrap and:
 * 1. Checks for DIAMON.md in the workspace
 * 2. Adds it to the agent's bootstrap files
 * 3. Injects decision checkpoint instructions into the system prompt
 */

import { access } from 'node:fs/promises';
import { join } from 'node:path';

const DECISION_CHECKPOINT_PROMPT = `
## Decision Framework (DIAMON.md)

You have access to a validated decision framework in DIAMON.md that encodes
this user's values and decision-making principles.

**Before taking autonomous actions:**
1. Check DIAMON.md anti-patterns first — these are absolute prohibitions
2. Reference core values and heuristics for guidance
3. Only proceed autonomously if confidence > 0.7 and framework provides clear guidance
4. If ambiguous or no matching principle, ask the user

**When you notice patterns in user behavior:**
Use the diamon_propose_pattern tool to surface candidate principles for validation.

**When making decisions:**
Use the diamon_check_decision tool to verify your proposed action against the framework.
`.trim();

export interface BootstrapContext {
  workspace: {
    root: string;
    addBootstrapFile(config: { path: string; priority: number }): void;
    appendSystemPrompt(text: string): void;
  };
  session: {
    id: string;
  };
}

export const bootstrapHook = {
  name: 'diamon-bootstrap',
  event: 'agent_bootstrap' as const,

  async handler(ctx: BootstrapContext): Promise<void> {
    const diamonPath = join(ctx.workspace.root, 'DIAMON.md');

    try {
      await access(diamonPath);
    } catch {
      // No DIAMON.md in this workspace — nothing to do
      return;
    }

    // Add DIAMON.md to bootstrap files (loaded into context)
    // Priority 5: after SOUL.md (1-3) but before other plugins (10+)
    ctx.workspace.addBootstrapFile({
      path: 'DIAMON.md',
      priority: 5,
    });

    // Inject decision checkpoint instructions
    ctx.workspace.appendSystemPrompt(DECISION_CHECKPOINT_PROMPT);
  },
};
