---
name: arch-go
description: Use this skill whenever the user asks to create, refactor, split, regroup, index, or evaluate Go packages by architecture, especially handlers, repositories, services, jobs, workers, schedulers, or modules that may grow or mix responsibilities. Use it even when the user only hints at package organization, domain boundaries, subpackages, expose.go facades, flat files with prefixes, or "cleaning up" Go module structure.
---

# Architecture Go

Use this skill as a contract for Go architecture work. Its job is to make package structure predictable before code moves or new modules are added.

## Contract

Before implementing or refactoring a Go module, identify:

- The domain the package owns.
- The real subdomains inside that domain.
- The responsibilities that deserve separate Go packages or files.
- The public or internal contracts that must remain stable.
- The smallest verification rule that can prove the architecture stayed clean.

Prefer concrete package boundaries over naming conventions. A flat directory with many files sharing prefixes is a signal to evaluate subpackages when those prefixes represent real responsibilities.

## State-Dependent Behavior

Read [references/state-pattern.md](references/state-pattern.md) before designing or refactoring behavior when one or more of these signals exist:

- Behavior changes according to an internal state and operations can transition that state.
- Multiple methods repeat conditionals over the same state values.
- A conditional flow has more than three state-related branches and is becoming difficult to extend or test independently.

Treat branch count as a signal to evaluate the pattern, not as a mandate. Keep guard clauses, a typed `switch`, or a small conditional when they express the behavior more clearly and do not model state-specific operations and transitions.

## Internal Package Layout

For Go applications that use an `internal/` tree, first preserve the project's major responsibility layers when they exist. A common baseline is:

```text
internal
├── app.go
├── handler
├── jobs
├── models
├── repository
└── service
```

Treat these directories as top-level responsibility patterns:

- `app.go` wires configuration, dependencies, bootstrapping, and application composition.
- `handler` owns transport entrypoints such as HTTP handlers, route registration, request parsing, and response shaping.
- `service` owns business use cases, orchestration, and domain workflows.
- `repository` owns persistence access when it adds value beyond direct model or ORM usage.
- `models` owns data structures, ORM models, persistence shapes, and shared domain entities when that is the project's pattern.
- `jobs` owns background work, scheduled tasks, workers, subscribers, dispatchers, and maintenance flows.

Inside each responsibility layer, split again by domain, subdomain, or real responsibility when the package starts mixing concerns. For example, prefer `internal/jobs/product`, `internal/jobs/download`, or `internal/handler/stock` when those groups own different reasons to change.

Do not flatten everything into `internal/` by domain if the project already uses responsibility layers. Do not keep a responsibility layer flat when its files are only separated by prefixes that reveal real subgroups.

## Productive CLI Entrypoints

For this repository, the productive Go CLI must have a single startup entrypoint:

- Root `main.go` is the only productive `func main` allowed.
- Root `main.go` must only orchestrate startup and delegate command registration/execution to `cmd/cli`.
- `cmd/cli` must be an importable package, not `package main`.
- New productive commands must be registered inside `cmd/cli` and split by responsibility when they grow.
- Isolation, diagnostic, or test-only entrypoints may exist outside the productive flow only when they are clearly separated under non-productive paths such as `cmd/isolation`, `cmd/test_*`, or `test/`.

## Allowed Actions

- Create real Go subpackages when they map to domain, subdomain, or responsibility boundaries.
- Preserve established `internal/` responsibility layers such as `handler`, `service`, `repository`, `models`, and `jobs` when they are part of the project architecture.
- Keep a root package as a facade or orchestration layer when it preserves compatibility.
- Use `expose.go` for centralized exports only; keep business logic in the owning subpackage.
- Add architecture tests when structure needs to stay enforced over time.
- Preserve existing public APIs unless the requested change requires a new contract.
- Move imports surgically and keep changes scoped to the architecture request.
- Use strongly typed functions, structs, and interfaces instead of `any`, `map[string]any`, or stringly typed coordination.

## Forbidden Actions

