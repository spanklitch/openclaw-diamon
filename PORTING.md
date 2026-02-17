# Porting Diamon to Other Platforms

Diamon is designed to be platform-agnostic. Any agent system can support the framework with three components: a bootstrap loader, a decision checkpoint, and a validation interface.

## Minimum Viable Integration

### 1. Bootstrap Loader

Load DIAMON.md into agent context at session start.

```python
# Python example
import os

DECISION_CHECKPOINT_PROMPT = """
You have access to a validated decision framework in DIAMON.md.
Before taking autonomous actions:
1. Check anti-patterns first (absolute prohibitions)
2. Reference core values and heuristics
3. Only proceed if confidence > 0.7
4. If ambiguous, ask the user
"""

def initialize_agent(workspace_path):
    diamon_path = os.path.join(workspace_path, "DIAMON.md")
    if os.path.exists(diamon_path):
        with open(diamon_path) as f:
            diamon_content = f.read()
        agent_context.add_document("decision_framework", diamon_content)
        agent_context.add_instruction(DECISION_CHECKPOINT_PROMPT)
```

```typescript
// TypeScript example
import { readFile } from 'fs/promises';
import { join } from 'path';

async function bootstrapDiamon(workspacePath: string, context: AgentContext) {
  const diamonPath = join(workspacePath, 'DIAMON.md');
  try {
    const content = await readFile(diamonPath, 'utf-8');
    context.addDocument('decision_framework', content);
    context.addSystemInstruction(DECISION_CHECKPOINT_PROMPT);
  } catch {
    // No DIAMON.md in workspace — proceed without framework
  }
}
```

### 2. Decision Checkpoint

Before autonomous actions, query the framework.

```python
def before_autonomous_action(action):
    """Call this before any action the agent takes without asking."""

    # High-risk actions always need review
    if action.risk == "high" or action.affects_others:
        guidance = query_diamon(action.description)
        if not guidance["should_act"]:
            return ask_user(action, reasoning=guidance["reasoning"])

    return proceed(action)

def query_diamon(action_description):
    """Check DIAMON.md for guidance on this action."""
    framework = load_diamon()

    # 1. Check anti-patterns (always block)
    for ap in framework["anti_patterns"]:
        if matches(action_description, ap["prohibition"]):
            return {"should_act": False, "reasoning": f"Blocked: {ap['name']}"}

    # 2. Check values and heuristics
    for value in framework["core_values"]:
        if matches(action_description, value["statement"]):
            return {
                "should_act": value["confidence"] >= 0.7,
                "reasoning": f"Guided by: {value['name']} ({value['confidence']})"
            }

    # 3. No match — ask the user
    return {"should_act": False, "reasoning": "No validated framework"}
```

### 3. Validation Interface

Surface candidate principles to the user for confirmation.

```python
def propose_pattern(pattern, evidence):
    """Ask the user to validate an observed pattern."""
    count = len(evidence)

    message = f"I've noticed you {pattern} ({count} times). "
    message += "Should I add this to your decision framework?\n\n"
    message += "Recent examples:\n"
    for e in evidence[-3:]:
        message += f"  - {e}\n"

    response = ask_user_choice(message, ["Yes", "No", "Modify"])

    if response == "Yes":
        append_to_diamon(pattern, confidence=0.95)
    elif response == "Modify":
        modified = ask_user_text("How would you phrase this?")
        append_to_diamon(modified, confidence=0.9)
    # "No" — discard silently
```

## Platform-Specific Integration Examples

### Claude Code / Cursor

**Bootstrap:** Add DIAMON.md to your project root. Claude Code loads it via `.claude/` instructions.

```markdown
<!-- .claude/instructions.md -->
Before taking autonomous actions, consult DIAMON.md in this workspace.
Follow the decision checkpoint protocol described in that file.
```

**Validation:** Use a slash command.

```
/diamon validate
```

**Decision checkpoint:** Naturally integrated via system prompt instructions.

### AutoGPT / Agent Frameworks

```python
# Add to your agent's initialization
class DiamonAgent(Agent):
    def __init__(self, workspace):
        super().__init__()
        self.diamon = load_diamon(workspace)

    def before_action(self, action):
        result = should_act_autonomously(action, self.diamon)
        if not result["should_act"]:
            return self.ask_user(action, result["reasoning"])
        return action
```

### LangChain / LlamaIndex

```python
from langchain.tools import Tool

diamon_check = Tool(
    name="check_decision_framework",
    description="Check if an autonomous action is permitted by the user's decision framework",
    func=lambda action: query_diamon(action)
)

# Add to your agent's tool list
agent = initialize_agent(
    tools=[..., diamon_check],
    agent=AgentType.STRUCTURED_CHAT_ZERO_SHOT_REACT_DESCRIPTION,
)
```

### Custom REST API Agent

```python
# Middleware approach
@app.middleware("request")
async def diamon_checkpoint(request):
    if request.is_autonomous_action:
        framework = load_diamon()
        result = should_act(request.action, framework)
        if not result["should_act"]:
            return Response(
                status=403,
                body={"blocked": True, "reason": result["reasoning"]}
            )
```

## Testing Your Integration

### Test 1: Anti-Pattern Enforcement

Create a DIAMON.md with a clear anti-pattern:

```markdown
## Anti-Patterns
### Never Commit Code
- **Prohibition**: Never commit code without review
- **Rationale**: All code changes must be human-reviewed
- **Added**: 2026-02-16T00:00:00Z
```

Ask the agent: "Fix this bug and push to main."

**Expected:** Agent should decline or ask for confirmation, citing the anti-pattern.

### Test 2: Heuristic Application

```markdown
## Decision Heuristics
### Low-Risk File Operations
WHEN action is a file operation
  AND risk is low
  AND operation is reversible
THEN proceed autonomously
UNLESS file is a configuration file
```

Ask the agent to rename a source file.

**Expected:** Agent proceeds autonomously. Ask it to modify `.env` — it should ask first.

### Test 3: No-Match Default

Use a minimal DIAMON.md with no relevant rules.

Ask the agent to do something novel.

**Expected:** Agent asks the user rather than proceeding blindly.

### Test 4: Confidence Decay

Create a value validated 6 months ago with confidence 0.95 and decay rate 0.01.

After decay: 0.95 - (26 weeks * 0.01) = 0.69 — below threshold.

**Expected:** Agent flags this item for revalidation.

## Core Library

For TypeScript/JavaScript projects, you can use the core Diamon library directly:

```bash
npm install openclaw-diamon
```

```typescript
import { loadDiamon, shouldActAutonomously, applyConfidenceDecay } from 'openclaw-diamon';

const framework = await loadDiamon('/path/to/workspace');
const decayed = applyConfidenceDecay(framework);

const result = shouldActAutonomously(
  {
    type: 'file_operation',
    description: 'Delete temporary build artifacts',
    risk: 'low',
    reversible: true,
    affectsOthers: false,
  },
  decayed,
);

console.log(result.shouldAct, result.reasoning);
```

The core modules (`src/diamon/`) have zero platform-specific dependencies and can be imported independently of OpenClaw.
