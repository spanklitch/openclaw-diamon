/**
 * Decision checkpoint — should the agent act autonomously?
 *
 * This module evaluates a proposed action against a loaded DiamonFramework
 * and returns a structured recommendation. Platform-agnostic.
 */

import type {
  ActionProposal,
  DecisionResult,
  DiamonFramework,
  DiamonAntiPattern,
  DiamonHeuristic,
  DiamonValue,
} from './types.js';

/**
 * Evaluate whether an action should proceed autonomously.
 *
 * Evaluation order (short-circuits on first match):
 * 1. Anti-patterns → block
 * 2. Core values → act if confidence ≥ threshold
 * 3. Decision heuristics → act if matching rule found
 * 4. Domain-specific frameworks → scoped rules
 * 5. No match → default to asking the user
 */
export function shouldActAutonomously(
  action: ActionProposal,
  framework: DiamonFramework,
  domain?: string,
): DecisionResult {
  // 1. Check anti-patterns (always checked first, always block)
  const antiPatternMatch = matchAntiPattern(action, framework.antiPatterns);
  if (antiPatternMatch) {
    return {
      shouldAct: false,
      reasoning: `Blocked by anti-pattern: "${antiPatternMatch.name}" — ${antiPatternMatch.prohibition}`,
      matchedPrinciple: `Anti-Pattern: ${antiPatternMatch.name}`,
      confidence: 1.0,
    };
  }

  // Also check domain-specific anti-patterns
  if (domain) {
    const domainFramework = framework.domains.find((d) => d.name === domain);
    if (domainFramework) {
      const domainAntiMatch = matchAntiPattern(action, domainFramework.antiPatterns);
      if (domainAntiMatch) {
        return {
          shouldAct: false,
          reasoning: `Blocked by ${domain} anti-pattern: "${domainAntiMatch.name}" — ${domainAntiMatch.prohibition}`,
          matchedPrinciple: `Anti-Pattern [${domain}]: ${domainAntiMatch.name}`,
          confidence: 1.0,
        };
      }
    }
  }

  // 2. Check core values
  const valueMatch = matchValue(action, framework.coreValues);
  if (valueMatch) {
    const threshold = framework.metadata.revalidationThreshold;
    return {
      shouldAct: valueMatch.confidence >= threshold,
      reasoning: valueMatch.confidence >= threshold
        ? `Permitted by core value: "${valueMatch.name}" (confidence ${valueMatch.confidence})`
        : `Core value "${valueMatch.name}" applies but confidence (${valueMatch.confidence}) is below threshold (${threshold})`,
      matchedPrinciple: `Core Value: ${valueMatch.name}`,
      confidence: valueMatch.confidence,
    };
  }

  // 3. Check decision heuristics
  const heuristicMatch = matchHeuristic(action, framework.decisionHeuristics);
  if (heuristicMatch) {
    return {
      shouldAct: true,
      reasoning: `Matched heuristic: "${heuristicMatch.scenario}" — ${heuristicMatch.action}`,
      matchedPrinciple: `Heuristic: ${heuristicMatch.scenario}`,
      confidence: 0.85, // Heuristics are inherently moderate confidence
    };
  }

  // 4. Check domain-specific frameworks
  if (domain) {
    const domainFramework = framework.domains.find((d) => d.name === domain);
    if (domainFramework) {
      const domainValueMatch = matchValue(action, domainFramework.values);
      if (domainValueMatch) {
        const threshold = framework.metadata.revalidationThreshold;
        return {
          shouldAct: domainValueMatch.confidence >= threshold,
          reasoning: `${domain} value: "${domainValueMatch.name}" (confidence ${domainValueMatch.confidence})`,
          matchedPrinciple: `Domain Value [${domain}]: ${domainValueMatch.name}`,
          confidence: domainValueMatch.confidence,
        };
      }

      const domainHeuristicMatch = matchHeuristic(action, domainFramework.heuristics);
      if (domainHeuristicMatch) {
        return {
          shouldAct: true,
          reasoning: `${domain} heuristic: "${domainHeuristicMatch.scenario}" — ${domainHeuristicMatch.action}`,
          matchedPrinciple: `Domain Heuristic [${domain}]: ${domainHeuristicMatch.scenario}`,
          confidence: 0.85,
        };
      }
    }
  }

  // 5. Risk-based default for unmatched actions
  if (action.risk === 'high' || action.affectsOthers || !action.reversible) {
    return {
      shouldAct: false,
      reasoning: 'No validated framework for this scenario. Action is high-risk, irreversible, or affects others — defaulting to asking.',
      confidence: 0,
    };
  }

  // Low-risk, reversible, self-contained — still ask but with softer reasoning
  return {
    shouldAct: false,
    reasoning: 'No validated framework for this scenario. Defaulting to asking the user.',
    confidence: 0,
  };
}

