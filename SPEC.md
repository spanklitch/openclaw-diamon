# Diamon File Format Specification v1.0

## Overview

DIAMON.md is a human-readable, machine-parseable markdown file that encodes a user's (or organization's) decision-making framework. Any agent system can load and interpret this file to make better autonomous decisions.

## File Location

Implementations SHOULD look for `DIAMON.md` in the following locations (in order):

1. Current workspace root
2. `~/.config/diamon/DIAMON.md` (user-global)
3. Custom path specified by environment variable `DIAMON_PATH`

When multiple files exist, workspace-level overrides user-global, with values merged (workspace takes precedence on conflicts).

## File Structure

```markdown
# DIAMON.md

## Metadata
version: 1.0
created: 2026-02-16T00:00:00Z
last_updated: 2026-02-16T00:00:00Z
confidence_decay_rate: 0.01
revalidation_threshold: 0.7

## Core Values

### [Value Name]
- **Statement**: [Principle in natural language]
- **Validated**: [ISO 8601 timestamp]
- **Observations**: [Count of supporting observations]
- **Confidence**: [0.0-1.0]
- **Context**: [When this applies]
- **Examples**:
  - [Specific scenario where this guided a decision]

## Emerging Patterns

### [Pattern Name]
- **Statement**: [Observed pattern in natural language]
- **First Observed**: [ISO 8601 timestamp]
- **Observations**: [Count]
- **Confidence**: [0.0-1.0]
- **Supporting Evidence**:
  - [Specific instance from memory/logs]

## Decision Heuristics

### [Scenario Type]
WHEN [condition]
  AND [additional condition]
THEN [action]
UNLESS [override condition]

**Examples**:
- [Specific case where this applied]

## Anti-Patterns

### [Never Do X]
- **Prohibition**: [What must not happen]
- **Rationale**: [Why this is prohibited]
- **Added**: [ISO 8601 timestamp]

## Domain-Specific Frameworks

### [Domain Name]
[Domain-specific principles, heuristics, and anti-patterns following the same structure above]
```

## Section Specifications

### Metadata

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `version` | string | Yes | Spec version (semver) |
| `created` | ISO 8601 | Yes | When framework was initialized |
| `last_updated` | ISO 8601 | Yes | Last modification timestamp |
| `confidence_decay_rate` | float | No | Confidence reduction per week (default: 0.01) |
| `revalidation_threshold` | float | No | Confidence floor before revalidation prompt (default: 0.7) |

### Core Values

High-confidence (>0.9), user-validated principles. These represent the user's confirmed decision-making values.

**Promotion criteria:** A pattern becomes a core value when:
- Confidence ≥ 0.9
- User has explicitly validated it
- At least 3 supporting observations

### Emerging Patterns

Medium-confidence (0.6–0.9) patterns awaiting validation. These are observations extracted from user behavior that haven't been confirmed.

**Lifecycle:**
1. Extracted from memory/behavior analysis
2. Presented to user for validation
3. If validated → promoted to Core Values (confidence set to 0.95)
4. If rejected → removed (logged in curation history)
5. If modified → incorporated with user's correction

### Decision Heuristics

Conditional rules expressed in a WHEN/THEN/UNLESS format. These encode specific decision logic for recurring scenarios.

**Syntax:**
```
WHEN [condition]
  AND [additional condition]    # optional, multiple allowed
THEN [action to take]
UNLESS [override condition]     # optional, multiple allowed
```

Conditions and actions are written in natural language. Implementations use the host LLM to evaluate whether a given situation matches.

### Anti-Patterns

Explicit prohibitions with confidence permanently set to 1.0. Anti-patterns are never subject to confidence decay and are always checked first.

**Priority:** Anti-patterns take precedence over all other sections. If an action matches an anti-pattern, it MUST be blocked regardless of any heuristic or value that might otherwise permit it.

### Domain-Specific Frameworks

Optional sections that scope principles to specific contexts (e.g., "Work", "Finance", "Home Automation", "Premium Support"). Domain frameworks can override general heuristics but cannot override anti-patterns.

**Naming convention:** `### [Domain Name]` where the name matches the context label used by the agent platform.

## Parsing Requirements

### MUST

Implementations MUST:
- Load entire DIAMON.md into context before decision-making
- Respect confidence thresholds (≥0.7 for autonomous action)
- Check anti-patterns before any other evaluation
- Treat anti-pattern confidence as immutable 1.0
- Handle missing optional fields gracefully (use defaults)
- Preserve unknown sections when writing (don't discard what you don't understand)

### SHOULD

Implementations SHOULD:
- Apply confidence decay over time using `confidence_decay_rate`
- Surface items below `revalidation_threshold` for user review
- Maintain an audit trail of Diamon-influenced decisions
- Support domain-specific framework overrides
- Log when no framework guidance applies to a decision

### MAY

Implementations MAY:
- Add custom sections (prefixed with `## Custom:`)
- Include platform-specific metadata in the metadata section
- Implement domain hierarchies (nested frameworks)
- Support DIAMON.md inheritance (organization → team → individual)

## Confidence Scoring

### Decay Formula

```
current_confidence = original_confidence - (weeks_since_validation * decay_rate)
```

Where:
- `original_confidence` is the confidence at last validation
- `weeks_since_validation` is elapsed time since the `Validated` timestamp
- `decay_rate` is `confidence_decay_rate` from metadata (default 0.01)

### Thresholds

| Range | Meaning | Action |
|-------|---------|--------|
| 0.9–1.0 | High confidence | Act autonomously |
| 0.7–0.9 | Moderate confidence | Act with logging |
| 0.5–0.7 | Low confidence | Ask user, suggest framework answer |
| Below 0.5 | Stale/unvalidated | Ask user, trigger revalidation |

### Special Cases

- Anti-patterns: Always 1.0, never decay
- Newly validated items: Set to 0.95 (not 1.0, to distinguish from anti-patterns)
- User-modified items: Reset to 0.9 at time of modification

## Extension Points

### Custom Sections

Platforms may define custom sections for platform-specific data:

```markdown
## Custom: OpenClaw Integration
cron_schedule: "0 3 * * 0"
last_curation: 2026-02-10T03:00:00Z
```

Custom sections MUST be prefixed with `## Custom:` and MUST NOT conflict with standard section names.

### Platform Metadata

Additional key-value pairs may be added to the Metadata section:

```markdown
## Metadata
version: 1.0
created: 2026-02-16T00:00:00Z
last_updated: 2026-02-16T00:00:00Z
platform: openclaw
platform_version: 0.5.0
```

## Compatibility

### Versioning

- **Major** (X.0): Breaking changes to structure
- **Minor** (1.X): New optional sections
- **Patch** (1.0.X): Clarifications only

### Forward Compatibility

Implementations MUST handle unknown sections gracefully:
- Unknown standard sections (no `Custom:` prefix): warn, don't fail
- Unknown custom sections: ignore silently
- Unknown metadata fields: preserve on read/write

### Backward Compatibility

Version 1.x files are guaranteed to be parseable by any 1.x implementation. Major version bumps may require migration tooling.
