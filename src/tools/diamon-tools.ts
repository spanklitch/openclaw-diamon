/**
 * LLM-accessible tools for the Diamon framework.
 * These are registered with OpenClaw so the agent can interact with
 * the decision framework during conversation.
 */

import { loadDiamon, applyConfidenceDecay, getStaleItems } from '../diamon/loader.js';
import { shouldActAutonomously } from '../diamon/decision.js';
import { generateValidationPrompt } from '../diamon/validator.js';
import { serializeDiamon } from '../diamon/serializer.js';
import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ActionProposal, PatternCandidate } from '../diamon/types.js';

export interface ToolContext {
  workspace: {
    root: string;
  };
}

export const diamonTools = [
  {
    name: 'diamon_check_decision',
    description:
      'Check if an autonomous action is supported by the user\'s decision framework. ' +
      'Call this before taking any significant autonomous action.',
    parameters: {
      type: 'object',
      properties: {
        action_type: {
          type: 'string',
          description: 'Category of the action (e.g., "file_operation", "communication", "financial")',
        },
        description: {
          type: 'string',
          description: 'Natural language description of what you want to do',
        },
        risk: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'Risk level of the action',
        },
        reversible: {
          type: 'boolean',
          description: 'Whether the action can be easily undone',
        },
        affects_others: {
          type: 'boolean',
          description: 'Whether the action is visible to or affects other people',
        },
        cost: {
          type: 'number',
          description: 'Monetary cost if applicable',
        },
        domain: {
          type: 'string',
          description: 'Domain context for domain-specific rules (e.g., "Work", "Finance")',
        },
      },
      required: ['action_type', 'description', 'risk', 'reversible', 'affects_others'],
    },

    async execute(
      params: {
        action_type: string;
        description: string;
        risk: 'low' | 'medium' | 'high';
        reversible: boolean;
        affects_others: boolean;
        cost?: number;
        domain?: string;
      },
      ctx: ToolContext,
    ) {
      const framework = await loadDiamon(ctx.workspace.root);
      const decayed = applyConfidenceDecay(framework);

      const action: ActionProposal = {
        type: params.action_type,
        description: params.description,
        risk: params.risk,
        reversible: params.reversible,
        affectsOthers: params.affects_others,
        cost: params.cost,
      };

      const result = shouldActAutonomously(action, decayed, params.domain);

      return {
        should_act: result.shouldAct,
        reasoning: result.reasoning,
        matched_principle: result.matchedPrinciple ?? null,
        confidence: result.confidence,
      };
    },
  },

  {
    name: 'diamon_propose_pattern',
    description:
      'Propose a candidate principle for user validation based on observed behavior. ' +
      'Use this when you notice the user making the same decision repeatedly.',
    parameters: {
      type: 'object',
      properties: {
        pattern: {
          type: 'string',
          description: 'The observed behavioral pattern in natural language',
        },
        evidence: {
          type: 'array',
          items: { type: 'string' },
          description: 'Specific instances where this pattern was observed',
        },
        category: {
          type: 'string',
          enum: ['value', 'heuristic', 'anti-pattern'],
          description: 'What kind of principle this represents',
        },
        confidence: {
          type: 'number',
          description: 'How confident you are in this pattern (0.0 to 1.0)',
        },
      },
      required: ['pattern', 'evidence', 'category', 'confidence'],
    },

    async execute(
      params: {
        pattern: string;
        evidence: string[];
        category: 'value' | 'heuristic' | 'anti-pattern';
        confidence: number;
      },
      ctx: ToolContext,
    ) {
      const candidate: PatternCandidate = {
        pattern: params.pattern,
        evidence: params.evidence,
        confidence: params.confidence,
        category: params.category,
        firstObserved: new Date(),
        observations: params.evidence.length,
      };

      // Generate the validation prompt
      const prompt = generateValidationPrompt(candidate);

      // Store in pending candidates
      const stateDir = join(ctx.workspace.root, '.diamon');
      const statePath = join(stateDir, 'curation-state.json');
      let state: { lastCuration: string; pendingCandidates: PatternCandidate[] };
      try {
        const raw = await readFile(statePath, 'utf-8');
        state = JSON.parse(raw);
      } catch {
        state = { lastCuration: new Date(0).toISOString(), pendingCandidates: [] };
      }

      state.pendingCandidates.push(candidate);
      await writeFile(statePath, JSON.stringify(state, null, 2));

      return {
        acknowledged: true,
        validation_prompt: prompt.question,
        examples: prompt.examples,
        message: 'Pattern queued for validation. Present the validation prompt to the user.',
      };
    },
  },

  {
    name: 'diamon_get_guidance',
    description:
      'Query the decision framework for guidance on an ambiguous situation. ' +
      'Returns relevant values, heuristics, and anti-patterns.',
    parameters: {
      type: 'object',
      properties: {
        situation: {
          type: 'string',
          description: 'Description of the ambiguous situation',
        },
        domain: {
          type: 'string',
          description: 'Domain context if applicable',
        },
      },
      required: ['situation'],
    },

    async execute(
      params: { situation: string; domain?: string },
      ctx: ToolContext,
    ) {
      const framework = await loadDiamon(ctx.workspace.root);
      const decayed = applyConfidenceDecay(framework);

      // Find relevant principles by checking against a synthetic action
      const syntheticAction: ActionProposal = {
        type: 'query',
        description: params.situation,
        risk: 'low',
        reversible: true,
        affectsOthers: false,
      };

      const result = shouldActAutonomously(syntheticAction, decayed, params.domain);

      // Also check for stale items that need revalidation
      const staleItems = getStaleItems(decayed);

      return {
        guidance: result.reasoning,
        matched_principle: result.matchedPrinciple ?? null,
        confidence: result.confidence,
        stale_items_count: staleItems.length,
        stale_items: staleItems.map((s) => ({
          name: s.name,
          confidence: s.confidence,
          last_validated: s.validated.toISOString(),
        })),
      };
    },
  },

  {
    name: 'diamon_get_framework',
    description:
      'Retrieve the full Diamon framework for inspection. ' +
      'Returns all values, heuristics, and anti-patterns with current confidence scores.',
    parameters: {
      type: 'object',
      properties: {},
    },

    async execute(_params: Record<string, never>, ctx: ToolContext) {
      const framework = await loadDiamon(ctx.workspace.root);
      const decayed = applyConfidenceDecay(framework);

      return {
        version: decayed.metadata.version,
        last_updated: decayed.metadata.lastUpdated.toISOString(),
        core_values: decayed.coreValues.map((v) => ({
          name: v.name,
          statement: v.statement,
          confidence: v.confidence,
          observations: v.observations,
        })),
        emerging_patterns: decayed.emergingPatterns.map((p) => ({
          name: p.name,
          statement: p.statement,
          confidence: p.confidence,
          observations: p.observations,
        })),
        heuristic_count: decayed.decisionHeuristics.length,
        anti_pattern_count: decayed.antiPatterns.length,
        domain_count: decayed.domains.length,
      };
    },
  },
];
