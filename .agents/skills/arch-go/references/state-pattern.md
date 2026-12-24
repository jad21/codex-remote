# State Pattern in Go

Use this reference to evaluate and implement behavior whose rules and valid transitions depend on an object's current state. The objective is to isolate state-specific business rules without replacing clear, ordinary conditionals with unnecessary abstractions.

## Decision Rule

Consider the State pattern when one or more of these signals exist:

- The same operation behaves differently according to internal state.
- Operations cause explicit transitions between states.
- Multiple methods repeat conditionals over the same state values.
- A flow has more than three state-related branches and adding a state requires editing several existing branches.

The number of branches is only a signal. Prefer a typed `switch`, guard clauses, or a small conditional when the logic is local, has no meaningful transitions, and remains easier to read and test in that form.

Before choosing the pattern, identify:

- The domain object that owns the lifecycle.
- The valid states and strongly typed representation of each state.
- The operations whose behavior changes by state.
- The allowed transitions and invalid-operation errors.
- The public contract and persistence shape that must remain stable.

## Architecture

- `State` declares the smallest behavior shared by every concrete state.
- Concrete states own the rules and valid transitions for one state.
- `Context` owns the current state and delegates operations to it.
- Persistence mapping stays at the boundary when the stored status is a string or numeric value; domain behavior should use typed states as early as practical.

Place state contracts and implementations in the domain or subdomain that owns the lifecycle. Split concrete states into separate files or a nested package only when their size or independent reasons to change justify it. Do not create a generic state framework for one workflow.

## Typed Go Structure

```go
package workflow

import "errors"

var ErrStateNotConfigured = errors.New("state not configured")

// State defines the behavior that varies across workflow states.
type State interface {
	Execute(*Context) error
}

// Context owns the current state and delegates state-dependent behavior.
type Context struct {
	current State
}

// NewContext creates a workflow with an explicit initial state.
func NewContext(initial State) *Context {
	return &Context{current: initial}
}

// SetState performs an explicit transition selected by the current state.
func (c *Context) SetState(next State) {
	c.current = next
}

// Request delegates behavior and rejects an unconfigured workflow.
func (c *Context) Request() error {
	if c.current == nil {
		return ErrStateNotConfigured
	}

	return c.current.Execute(c)
}

// StateA owns the rules and transition for state A.
type StateA struct{}

// Execute performs state A behavior and transitions to state B.
func (StateA) Execute(c *Context) error {
	// The transition stays beside the rule that authorizes it.
	c.SetState(StateB{})
	return nil
}

// StateB owns behavior for state B without adding unrelated transitions.
type StateB struct{}

// Execute performs state B behavior.
func (StateB) Execute(*Context) error {
	return nil
}
```

Adapt the interface to real domain operations. Prefer meaningful methods such as `Approve`, `Cancel`, or `Disburse` over a generic `Execute` when callers already express those use cases. Keep interfaces narrow; split unrelated operation groups instead of forcing every state to implement a large artificial contract.

## Transition Rules

- Keep transition authorization with the state-specific business rule.
- Return typed or sentinel errors for invalid operations; do not silently ignore them.
- Do not expose unrestricted state mutation when transitions must preserve invariants.
- Separate persistence from transition decisions so tests do not require a database.
- Preserve the existing serialized status contract unless a migration is explicitly required.
- Make concurrent access explicit. The pattern does not make state mutation thread-safe by itself.

## Test-First Verification

Write the state and transition rules before implementation. Each test must include a comment block describing its objective.

Cover at minimum:

- Each concrete state's valid operation and resulting state.
- Invalid operations and their exact error contract.
- The initial state and unconfigured-context behavior when applicable.
- Public or persisted status compatibility.
- Repeated or concurrent requests when the domain permits them.

Prefer table-driven tests when several states share the same operation contract. Test observable state and returned errors rather than concrete implementation details or interaction counts.

## Expected Benefits

- State-specific rules and transitions become independently testable.
- Adding a real state avoids editing scattered conditional chains.
- The context remains focused on delegation and lifecycle ownership.
- Business rules no longer depend on repeated string comparisons.

These benefits must outweigh the added types and indirection. If they do not, retain the simpler conditional structure.
