# Memory Curation Protocol

This file guides automated memory curation cycles.

## Curation Schedule
- Frequency: Weekly (Sunday 3 AM)
- Trigger: Also runs after major compactions
- Duration: ~5-10 minutes of LLM time

## Phase 1: Pattern Recognition (4 minutes)

Analyze memory/YYYY-MM-DD.md files from past 30 days.

**Look for:**
- Repeated decisions (user chose X over Y multiple times)
- Consistent feedback patterns (user rejects verbose responses)
- Value signals ("I prefer...", "Always...", "Never...")
- Decision-making patterns in ambiguous situations

**Extract:**
- Frequency count per pattern
- Specific instances with dates
- Context in which pattern appears

## Phase 2: Compression (2 minutes)

For each pattern with frequency >= 3:
- If already in DIAMON.md → increment observation count
- If new → add to Emerging Patterns with confidence = (frequency / total_decisions)
- If contradicts existing principle → flag for user review

Archive to memory/archive/:
- Daily logs older than 90 days where patterns extracted
- Redundant logs (low unique info density)

## Phase 3: Diamon Alignment Check (3 minutes)

Review extracted patterns against DIAMON.md.

**Classify each pattern:**
- **Character-defining** (belongs in Core Values)
- **Conditional rule** (belongs in Decision Heuristics)
- **Hard boundary** (belongs in Anti-Patterns)
- **Contextual preference** (stays in preferences/memory)
- **Noise** (inconsistent, discard)

For character-defining patterns with confidence > 0.7:
- Generate validation prompt
- Queue for next interaction or heartbeat

## Phase 4: Report & Cleanup (1 minute)

Generate curation report:
- Patterns extracted: X
- Memory compressed: Y MB → Z MB (A% reduction)
- Diamon candidates identified: N
- Archived logs: list

Update metadata:
- DIAMON.md: Update "last_updated"
- .diamon/curation-state.json: Update state
- .diamon/curation-log.jsonl: Append curation record

## Output Format

```json
{
  "curation_id": "2026-02-16-weekly",
  "duration_seconds": 420,
  "patterns_extracted": 12,
  "memory_compressed_mb": 45,
  "candidates_proposed": 3,
  "logs_archived": 8
}
```