/**
 * Text-based matching for anti-patterns against an action description.
 * Uses simple keyword overlap. In production, this would delegate to the
 * host LLM for semantic matching.
 */
function matchAntiPattern(
  action: ActionProposal,
  antiPatterns: DiamonAntiPattern[],
): DiamonAntiPattern | undefined {
  const desc = action.description.toLowerCase();
  const type = action.type.toLowerCase();

  for (const ap of antiPatterns) {
    const prohibition = ap.prohibition.toLowerCase();
    const keywords = extractKeywords(prohibition);
    const matchScore = keywords.filter(
      (kw) => keywordMatches(kw, desc) || keywordMatches(kw, type)
    ).length / keywords.length;

    // Anti-patterns use a lower threshold — even partial matches should block.
    // In production, the host LLM handles semantic matching; this is a fallback.
    if (matchScore >= 0.3) return ap;
  }
  return undefined;
}

/**
 * Text-based matching for values against an action description.
 * Returns the highest-confidence matching value.
 */
function matchValue(
  action: ActionProposal,
  values: DiamonValue[],
): DiamonValue | undefined {
  const desc = action.description.toLowerCase();
  const type = action.type.toLowerCase();
  let best: DiamonValue | undefined;
  let bestScore = 0;

  for (const v of values) {
    const statement = v.statement.toLowerCase();
    const context = (v.context ?? '').toLowerCase();
    const keywords = extractKeywords(statement + ' ' + context);
    const matchScore = keywords.filter(
      (kw) => keywordMatches(kw, desc) || keywordMatches(kw, type)
    ).length / keywords.length;

    if (matchScore >= 0.4 && matchScore > bestScore) {
      best = v;
      bestScore = matchScore;
    }
  }

  return best;
}

/**
 * Text-based matching for heuristics.
 * Checks conditions and unless clauses.
 */
function matchHeuristic(
  action: ActionProposal,
  heuristics: DiamonHeuristic[],
): DiamonHeuristic | undefined {
  const desc = action.description.toLowerCase();
  const type = action.type.toLowerCase();

  for (const h of heuristics) {
    const conditionText = h.conditions.join(' ').toLowerCase();
    const condKeywords = extractKeywords(conditionText);
    const condMatch = condKeywords.filter(
      (kw) => keywordMatches(kw, desc) || keywordMatches(kw, type)
    ).length / condKeywords.length;

    if (condMatch < 0.4) continue;

    // Check unless clauses — if any match, skip this heuristic
    if (h.unless.length > 0) {
      const unlessText = h.unless.join(' ').toLowerCase();
      const unlessKeywords = extractKeywords(unlessText);
      const unlessMatch = unlessKeywords.filter(
        (kw) => keywordMatches(kw, desc) || keywordMatches(kw, type)
      ).length / unlessKeywords.length;

      if (unlessMatch >= 0.4) continue;
    }

    return h;
  }

  return undefined;
}

/** Extract meaningful keywords from text (skip stop words, apply basic stemming) */
function extractKeywords(text: string): string[] {
  const stopWords = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
    'should', 'may', 'might', 'must', 'shall', 'can', 'need', 'dare',
    'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'as',
    'into', 'through', 'during', 'before', 'after', 'above', 'below',
    'between', 'out', 'off', 'over', 'under', 'again', 'further', 'then',
    'once', 'and', 'but', 'or', 'nor', 'not', 'so', 'yet', 'both',
    'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'only',
    'own', 'same', 'than', 'too', 'very', 'just', 'because', 'if', 'when',
    'that', 'this', 'it', 'i', 'me', 'my', 'we', 'our', 'you', 'your',
    'they', 'them', 'their', 'what', 'which', 'who', 'whom',
    'never', 'without', 'always', 'every',
  ]);

  return text
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopWords.has(w))
    .map(stem);
}

/** Basic stemming — strips common English suffixes for better matching */
function stem(word: string): string {
  return word
    .replace(/ies$/, 'y')
    .replace(/ves$/, 'f')
    .replace(/s$/, '')
    .replace(/ing$/, '')
    .replace(/ed$/, '')
    .replace(/ly$/, '');
}

/** Check if keyword matches against text, using stemmed comparison */
function keywordMatches(keyword: string, text: string): boolean {
  // Direct substring match
  if (text.includes(keyword)) return true;
  // Check if any word in text stems to the same root
  const textWords = text.split(/\s+/).map(stem);
  return textWords.includes(keyword);
}
