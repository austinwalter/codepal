# Multi-Agent Patterns

When and how to use multi-agent architectures effectively.

## When to Use Multi-Agent

### Good Use Cases

| Scenario | Why Multi-Agent Works |
|----------|----------------------|
| Heavy parallelization | Independent subtasks run simultaneously |
| Large information gathering | Exceeds single context window |
| Breadth-first search | Explore multiple directions at once |
| Specialized expertise | Different agents for different domains |

### Poor Use Cases

| Scenario | Why Multi-Agent Struggles |
|----------|--------------------------|
| Shared context requirements | Agents can't see each other's state |
| Many inter-agent dependencies | Coordination overhead dominates |
| Most coding tasks | Too interconnected for isolation |
| Sequential reasoning | Single agent maintains better coherence |

## Architecture Patterns

### 1. Orchestrator-Worker Pattern

A lead agent coordinates specialized subagents:

```
                    ┌─────────────────┐
                    │  Lead Agent     │
                    │  (Orchestrator) │
                    └────────┬────────┘
                             │
           ┌─────────────────┼─────────────────┐
           │                 │                 │
           ▼                 ▼                 ▼
    ┌─────────────┐   ┌─────────────┐   ┌─────────────┐
    │  Subagent   │   │  Subagent   │   │  Subagent   │
    │  (Worker)   │   │  (Worker)   │   │  (Worker)   │
    └─────────────┘   └─────────────┘   └─────────────┘
```

**Implementation:**

```typescript
async function orchestrate(query: string) {
  // Lead agent analyzes and plans
  const plan = await leadAgent.plan(query);

  // Spawn 3-5 subagents in parallel
  const subtasks = plan.subtasks.slice(0, 5);
  const results = await Promise.all(
    subtasks.map(task => spawnSubagent(task))
  );

  // Lead agent synthesizes findings
  return await leadAgent.synthesize(results);
}
```

### 2. Single-Threaded Linear

The simplest reliable approach:

```
User → Agent → Tool → Agent → Tool → Agent → Response
```

**Benefits:**
- Continuous context throughout
- No parallel miscommunication
- Predictable behavior

**Use when:** Task requires coherent reasoning chain

### 3. Hierarchical with Compression

For tasks exceeding context windows:

```
┌─────────────────────────────────────────────────────────┐
│                    Main Agent                           │
│                                                         │
│  ┌───────────┐   ┌───────────┐   ┌───────────┐        │
│  │ Subtask 1 │ → │ Subtask 2 │ → │ Subtask 3 │        │
│  └─────┬─────┘   └─────┬─────┘   └─────┬─────┘        │
│        │               │               │               │
│        ▼               ▼               ▼               │
│  ┌─────────────────────────────────────────────────┐  │
│  │           Compression Layer (LLM)               │  │
│  │   Distills history → essential details          │  │
│  └─────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

**Implementation:**

```typescript
async function compressHistory(history: Message[]): Promise<string> {
  return await compressionModel.summarize({
    messages: history,
    extracting: ['decisions', 'key_events', 'essential_details'],
  });
}
```

### 4. Constrained Subtasking

Subagents handle narrow queries only:

```typescript
// Good: Narrow, well-defined query
const result = await subagent.run({
  task: 'Find all files importing the User model',
  tools: ['Glob', 'Grep'],  // Limited tools
  maxTurns: 3,              // Limited turns
});

// Bad: Open-ended parallel code generation
const result = await subagent.run({
  task: 'Implement the authentication system',
  tools: ['*'],  // All tools
});
```

## Context Engineering Principles

### Principle 1: Share Full Context

> "Share context, and share full agent traces, not just individual messages"

```typescript
// Good: Full trace sharing
const subagentContext = {
  parentTrace: fullConversationHistory,
  decisions: allDecisionsMade,
  assumptions: statedAssumptions,
};

// Bad: Isolated fragment
const subagentContext = {
  task: 'Find the bug',  // No history
};
```

### Principle 2: Avoid Implicit Decisions

> "Actions carry implicit decisions, and conflicting decisions carry bad results."

When agents work in parallel without visibility:
- Agent A decides to use approach X
- Agent B decides to use approach Y
- Results conflict and must be reconciled

**Solution:** Sequential decision-making or explicit decision sharing

### Principle 3: Preserve Main Context

Subtask work shouldn't pollute the main agent's history:

```typescript
// Subagent runs in isolated context
const subagentResult = await runSubagent({
  task: query,
  context: sharedContext,  // Read-only access to main context
});

// Only final result goes to main context
mainContext.addMessage({
  role: 'assistant',
  content: `Subagent found: ${subagentResult.summary}`,
});
```

## Performance Characteristics

### Token Usage

| Configuration | Token Multiplier |
|---------------|------------------|
| Single chat | 1x |
| Single agent | 4x |
| Multi-agent | 15x |

### Parallelization Benefits

- Lead agents spawn **3-5 subagents** in parallel
- Subagents execute **3+ tools** in parallel
- Can reduce research time by **up to 90%** for complex queries

### Model Selection

| Agent Role | Recommended Model | Rationale |
|------------|-------------------|-----------|
| Lead/Orchestrator | Opus | Complex planning and synthesis |
| Worker/Subagent | Sonnet | Good balance of capability and cost |
| Simple queries | Haiku | Fast and cheap |

## Implementation Guidelines

### Task Delegation

Provide detailed instructions to subagents:

```typescript
const subagentPrompt = `
## Objective
${task.objective}

## Output Format
${task.outputFormat}

## Tool Guidance
${task.toolGuidance}

## Boundaries
- Do: ${task.doList.join(', ')}
- Don't: ${task.dontList.join(', ')}

## Success Criteria
${task.successCriteria}
`;
```

### Effort Scaling

Embed scaling rules in prompts:

```typescript
const effortRules = `
Query complexity → Agent allocation:
- Simple factual question → 1 agent, direct answer
- Multi-part question → 2-3 agents, parallel search
- Complex research → 5-10 agents, breadth-first then depth
- Comprehensive analysis → 10+ agents, full exploration
`;
```

### Breadth-First Strategy

Start broad, then narrow:

```typescript
async function research(query: string) {
  // Phase 1: Broad exploration
  const broadResults = await Promise.all([
    search(query + ' overview'),
    search(query + ' examples'),
    search(query + ' alternatives'),
  ]);

  // Phase 2: Narrow focus on promising leads
  const leads = identifyPromising(broadResults);
  const deepResults = await Promise.all(
    leads.map(lead => deepDive(lead))
  );

  return synthesize(broadResults, deepResults);
}
```

## Error Handling

### Resume Mechanisms

```typescript
class AgentExecution {
  async run() {
    while (!this.complete) {
      try {
        await this.step();
        await this.checkpoint();
      } catch (error) {
        if (this.canRetry(error)) {
          await this.restoreFromCheckpoint();
          continue;
        }
        throw error;
      }
    }
  }
}
```

### Timeout Handling

```typescript
const result = await Promise.race([
  subagent.run(task),
  timeout(30000).then(() => ({ timeout: true })),
]);

if (result.timeout) {
  return { partial: subagent.getPartialResults() };
}
```

## Evaluation

### Metrics

| Dimension | Measurement |
|-----------|-------------|
| Factual accuracy | LLM-as-judge, 0.0-1.0 |
| Citation accuracy | Source verification |
| Completeness | Coverage of query aspects |
| Source quality | Relevance and authority |
| Tool efficiency | Tools used vs. necessary |

### Human Evaluation

Automated evaluation misses:
- Source selection biases
- Subtle reasoning errors
- User intent mismatches

Regular human review catches these edge cases.
