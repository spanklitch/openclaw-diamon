# DIAMON.md

## Metadata
version: 1.0
created: {{CREATED}}
last_updated: {{UPDATED}}
confidence_decay_rate: 0.01
revalidation_threshold: 0.7

## Core Values
<!--
  High confidence (>0.9), user-validated principles.
  These represent your confirmed decision-making values.

  Example:
  ### Transparency Over Surprise
  - **Statement**: Always explain what you did after autonomous actions
  - **Validated**: 2026-02-16T00:00:00Z
  - **Observations**: 5
  - **Confidence**: 0.95
  - **Context**: All agent actions that modify state
  - **Examples**:
    - Agent booked a meeting and immediately notified me with details
-->

## Emerging Patterns
<!--
  Medium confidence (0.6-0.9) patterns awaiting validation.
  These are observations extracted from your behavior that haven't been confirmed.
  The system will periodically ask you to validate or reject these.
-->

## Decision Heuristics
<!--
  Conditional rules for recurring decisions.
  Use WHEN/THEN/UNLESS syntax:

  Example:
  ### Email Triage
  WHEN email is from a known contact
    AND marked as urgent
  THEN draft a reply and show me for review
  UNLESS it's after 9 PM (wait until morning)
-->

## Anti-Patterns
<!--
  Explicit prohibitions — things that should NEVER happen.
  These always have confidence 1.0 and are checked first.

  Example:
  ### Never Send Without Review
  - **Prohibition**: Never send emails, messages, or posts without showing me first
  - **Rationale**: Communication in my name must always be reviewed
  - **Added**: 2026-02-16T00:00:00Z
-->

## Domain-Specific Frameworks
<!--
  Optional: specialized rules for specific contexts.
  Add sections like "### Work", "### Finance", "### Home" with
  domain-specific values, heuristics, and anti-patterns.
-->
