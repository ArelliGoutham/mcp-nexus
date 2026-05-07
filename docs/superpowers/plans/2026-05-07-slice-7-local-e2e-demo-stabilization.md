# Slice 7 Local E2E Demo Stabilization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the current local Pine Connect demo path reliable and presentable before adding external provider OAuth, vault, and permission persistence.

**Architecture:** Keep this as a stabilization slice over the existing modular monolith. Do not introduce provider-token storage, durable user-connector records, or partner MCP routing; instead, make the existing local dev-auth, connector portal, MCP OAuth, deep-link, and seeded local registry paths work together repeatably from `main`.

**Tech Stack:** TypeScript, Fastify, Next.js App Router, Vitest, PostgreSQL/Kysely, Redis, local dev-auth, MCP SDK, Node.js smoke script.

---

## Required Repo Standards

Every implementation agent must read and follow:

- `docs/engineering/agent-development-process.md`
- `docs/engineering/module-boundaries.md`
- `docs/product/2026-05-05-pine-connect-product.md`
- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/superpowers/specs/2026-05-06-phase-1-mcp-gateway-architecture-design.md`
- `docs/development/local-runtime.md`
- `docs/development/auth-local-testing.md`
- `docs/development/mcp-local-testing.md`

Required gates for every task:

- TDD red, green, refactor.
- Focused tests before broad tests.
- Audit eligibility check.
- Observability eligibility check.
- Code quality and module-boundary check.
- Final verification before completion claims.

Each task completion report must include:

```text
Audit eligibility: applicable/not applicable
Audit compliance: passed/not applicable
Observability eligibility: applicable/not applicable
Observability compliance: passed/not applicable
```

## Scope Boundary

Build in this slice:

- Local auth page behavior that matches `AUTH_MODE`.
- Local dev-auth form redirect to the connector portal.
- Browser-safe handling for local API/web loopback host mismatches.
- Better connector portal states for local runtime failures and empty local catalog.
- Stale user-visible slice-number copy removed from connector action pages.
- A repeatable local smoke command that proves health, dev-auth, session, connector catalog, `/mcp`, management tools, deep-link creation, and deep-link consumption.
- Documentation updates for the exact local demo path.

Do not build in this slice:

- Full Keycloak callback persistence.
- External provider OAuth callback handling.
- Provider token vault.
- Durable provider connection records.
- Durable per-tool permission grants.
- Partner-hosted MCP tool proxy routing.
- Admin registry mutation screens.

## File Structure

Modify:

- `.env.example` - add browser-safe auth mode config for the web app.
- `package.json` - add a local smoke script.
- `apps/api/src/routes/auth-route.ts` - redirect form-based local dev-auth to `/connectors`.
- `apps/api/src/__tests__/auth-route.test.ts` - cover the local redirect and safe auth-mode behavior.
- `apps/web/src/lib/public-runtime-config.ts` - expose public auth mode and loopback mismatch helpers.
- `apps/web/src/app/auth/pine-connect/page.tsx` - render auth actions based on local public auth mode.
- `apps/web/src/app/auth/pine-connect/page.test.tsx` - cover dev and Keycloak mode auth-page behavior.
- `apps/web/src/lib/connector-api-client.ts` - return safer browser messages for local API failures.
- `apps/web/src/components/connector-catalog-view.tsx` - show stable authenticated empty/error states.
- `apps/web/src/components/__tests__/connector-catalog-view.test.tsx` - cover local failure and empty states.
- `apps/web/src/components/connector-action-view.tsx` - remove stale slice-number copy from deferred action states.
- `apps/web/src/components/__tests__/connector-action-view.test.tsx` - cover stable deferred action copy.
- `docs/development/local-runtime.md` - add the local E2E smoke path.
- `docs/development/auth-local-testing.md` - clarify local dev-auth versus Keycloak mode.
- `docs/development/mcp-local-testing.md` - link the smoke command to MCP OAuth/manual checks.
- `docs/product/2026-05-05-pine-connect-phase-tracker.md` - mark Slice 7 complete after final verification.

Create:

- `scripts/smoke/local-e2e-demo-smoke.mjs` - local runtime smoke script.

## Task 1: Align Local Auth Mode UX

**Files:**

- Modify: `.env.example`
- Modify: `apps/web/src/lib/public-runtime-config.ts`
- Modify: `apps/web/src/app/auth/pine-connect/page.tsx`
- Test: `apps/web/src/app/auth/pine-connect/page.test.tsx`

- [ ] **Step 1: Write failing auth-page tests for dev mode**

Add tests proving the local auth page does not offer Keycloak actions when the public auth mode is `dev`:

```ts
it('renders local dev-auth as the primary account action when public auth mode is dev', async () => {
  process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

  const element = await PineConnectAuthPage({
    searchParams: Promise.resolve({
      client_name: 'ChatGPT',
      redirect_uri: 'https://chat.openai.com/aip/plugin',
    }),
  });

  render(element);

  expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Create account' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Continue as local test user' })).toBeTruthy();
});
```

Add a second test proving Keycloak mode hides local dev-auth:

```ts
it('renders Keycloak actions without local dev-auth when public auth mode is keycloak', async () => {
  process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

  const element = await PineConnectAuthPage({
    searchParams: Promise.resolve({
      client_name: 'ChatGPT',
      redirect_uri: 'https://chat.openai.com/aip/plugin',
    }),
  });

  render(element);

  expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
    '/auth/keycloak/start?mode=login',
  );
  expect(screen.getByRole('link', { name: 'Create account' }).getAttribute('href')).toContain(
    '/auth/keycloak/start?mode=register',
  );
  expect(screen.queryByRole('button', { name: 'Continue as local test user' })).toBeNull();
});
```

- [ ] **Step 2: Run the focused web auth-page test and confirm red**

Run:

```bash
pnpm --filter @pine-connect/web test -- src/app/auth/pine-connect/page.test.tsx
```

Expected: FAIL because `NEXT_PUBLIC_AUTH_MODE` is not read and both Keycloak links plus local dev-auth always render.

- [ ] **Step 3: Add public auth-mode runtime config**

In `apps/web/src/lib/public-runtime-config.ts`, add:

```ts
export type PublicAuthMode = 'dev' | 'keycloak';