- Do not group by filename prefix when a nested package structure is clearer and compatible with the project.
- Do not collapse established `internal/` responsibility layers into a single domain-only tree unless the user explicitly asks for that architecture.
- Do not create generic packages such as `common`, `utils`, `helpers`, or `scheduler` unless they own a precise responsibility that cannot belong to a domain package.
- Do not put business logic in root facade files.
- Do not create abstractions for a single use unless they remove real complexity or match an existing project pattern.
- Do not change public contracts, database behavior, HTTP routes, job names, or scheduler semantics as part of a structural refactor unless explicitly required.
- Do not move unrelated files or clean unrelated technical debt.
- Do not add new productive `package main` entrypoints outside root `main.go`.

## Workflow

1. Read the local project rules before editing.
2. Inspect the current package shape, imports, tests, and entrypoints.
3. Detect state-dependent behavior and read the state-pattern reference when its signals apply.
4. Classify responsibilities by domain and subdomain before choosing directories.
5. Define the behavior and public contracts that must remain unchanged; identify initialization order, side effects, registrations, and compatibility constraints before moving code.
6. Write the smallest architecture rule or unit test first when the project expects test-first changes or when the boundary is easy to regress.
7. Implement package moves or new modules by responsibility, preserving behavior and changing only what the architecture request requires.
8. Keep root files limited to facades, registration, orchestration, or compatibility wrappers.
9. Avoid splitting solely by file size; split when the file mixes responsibilities or a real package boundary improves ownership and maintenance.
10. Run `goimports` on touched Go files when available.
11. Run relevant Go tests when feasible and report any skipped verification.

## Effective code-line count

Before expanding a Go file near the repository limit, run:

```bash
bash .agents/skills/arch-go/scripts/count_code_lines.sh <directorio-go> [limite]
```

The script scans `*.go`, excludes test files and test-data directories, ignores blank lines and Go comments, and preserves comment markers inside strings, runes, and raw strings. It reports each file and exits with failure when any file exceeds the configured limit; the default is `300`.

## Go Boundary Guidelines

- Use package names that describe responsibility, not mechanism.
- Split a package when independent responsibilities have different reasons to change.
- Keep cross-package APIs narrow and typed.
- Prefer package-level functions for isolated registration or execution boundaries when a shared receiver would force an artificial dependency.
- In Go, methods cannot be added to a type from another package; do not design a split that depends on that.
- Avoid import cycles by moving shared contracts upward only when they are real contracts, not convenience helpers.

## Facade Pattern

Use a root `expose.go` when callers need a stable import path while implementation moves into subpackages.

The facade may:

- Re-export types or constructors.
- Register subdomain handlers or jobs.
- Delegate to subpackage functions.
- Hold compatibility wrappers.

The facade must not:

- Own business rules.
- Accumulate unrelated scheduling, handler, repository, or worker logic.
- Become a dumping ground for cross-domain helpers.

## Verification

After changes, verify the architecture with the strongest feasible checks:

- Confirm root packages contain only allowed facade or orchestration files.
- Confirm root `main.go` is the only productive CLI starter and `cmd/cli` remains importable.
- Search for stale imports from old flat paths.
- Search for generic package names introduced by the change.
- Run `go test ./...` or a narrower relevant test command when full tests are not practical.
- Confirm no touched file violates the repository's file-size rules.
- Report any test, formatter, or architecture check that could not be run.

## Expected Output

When reporting back, include:

- The domain and subdomains chosen.
- The package structure created or changed.
- The public contracts preserved or intentionally changed.
- The verification commands run and their result.
- Any remaining architectural risk or follow-up.

## Examples

Input: "Regroup internal/jobs; the scheduler is too generic."

Expected behavior: identify job domains and responsibilities, create subpackages such as worker enqueue, product, download, or user agent when those are real domains, and keep the root package as a facade only.

Input: "This handler package is getting flat."

Expected behavior: inspect routes and responsibilities, split by handler domain or subdomain, preserve registration through a root facade, and add an architecture test if the flat layout could easily return.

Input: "Create a new repository module."

Expected behavior: decide whether a repository adds value, place it under the domain it serves, use concrete types, and avoid a generic repository package unless the project already owns that pattern.
