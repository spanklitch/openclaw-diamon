/**
 * openclaw-diamon — Universal Decision Intent Architecture for Agentic Systems
 *
 * OpenClaw reference implementation. The core framework (src/diamon/) is
 * platform-agnostic and can be used by any agent system.
 *
 * @module openclaw-diamon
 */

// ── Core framework (platform-agnostic) ─────────────────────────────

export type {
  DiamonFramework,
  DiamonMetadata,
  DiamonValue,
  DiamonHeuristic,
  DiamonAntiPattern,
  DiamonDomain,
  ActionProposal,
  DecisionResult,
  PatternCandidate,
  ValidationPrompt,
  CurationReport,
} from './diamon/types.js';

export { loadDiamon, parseDiamon, applyConfidenceDecay, getStaleItems } from './diamon/loader.js';
export { shouldActAutonomously } from './diamon/decision.js';
export { analyzeMemory, archiveOldLogs, buildCurationReport } from './diamon/curator.js';
export type { CurationConfig } from './diamon/curator.js';
export {
  generateValidationPrompt,
  processValidation,
  addToFramework,
  generateValidationSession,
} from './diamon/validator.js';
export { serializeDiamon } from './diamon/serializer.js';

// ── OpenClaw integration ────────────────────────────────────────────

export { bootstrapHook } from './hooks/bootstrap.js';
export { compactionHook } from './hooks/compaction.js';
export { validationHook } from './hooks/validation.js';
export { diamonTools } from './tools/diamon-tools.js';
export {
  initDiamon,
  runValidation,
  runCuration,
  exportDiamon,
} from './tools/cli-commands.js';