/**
 * Returns the browser-safe auth mode used to choose local demo versus Keycloak actions.
 */
export function getPublicAuthMode(): PublicAuthMode {
  const rawMode = process.env.NEXT_PUBLIC_AUTH_MODE ?? 'keycloak';
  return rawMode === 'dev' ? 'dev' : 'keycloak';
}
```

In `.env.example`, add:

```dotenv
NEXT_PUBLIC_AUTH_MODE=dev
```

- [ ] **Step 4: Render auth actions by public auth mode**

In `apps/web/src/app/auth/pine-connect/page.tsx`:

- Import `getPublicAuthMode`.
- Compute `const publicAuthMode = getPublicAuthMode();`.
- Render the Keycloak link section only when `publicAuthMode === 'keycloak'`.
- Render the local dev-auth form only when `publicAuthMode === 'dev'`.

The form action remains:

```tsx
<form className="dev-auth-form" action={`${apiBaseUrl}/auth/dev/continue`} method="post">
```

- [ ] **Step 5: Run focused web tests and confirm green**

Run:

```bash
pnpm --filter @pine-connect/web test -- src/app/auth/pine-connect/page.test.tsx
pnpm --filter @pine-connect/web typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit auth-page mode alignment**

Run:

```bash
git add .env.example apps/web/src/lib/public-runtime-config.ts apps/web/src/app/auth/pine-connect/page.tsx apps/web/src/app/auth/pine-connect/page.test.tsx
git commit -m "fix: align local auth page with auth mode"
```

Audit eligibility: applicable because this changes auth entry behavior.
Audit compliance: passed if no auth tokens, raw codes, passwords, or session values are added to UI or logs.
Observability eligibility: not applicable because this is browser rendering logic only.
Observability compliance: not applicable.

## Task 2: Redirect Local Dev-Auth To Connector Portal

**Files:**

- Modify: `apps/api/src/routes/auth-route.ts`
- Test: `apps/api/src/__tests__/auth-route.test.ts`

- [ ] **Step 1: Write the failing redirect test**

Update the existing form-encoded local dev-auth test so it expects the connector portal route:

```ts
expect(response.headers.location).toBe('http://localhost:3000/connectors');
```

- [ ] **Step 2: Run focused API auth tests and confirm red**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/auth-route.test.ts
```

Expected: FAIL because form local dev-auth currently redirects to `APP_BASE_URL` root.

- [ ] **Step 3: Implement explicit connector redirect**

In `apps/api/src/routes/auth-route.ts`, replace:

```ts
return reply.redirect(config.urls.appBaseUrl);
```

with:

```ts
return reply.redirect(new URL('/connectors', config.urls.appBaseUrl).toString());
```

- [ ] **Step 4: Run focused API auth tests and confirm green**

Run:

```bash
pnpm --filter @pine-connect/api test -- src/__tests__/auth-route.test.ts
pnpm --filter @pine-connect/api typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit local dev-auth redirect**

