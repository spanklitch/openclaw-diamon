<p align="center">
  <img src="assets/diamon-icon.jpg" alt="Diamon" width="200" />
</p>

# Diamon Framework

## Universal Decision Intent Architecture for Agentic Systems

### The Problem

As AI agents gain autonomy, we face a fundamental trust problem: How do agents know when to act independently versus when to ask permission? Current approaches are binary (always ask / never ask) or rely on implicit learning that users can't inspect or validate.

**Result:** Users either over-constrain agents (limiting usefulness) or over-trust them (risking unintended actions).

### The Diamon Solution

Diamon (Decision Diamond) is a **human-readable, machine-executable framework** for encoding user intent, values, and decision-making heuristics that agents can reference when facing ambiguous situations.

**Key insight:** Trust scales through *validated alignment*, not blind delegation.

### Universal Applicability

Diamon is not tied to any specific agent platform. The framework applies to:

#### 1. Personal Agents (Individual → Agent)
- OpenClaw, Claude Code, Cursor, AutoGPT
- User's decision framework guides their personal assistant
- **Use case:** "When should my agent book meetings without asking?"

#### 2. Corporate Agents (Organization → Agent)
- Team agents, department agents, org-wide agents
- Company values/policies encoded as decision frameworks
- **Use case:** "What spending authority does our procurement agent have?"

#### 3. Human Operators (Organization → Human)
- Decision guidance for employees acting on behalf of company
- Explicit frameworks for customer service, sales, support teams
- **Use case:** "When can a support rep issue refunds autonomously?"

#### 4. Supervised Devices (Guardian → Device/Agent)
- Parents managing children's devices
- Adult children managing elderly parents' technology
- **Use case:** "What can my child's AI tutor decide without asking me?"

### Architecture Philosophy

**Portable by design:**
- Plain markdown files (works everywhere)
- No proprietary formats or APIs required
- Version-controllable, diff-able, forkable
- Can be read by any LLM without special tooling

**Human-first:**
- Written in natural language
- User validates principles through conversation
- Clear confidence scores and timestamps
- Explicit anti-patterns ("never do X")

**Evolvable:**
- Confidence decay forces revalidation
- Patterns promoted from observations
- User maintains control over automated refinement

## How It Works

```
┌─────────────────────────────────────────────────┐
│                  DIAMON.md                       │
│                                                  │
│  Core Values ──── validated, high confidence     │
│  Emerging Patterns ── observed, pending review   │
│  Decision Heuristics ── WHEN/THEN rules          │
│  Anti-Patterns ──── explicit prohibitions        │
│  Domain Frameworks ── context-specific rules     │
└──────────────────────┬──────────────────────────┘
                       │
            ┌──────────▼──────────┐
            │  Decision Checkpoint │
            │                      │
            │  1. Check anti-pats  │
            │  2. Apply values     │
            │  3. Apply heuristics │
            │  4. Default: ask     │
            └──────────┬──────────┘
                       │
              ┌────────▼────────┐
              │  Act or Ask?     │
              │                  │
              │  confidence > 0.7│──→ Act autonomously
              │  confidence ≤ 0.7│──→ Ask the user
              │  anti-pattern hit│──→ Block action
              └─────────────────┘
```

### Decision Checkpoint (Any Platform)

```python
def should_act_autonomously(action, context):
    diamon = load_diamon_framework()

    # Check explicit rules
    if action.matches(diamon.anti_patterns):
        return False, "Explicit prohibition"

    # Check validated heuristics
    for heuristic in diamon.decision_heuristics:
        if heuristic.applies_to(action, context):
            return heuristic.evaluate(action)

    # No clear guidance - default to asking
    return False, "No validated framework for this scenario"
```

## Reference Implementation: OpenClaw Plugin

The `openclaw-diamon` plugin demonstrates the framework with:
- Automated memory curation (compression)
- Conversational validation workflow
- Integration with existing OpenClaw primitives (cron, hooks, memory)

But the DIAMON.md file format and decision framework is **platform-agnostic**.

### Adoption Path for Other Platforms

Any agent system can adopt Diamon with three components:

1. **Bootstrap loader** — Read DIAMON.md into context at session start
2. **Validation interface** — Surface candidate principles to users
3. **Decision checkpoint** — Query framework before autonomous actions

See [PORTING.md](PORTING.md) for integration patterns and concrete examples.

## Quick Start

**For users:**
```bash
# Install OpenClaw plugin (reference implementation)
openclaw plugin install openclaw-diamon

# Initialize your decision framework
openclaw diamon init

# Review and validate generated framework
openclaw diamon validate
```

**For developers (other platforms):**
- See [SPEC.md](SPEC.md) for the Diamon file format specification
- See [PORTING.md](PORTING.md) for integration patterns
- See [docs/EXAMPLES.md](docs/EXAMPLES.md) for real-world scenarios

## Why This Matters

Current agent platforms optimize for *capability* (what agents can do). Diamon optimizes for *trustworthiness* (what agents should do).

As agents become more powerful, the bottleneck shifts from "can it do X" to "should it do X without asking." Diamon provides the infrastructure for that trust layer.

**Vision:** A future where your personal agent, your company's agents, and supervised devices all reference compatible decision frameworks — creating transparent, auditable, evolvable alignment at every level.

## Related

This project is the practical implementation layer for the concepts described in [Daimon](https://github.com/spanklitch/daimon) — the broader vision of a personal AI conscience for the agentic era.

## Status

Reference implementation for OpenClaw. Specification designed for universal adoption.

## License

MIT

## Contribute

We're building the standard. Join us in defining how humans and agents establish trust.

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.
