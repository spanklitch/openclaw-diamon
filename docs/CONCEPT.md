# Diamon: The Decision Diamond

A deep dive into the framework's design philosophy and theoretical foundations.

## The Trust Scaling Problem

Every relationship between a principal (the one with authority) and an agent (the one who acts) involves a trust gradient:

```
Full Control ◄──────────────────────────► Full Autonomy
   (micromanage)                           (blind delegation)

   "Do exactly     "Use your        "Do whatever
    what I say"     judgment"         you think best"
```

Most agent platforms offer a binary choice: either the agent asks about everything (annoying, slow) or the user pre-authorizes broad categories (risky, opaque).

Diamon introduces a third option: **validated alignment**. The agent has access to a structured understanding of the principal's values, heuristics, and boundaries — and can make nuanced decisions about when to act versus when to ask.

## Why Markdown?

The choice of plain markdown as the file format is deliberate and principled:

**1. Human-readable by default.** The decision framework should be readable by the person it represents, not just by the machine that enforces it. A user should be able to open DIAMON.md in any text editor and understand what their agent will do.

**2. LLM-native.** Every major language model can process markdown without special tooling, parsing libraries, or schema definitions. The framework is immediately available to any agent that can read files.

**3. Version-controllable.** DIAMON.md can be tracked in git, diffed between versions, forked for different contexts, and merged across teams. The entire history of how someone's decision framework evolved is preserved.

**4. No lock-in.** No proprietary format. No API dependency. No platform requirement. If OpenClaw disappears tomorrow, your DIAMON.md still works with any system that can read text.

**5. Composable.** Organizations can maintain a base DIAMON.md that teams inherit and extend. Individuals can maintain personal frameworks that overlay corporate ones. The markdown structure supports this naturally through section-based organization.

## The Confidence Model

Diamon uses a confidence scoring system inspired by Bayesian reasoning:

### Initial Confidence
- **Anti-patterns**: Always 1.0 (never decay)
- **Validated items**: Start at 0.95 (not 1.0, to distinguish from anti-patterns)
- **Modified items**: Reset to 0.9 at time of modification
- **Emerging patterns**: Start at calculated confidence (observations / threshold)

### Decay
Confidence decreases linearly over time:
```
current = original - (weeks_elapsed × decay_rate)
```

This is intentional. Values that aren't revalidated shouldn't be acted on indefinitely. The world changes. People change. A principle validated six months ago might not reflect current thinking.

### Revalidation
When an item's confidence drops below the revalidation threshold (default 0.7), the system surfaces it for review:

- "You validated 'always explain autonomous actions' 6 months ago. Still accurate?"
- If yes → confidence resets to 0.95
- If no → item removed (or modified)
- If no response → continues to decay, eventually ignored

This creates a **living document** rather than a static configuration file.

## Decision Priority Order

The evaluation order is not arbitrary:

```
1. Anti-Patterns     ──→ Absolute prohibitions (always checked first)
2. Core Values       ──→ High-confidence validated principles
3. Decision Heuristics ─→ Conditional WHEN/THEN rules
4. Domain Frameworks ──→ Context-specific overrides
5. Default: Ask      ──→ No match = ask the user
```

**Why anti-patterns first?** Because prohibitions are non-negotiable. No amount of positive heuristic matching should override an explicit "never do X." This is a safety design: the most dangerous failures come from agents doing things that should have been blocked, not from agents failing to act when they could have.

**Why default to asking?** The cost of a false negative (asking when you could have acted) is low — the user answers and moves on. The cost of a false positive (acting when you should have asked) can be severe — financial loss, reputational damage, relationship harm. Diamon is architecturally pessimistic about autonomous action.

## Evolution: From Observation to Principle

The lifecycle of a Diamon principle:

```
1. Observation     → Agent notices a pattern in user behavior
                     "User rejected verbose responses 5 times this week"

2. Candidate       → Pattern added to Emerging Patterns
                     confidence = observations / threshold

3. Validation      → User asked to confirm or reject
                     "It looks like you prefer concise responses. Add to framework?"

4. Principle       → Promoted to Core Values (confidence 0.95)
                     or rejected (logged, not re-proposed for 30 days)

5. Decay           → Confidence decreases over time
                     Forces periodic revalidation

6. Revalidation    → User re-confirms or updates
                     Principle evolves with the user
```

This lifecycle ensures that the framework is always **current, validated, and owned by the user**.

## Organizational Hierarchies

For corporate use cases, Diamon supports natural inheritance:

```
Company DIAMON.md (base policies)
  └── Department DIAMON.md (department-specific rules)
       └── Team DIAMON.md (team conventions)
            └── Individual DIAMON.md (personal preferences)
```

**Resolution rules:**
- Anti-patterns at any level are absolute (a company-wide prohibition can't be overridden by a team preference)
- Values are inherited but can be extended
- Heuristics at lower levels override higher levels for the same scenario
- Domains scope naturally to their organizational context

## Relationship to Daimon

[Daimon](https://github.com/spanklitch/daimon) is the broader vision of a personal AI conscience — an agent layer that understands you deeply enough to protect you from agents acting on your behalf.

Diamon is the **practical infrastructure** that makes Daimon possible. Specifically:

- **Daimon** describes *what* a personal AI conscience should do
- **Diamon** specifies *how* to encode the decision-making framework
- **openclaw-diamon** is *one implementation* of the Diamon spec

You don't need Daimon to use Diamon. Any agent system can adopt the DIAMON.md format and benefit from structured decision frameworks. But Diamon was designed with Daimon's full vision in mind.

## Open Questions

These are areas where the spec may evolve:

1. **Conflict resolution between inherited frameworks.** When a team principle conflicts with a company principle (and neither is an anti-pattern), which wins? Current spec says "lower level overrides," but this may need nuance.

2. **Cross-agent consistency.** When multiple agents reference the same DIAMON.md, how do we ensure consistent interpretation? LLM-based evaluation is inherently non-deterministic.

3. **Delegation of validation.** Can a manager validate principles on behalf of their team? Should they? What are the consent implications?

4. **Temporal rules.** The current spec supports static heuristics ("UNLESS after 9 PM"). Should there be first-class support for time-based rules, recurring schedules, or event-triggered updates?

5. **Quantitative thresholds.** Financial limits, frequency caps, and similar numeric boundaries are currently embedded in natural language. Should the spec support structured numeric conditions?

These questions are intentionally left open. The spec will evolve based on real-world usage.