Run:

```bash
git add apps/api/src/routes/auth-route.ts apps/api/src/__tests__/auth-route.test.ts
git commit -m "fix: redirect local dev auth to connector portal"
```

Audit eligibility: applicable because this changes auth completion behavior.
Audit compliance: passed if existing local dev-auth audit events still fire and no sensitive response fields are introduced.
Observability eligibility: applicable because this changes request handling.
Observability compliance: passed if request IDs and existing Fastify logging remain intact and no secrets are logged.

## Task 3: Improve Connector Portal Local Failure States And Deferred Copy

**Files:**

- Modify: `apps/web/src/lib/connector-api-client.ts`
- Modify: `apps/web/src/components/connector-catalog-view.tsx`
- Modify: `apps/web/src/components/connector-action-view.tsx`
- Test: `apps/web/src/components/__tests__/connector-catalog-view.test.tsx`
- Test: `apps/web/src/components/__tests__/connector-action-view.test.tsx`

- [ ] **Step 1: Write failing UI tests for API unavailable and empty catalog**

Add a test where `fetch` rejects for `/auth/session`:

```ts
it('shows a stable local API unavailable message when the session check cannot reach the API', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('fetch failed'))));

  render(<ConnectorCatalogView />);

  expect(await screen.findByText('Pine Connect API is unavailable. Try again shortly.')).toBeTruthy();
});
```

Add a test where the user is authenticated and catalog is empty:

```ts
it('shows an authenticated empty catalog state', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            user: {
              id: '11111111-1111-4111-8111-111111111111',
              email: 'local-user@pineconnect.local',
              displayName: 'Local Test User',
              roles: ['end_user'],
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ categories: [] }), { status: 200 })),
  );

  render(<ConnectorCatalogView />);

  expect(await screen.findByText('No connectors are available in this environment.')).toBeTruthy();
});
```

Add action-view assertions that deferred states do not mention old slice numbers:

```ts
expect(await screen.findByText('Connector authorization can start here. Provider token storage is not enabled in this local demo.')).toBeTruthy();
expect(screen.queryByText(/Slice 6/u)).toBeNull();
```

- [ ] **Step 2: Run focused web catalog tests and confirm red**

Run:

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-catalog-view.test.tsx
```

Expected: FAIL because generic API errors and empty catalog states are not handled with these messages.

- [ ] **Step 3: Add safe local API unavailable message**

In `apps/web/src/lib/connector-api-client.ts`, update `getConnectorApiErrorMessage`:

```ts
export function getConnectorApiErrorMessage(error: unknown): string {
  if (error instanceof ConnectorApiError) {
    return error.userMessage;
  }

  if (error instanceof TypeError) {
    return 'Pine Connect API is unavailable. Try again shortly.';
  }

  return genericConnectorApiErrorMessage;
}
```

Do not include raw network error messages in the UI.

- [ ] **Step 4: Add authenticated empty catalog state**

In `apps/web/src/components/connector-catalog-view.tsx`, before rendering connector groups:

```tsx
if (catalog.categories.length === 0) {
  return (
    <UserPortalShell>
      <header className="workspace-header">
        <p className="eyebrow">User portal</p>
        <h2>Connectors</h2>
      </header>
      <p className="muted">No connectors are available in this environment.</p>
    </UserPortalShell>
  );
}
```

- [ ] **Step 5: Remove stale slice-number action copy**

In `apps/web/src/components/connector-action-view.tsx`, replace:

```ts
const connectSuccessMessage =
  'Connector authorization can start here. Provider token storage arrives in Slice 6.';
const permissionsSuccessMessage =
  'Tool permissions can be reviewed here. Permission persistence arrives in Slice 6.';
```

with:

```ts
const connectSuccessMessage =
  'Connector authorization can start here. Provider token storage is not enabled in this local demo.';
const permissionsSuccessMessage =
  'Tool permissions can be reviewed here. Permission persistence is not enabled in this local demo.';
```

- [ ] **Step 6: Run focused web tests and confirm green**

Run:

```bash
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-catalog-view.test.tsx
pnpm --filter @pine-connect/web test -- src/components/__tests__/connector-action-view.test.tsx
pnpm --filter @pine-connect/web typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit connector portal failure states**

Run:

```bash
git add apps/web/src/lib/connector-api-client.ts apps/web/src/components/connector-catalog-view.tsx apps/web/src/components/connector-action-view.tsx apps/web/src/components/__tests__/connector-catalog-view.test.tsx apps/web/src/components/__tests__/connector-action-view.test.tsx
git commit -m "fix: stabilize connector portal local states"
```

