# Architecture

Technical design decisions and rationale for openclaw-diamon.

## Module Structure

```
src/
├── diamon/          ← Platform-agnostic core (zero external dependencies)
│   ├── types.ts     ← All type definitions
│   ├── loader.ts    ← Parse DIAMON.md → DiamonFramework
│   ├── serializer.ts ← DiamonFramework → DIAMON.md
│   ├── decision.ts  ← Decision checkpoint logic
│   ├── curator.ts   ← Memory pattern extraction
│   └── validator.ts ← Validation prompt generation
│
├── hooks/           ← OpenClaw-specific lifecycle hooks
│   ├── bootstrap.ts ← Inject DIAMON.md at session start
│   ├── compaction.ts ← Trigger curation after compaction
│   └── validation.ts ← Surface validation prompts
│
├── tools/           ← OpenClaw-specific agent tools
│   ├── diamon-tools.ts ← LLM-accessible tools
│   └── cli-commands.ts ← CLI extensions
│
└── templates/       ← Shipped templates and prompts
    ├── DIAMON.template.md
    ├── CURATOR.template.md
    └── prompts/
```

### Separation Principle

The `src/diamon/` directory has **zero dependencies** on OpenClaw or any agent platform. It depends only on Node.js built-ins (`fs`, `path`). This is enforced by design:

- Any function in `src/diamon/` can be imported and used by any TypeScript/JavaScript project
- The OpenClaw integration (`src/hooks/`, `src/tools/`) imports from `src/diamon/`, never the reverse
- Other platforms can depend on `openclaw-diamon` and only import from `src/diamon/`

## Key Design Decisions

### 1. Text-Based Matching (Not Semantic Embeddings)

The `decision.ts` module uses keyword-based matching to evaluate actions against principles. This is intentionally simple.

**Why not embeddings?**
- Adds a dependency on an embedding model
- Increases latency for every decision checkpoint
- Creates a black box where users can't predict matching behavior

**Why not exact matching?**
- Natural language is too varied for exact matching
- Users write principles in their own words
- Actions are described differently each time

**The actual design:** Keyword extraction with stop-word filtering and overlap scoring. Threshold of 0.4-0.5 for a match. This is good enough for most cases and transparent enough for debugging.

**In production:** The decision checkpoint prompt (`templates/prompts/decision-checkpoint.txt`) is designed to be sent to the host LLM alongside the action and framework. The LLM performs semantic matching far better than any keyword algorithm. The code-based matching exists as a fallback and for testing.

### 2. Confidence as Linear Decay

Confidence decays linearly: `original - (weeks × rate)`. This is simple and predictable.

**Alternatives considered:**
- **Exponential decay**: More mathematically elegant but harder for users to reason about. "When will this expire?" is easier to answer with linear decay.
- **No decay**: Principles would never need revalidation. But people change, and stale principles create false confidence.
- **Event-based decay**: Decay only when contradictory evidence appears. More accurate but requires continuous monitoring infrastructure.

Linear decay with a configurable rate is the pragmatic middle ground.

### 3. WHEN/THEN/UNLESS Over Formal Logic

Decision heuristics use a natural language format:
```
WHEN [condition]
  AND [condition]
THEN [action]
UNLESS [exception]
```

**Why not formal logic (Prolog, Datalog)?**
- Users need to read and write these rules
- LLMs interpret natural language better than formal notation
- The framework is a communication tool, not a programming language

**Why not pure prose?**
- Structure helps with parsing and display
- WHEN/THEN/UNLESS maps naturally to conditional logic
- Consistent format makes comparison between heuristics easier

### 4. Anti-Patterns as First-Class Citizens

Anti-patterns are not just "values with negative confidence." They are architecturally distinct:
- Always confidence 1.0 (never decay)
- Always checked first (before any positive matching)
- Cannot be overridden by any other principle
- Require explicit user action to remove

This makes the system **fail-safe**. The worst outcome of a bad anti-pattern is that the agent asks too often. The worst outcome of a missing anti-pattern is that the agent does something prohibited.

### 5. Curation as Batch Process

Memory curation runs as a periodic batch job rather than continuous analysis.

**Why batch?**
- Lower computational cost (one LLM session per week vs. continuous monitoring)
- Patterns are more reliable with accumulated evidence
- Users aren't interrupted during work sessions
- Curation can be scheduled for off-peak times

**When it runs:**
- On a cron schedule (default: weekly)
- After conversation compaction (natural opportunity)
- Manually via CLI (`openclaw diamon curate`)

## State Management

### DIAMON.md
The source of truth. Human-readable, version-controlled, portable.

### .diamon/curation-state.json
Ephemeral state for the curation system:
```json
{
  "lastCuration": "2026-02-10T03:00:00Z",
  "pendingCandidates": [...]
}
```

### .diamon/curation-log.jsonl
Append-only log of curation cycles for auditing:
```json
{"curation_id":"2026-02-10-weekly","duration_seconds":420,"patterns_extracted":12,...}
```

### Design principle: DIAMON.md is the only file that matters.

If `.diamon/` is deleted, the framework still works — you just lose curation state. Curation will restart from scratch on the next cycle. The critical state (values, heuristics, anti-patterns) lives in DIAMON.md.

## Error Handling Philosophy

1. **Parse errors in DIAMON.md:** Warn about unparseable sections, but load everything that can be parsed. Never fail completely on a malformed file.

2. **Missing DIAMON.md:** Not an error. The framework simply doesn't apply, and all decisions default to "ask the user."

3. **Curation failures:** Log the error, skip the cycle, try again next time. Never lose data.

4. **Decision checkpoint failures:** If the framework can't be loaded or evaluated, default to "ask the user." Never auto-approve due to a system error.

## Future Architecture Considerations

### Multi-Model Support
Currently assumes a single host LLM. Future versions may need to support:
- Different models for curation vs. decision evaluation
- Local models for privacy-sensitive evaluation
- Model-specific prompt tuning

### Distributed Frameworks
Organizations may need:
- Central framework server
- Real-time sync across agents
- Conflict resolution for concurrent modifications
- Access control (who can modify which sections)

### Audit and Compliance
Regulated industries may require:
- Tamper-evident logging of all decision checkpoints
- Formal verification of anti-pattern enforcement
- Compliance reporting on autonomous action rates
