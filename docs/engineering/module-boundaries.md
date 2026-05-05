# Pine Connect Module Boundaries

## Runtime Shape

Pine Connect starts as a modular monolith. Deployable apps live in `apps/*`. Reusable internal modules live in `packages/*`. Each package owns one responsibility and exposes a small public API through `src/index.ts`.

## Dependency Direction

```text
apps/api
  -> packages/config
  -> packages/db

apps/web
  -> packages/config when server-side runtime config is required

packages/db
  -> packages/config for database URL loading in CLI entry points

packages/config
  -> external validation libraries only
```

## Route And Service Rule

Routes parse requests and call application services. Routes do not own business decisions, permission checks, provider token handling, or external MCP routing. Those responsibilities are added through focused packages in later slices.

## Documentation Rule

Every exported function, interface, class, and cross-package type must have TSDoc that explains its purpose. Comments are reserved for policy-heavy, security-sensitive, concurrency-sensitive, and non-obvious implementation choices.

## Split-Ready Design

Packages must avoid hidden global state and hardcoded environment assumptions. Future service extraction should be possible by moving a package behind HTTP, queue, or RPC adapters without rewriting domain logic.