Audit eligibility: not applicable because this only changes safe UI display states.
Audit compliance: not applicable.
Observability eligibility: not applicable because this only changes client-side rendering.
Observability compliance: not applicable.

## Task 4: Add Local E2E Demo Smoke Command

**Files:**

- Create: `scripts/smoke/local-e2e-demo-smoke.mjs`
- Modify: `package.json`

- [ ] **Step 1: Create the local smoke script**

Create `scripts/smoke/local-e2e-demo-smoke.mjs`:

```js
const apiBaseUrl = process.env.API_PUBLIC_URL ?? 'http://localhost:4000';
const mcpUrl = process.env.MCP_PUBLIC_URL ?? `${apiBaseUrl.replace(/\/$/u, '')}/mcp`;

async function main() {
  await expectJson(`${apiBaseUrl}/health`, undefined, (body) => body.status === 'ok');

  const authResponse = await fetch(`${apiBaseUrl}/auth/dev/continue`, {
    body: JSON.stringify({
      clientName: 'Local E2E Smoke',
      clientType: 'local_test',
      requestedScopes: ['mcp:tools'],
    }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });
  assert(authResponse.ok, 'local dev-auth should succeed');
  const sessionCookie = readSessionCookie(authResponse);
  assert(sessionCookie.length > 0, 'local dev-auth should set a session cookie');

  await expectJson(
    `${apiBaseUrl}/auth/session`,
    { headers: { cookie: `pine_connect_session=${sessionCookie}` } },
    (body) => body.authenticated === true && body.user?.email === 'local-user@pineconnect.local',
  );

  await expectJson(
    `${apiBaseUrl}/connectors/catalog`,
    { headers: { cookie: `pine_connect_session=${sessionCookie}` } },
    (body) =>
      Array.isArray(body.categories) &&
      body.categories.some((category) =>
        category.providers?.some((provider) =>
          provider.connectors?.some(
            (connector) =>
              connector.providerSlug === 'local_test' && connector.mcpServerSlug === 'echo',
          ),
        ),
      ),
  );

  await expectMcp(sessionCookie, {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/list',
    params: {},
  }, (body) =>
    Array.isArray(body.result?.tools) &&
    body.result.tools.some((tool) => tool.name === 'list_connectors'),
  );

  const linkResponse = await expectMcp(sessionCookie, {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'start_connector_connection',
      arguments: {
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
      },
    },
  }, (body) => typeof body.result?.structuredContent?.connectionUrl === 'string');

  const connectionUrl = new URL(linkResponse.result.structuredContent.connectionUrl);
  const deepLinkSession = connectionUrl.searchParams.get('session');
  assert(deepLinkSession, 'connection deep link should contain a session token');

  await expectJson(
    `${apiBaseUrl}/connector-deep-links/consume`,
    {
      body: JSON.stringify({
        action: 'connect_connector',
        providerSlug: 'local_test',
        mcpServerSlug: 'echo',
        session: deepLinkSession,
      }),
      headers: {
        'content-type': 'application/json',
        cookie: `pine_connect_session=${sessionCookie}`,
      },
      method: 'POST',
    },
    (body) => body.valid === true && body.action === 'connect_connector',
  );

  console.log('Pine Connect local E2E smoke passed');
}

async function expectJson(url, init, predicate) {
  const response = await fetch(url, init);
  const body = await response.json();
  assert(response.ok, `${url} should return 2xx`);
  assert(predicate(body), `${url} response did not match expected shape`);
  return body;
}

async function expectMcp(sessionCookie, payload, predicate) {
  return expectJson(
    mcpUrl,
    {
      body: JSON.stringify(payload),
      headers: {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${sessionCookie}`,
        'content-type': 'application/json',
      },
      method: 'POST',
    },
    predicate,
  );
}

