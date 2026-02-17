/**
 * Core type definitions for the Diamon framework.
 * Platform-agnostic — no dependencies on OpenClaw or any specific agent system.
 */

export interface DiamonMetadata {
  version: string;
  created: Date;
  lastUpdated: Date;
  confidenceDecayRate: number;
  revalidationThreshold: number;
  /** Platform-specific metadata (preserved on read/write) */
  extra: Record<string, string>;
}

export interface DiamonValue {
  name: string;
  statement: string;
  validated: Date;
  observations: number;
  confidence: number;
  context?: string;
  examples: string[];
}

export interface DiamonHeuristic {
  scenario: string;
  conditions: string[];
  action: string;
  unless: string[];
  examples: string[];
}

export interface DiamonAntiPattern {
  name: string;
  prohibition: string;
  rationale: string;
  added: Date;
}

export interface DiamonDomain {
  name: string;
  values: DiamonValue[];
  heuristics: DiamonHeuristic[];
  antiPatterns: DiamonAntiPattern[];
  raw: string;
}

export interface DiamonFramework {
  metadata: DiamonMetadata;
  coreValues: DiamonValue[];
  emergingPatterns: DiamonValue[];
  decisionHeuristics: DiamonHeuristic[];
  antiPatterns: DiamonAntiPattern[];
  domains: DiamonDomain[];
  /** Sections not recognized by the parser, preserved for round-tripping */
  unknownSections: Array<{ heading: string; content: string }>;
}

export interface ActionProposal {
  type: string;
  description: string;
  risk: 'low' | 'medium' | 'high';
  reversible: boolean;
  affectsOthers: boolean;
  cost?: number;
}

export interface DecisionResult {
  shouldAct: boolean;
  reasoning: string;
  matchedPrinciple?: string;
  confidence: number;
}

export interface PatternCandidate {
  pattern: string;
  evidence: string[];
  confidence: number;
  category: 'value' | 'heuristic' | 'anti-pattern';
  firstObserved: Date;
  observations: number;
}

export interface ValidationPrompt {
  candidate: PatternCandidate;
  question: string;
  examples: string[];
}

export interface CurationReport {
  curationId: string;
  timestamp: Date;
  durationSeconds: number;
  patternsExtracted: number;
  memoryCompressedMb: number;
  candidatesProposed: number;
  logsArchived: number;
}