function readSessionCookie(response) {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = /pine_connect_session=([^;]+)/u.exec(setCookie);
  return match?.[1] ?? '';
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
```

- [ ] **Step 2: Add root smoke script**

In `package.json`, add:

```json
"smoke:local": "node scripts/smoke/local-e2e-demo-smoke.mjs"
```

- [ ] **Step 3: Run smoke command against running local services**

Start dependencies and apps in separate terminals:

```bash
cp .env.example .env
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
set -a; . ./.env; set +a; pnpm db:seed:registry
set -a; . ./.env; set +a; pnpm dev:api
set -a; . ./.env; set +a; pnpm dev:web
```

Then run:

```bash
set -a; . ./.env; set +a; pnpm smoke:local
```

Expected:

```text
Pine Connect local E2E smoke passed
```

- [ ] **Step 4: Commit local smoke command**

Run:

```bash
git add package.json scripts/smoke/local-e2e-demo-smoke.mjs
git commit -m "test: add local e2e demo smoke"
```

Audit eligibility: applicable because the smoke covers auth, catalog, MCP helper, and deep-link paths.
Audit compliance: passed if the smoke does not print tokens, cookies, deep-link session values, or raw response bodies.
Observability eligibility: applicable because the smoke verifies request-handling paths.
Observability compliance: passed if failures print only safe high-level assertions.

## Task 5: Update Local Demo Documentation

**Files:**

- Modify: `docs/development/local-runtime.md`
- Modify: `docs/development/auth-local-testing.md`
- Modify: `docs/development/mcp-local-testing.md`

- [ ] **Step 1: Document the local demo command sequence**

In `docs/development/local-runtime.md`, add a `Local E2E Demo Smoke` section with:

```bash
cp .env.example .env
pnpm install
pnpm docker:up
set -a; . ./.env; set +a; pnpm db:migrate
set -a; . ./.env; set +a; pnpm db:seed:registry
set -a; . ./.env; set +a; pnpm dev:api
set -a; . ./.env; set +a; pnpm dev:web
set -a; . ./.env; set +a; pnpm smoke:local
```

Document that the expected local connector is `local_test/echo`.

- [ ] **Step 2: Clarify local auth-mode behavior**

In `docs/development/auth-local-testing.md`, clarify:

```markdown
When `NEXT_PUBLIC_AUTH_MODE=dev`, the web auth page shows the local test-user path and does not start Keycloak. When `NEXT_PUBLIC_AUTH_MODE=keycloak`, the web auth page shows Keycloak sign-in and create-account links and does not show local dev-auth.
```

Keep the existing note that full Keycloak callback persistence remains deferred.

- [ ] **Step 3: Link MCP smoke coverage**

In `docs/development/mcp-local-testing.md`, add:

```markdown
For a quick local verification before manual MCP OAuth testing, run `pnpm smoke:local`. The smoke command covers local dev-auth, authenticated catalog access, MCP `tools/list`, management deep-link creation, and deep-link consumption for `local_test/echo`.
```

- [ ] **Step 4: Commit local demo docs**

Run:

```bash
git add docs/development/local-runtime.md docs/development/auth-local-testing.md docs/development/mcp-local-testing.md
git commit -m "docs: add local e2e demo smoke path"
```

Audit eligibility: not applicable because this is documentation-only.
Audit compliance: not applicable.
Observability eligibility: not applicable because this is documentation-only.
Observability compliance: not applicable.

## Task 6: Final Verification And Tracker Update

**Files:**

- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`

- [ ] **Step 1: Run full verification**

Run:

```bash
pnpm verify
```

Expected: PASS.

- [ ] **Step 2: Run local smoke verification**

With Docker dependencies plus API and web running:

```bash
set -a; . ./.env; set +a; pnpm smoke:local
```

Expected:

```text
Pine Connect local E2E smoke passed
```

- [ ] **Step 3: Update phase tracker**

In `docs/product/2026-05-05-pine-connect-phase-tracker.md`, mark:

```markdown
- [x] Stabilize local E2E demo path.
```

Keep these unchecked:

```markdown
- [ ] Complete full Keycloak callback persistence.
- [ ] Validate local no-auth MCP in local/dev.
- [ ] Validate live Swiggy MCP.
```

- [ ] **Step 4: Run documentation diff review**

Run:

```bash
git diff -- docs/product/2026-05-05-pine-connect-phase-tracker.md docs/development/local-runtime.md docs/development/auth-local-testing.md docs/development/mcp-local-testing.md
```

Expected: documentation reflects only Slice 7 stabilization completion and local demo commands.

- [ ] **Step 5: Commit final tracker update**

Run:

```bash
git add docs/product/2026-05-05-pine-connect-phase-tracker.md
git commit -m "docs: mark local e2e demo stabilization complete"
```

- [ ] **Step 6: Final completion report**

Report:

```text
Files changed:
Behavior implemented:
Tests and checks run:
Audit eligibility: applicable
Audit compliance: passed
Observability eligibility: applicable
Observability compliance: passed
Working tree:
Residual risk:
```

Residual risk must mention that full Keycloak callback persistence, external provider OAuth, token vault, durable user connections, durable per-tool permissions, partner MCP routing, and Swiggy validation remain future work.
