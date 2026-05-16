# Slice 47 User Marketplace Discovery And Listing Detail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` to implement this plan task-by-task. Inline implementation is not allowed for this Phase 5 slice unless the user explicitly overrides the phase rule. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let authenticated end users browse published, policy-visible marketplace listings and continue through existing connector detail, connection, and permission flows.

**Architecture:** Add a dedicated end-user marketplace read path instead of reusing developer/admin review services. The route calls a user marketplace service, which applies a visibility policy and repository safe projection before returning only user-safe DTOs. The customer portal gets marketplace list/detail pages that render live API data and link into existing connector routes.

**Tech Stack:** TypeScript, Fastify, Next.js App Router, React, PostgreSQL/Kysely, Zod, OpenAPI, Vitest, Testing Library, Docusaurus, Pine Connect audit/logging/masking conventions.

---

## Design And Process Inputs

- Design spec: `docs/superpowers/specs/2026-05-16-slice-47-user-marketplace-discovery-design.md`
- Phase roadmap: `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
- Product doc: `docs/product/2026-05-15-pine-connect-phase-5-marketplace-commercialization.md`
- Core product doc: `docs/product/2026-05-05-pine-connect-product.md`
- Phase tracker: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Agent process: `docs/engineering/agent-development-process.md`

## Subagent Execution Contract

Each task below must use one worker subagent and one independent review subagent.

1. Worker reads the design spec, this plan, the listed source files, and `docs/engineering/agent-development-process.md`.
2. Worker writes failing tests first.
3. Worker runs the focused tests and records the expected failure.
4. Worker implements the smallest coherent change in the owned files.
5. Worker runs focused verification.
6. Review subagent checks:
   - spec compliance;
   - TDD evidence;
   - code quality and architecture boundaries;
   - audit eligibility and compliance;
   - observability eligibility and compliance;
   - security/RBAC/masking compliance;
   - absence of hardcoded changing values.
7. Main agent integrates, updates the plan checkboxes, and commits the task before starting the next task.

Workers are not alone in the codebase. They must not revert unrelated edits, and they must adjust around prior task changes.

## File Ownership Map

### Persistence And Safe Projection

- Modify: `packages/db/src/developer/kysely-marketplace-listing-repository.ts`
- Modify: `packages/db/src/index.ts`
- Test: `packages/db/src/__tests__/marketplace-listing-repository.test.ts`

Responsibility: Add user marketplace safe read types and repository methods that return only published listing safe fields plus availability counts.

### API Marketplace Service And Route

- Create: `apps/api/src/marketplace/user-marketplace-service.ts`
- Create: `apps/api/src/marketplace/user-marketplace-audit.ts`
- Create: `apps/api/src/routes/marketplace-route.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Test: `apps/api/src/__tests__/user-marketplace-route.test.ts`

Responsibility: Authenticate end users, apply marketplace visibility/availability policy, map safe DTOs, emit required deny audits, and register OpenAPI-covered HTTP routes.

### Customer Web Client And Shell

- Create: `apps/web/src/lib/marketplace-api-client.ts`
- Modify: `apps/web/src/components/user-portal-shell.tsx`
- Test: `apps/web/src/components/__tests__/user-portal-shell.test.tsx`

Responsibility: Add safe marketplace API client types/fetchers and customer portal navigation.

### Customer Marketplace UI

- Create: `apps/web/src/components/marketplace-listing-grid-view.tsx`
- Create: `apps/web/src/components/marketplace-listing-detail-view.tsx`
- Create: `apps/web/src/app/marketplace/page.tsx`
- Create: `apps/web/src/app/marketplace/[providerSlug]/[mcpServerSlug]/page.tsx`
- Test: `apps/web/src/components/__tests__/marketplace-listing-grid-view.test.tsx`
- Test: `apps/web/src/components/__tests__/marketplace-listing-detail-view.test.tsx`

Responsibility: Render authenticated marketplace list/detail views from API data, with safe empty/error states and links into existing connector flows.

### Docs And Generated API Reference

- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/marketplace/user-marketplace.md`
- Generated after OpenAPI build: `apps/docs/docs/api-reference/generated/*marketplace*.mdx`

Responsibility: Document marketplace user discovery, visibility gates, safe data boundaries, and connector handoff.

## Task 1: User Marketplace Repository Read Model

**Owner:** DB worker.

**Files:**

- Modify: `packages/db/src/developer/kysely-marketplace-listing-repository.ts`
- Modify: `packages/db/src/index.ts`
- Test: `packages/db/src/__tests__/marketplace-listing-repository.test.ts`

### Steps

- [x] **Step 1: Read repository patterns**

  Review the existing `listForDeveloper`, `listForAdmin`, `safeListingQuery`, `mapListingRow`, and repository tests. Confirm how JSONB arrays and safe projections are handled.

- [x] **Step 2: Write failing repository tests**

  Add tests in `packages/db/src/__tests__/marketplace-listing-repository.test.ts` for these exact cases:

  ```ts
  it('lists only published marketplace listings visible in the requested environment', async () => {
    const repository = new KyselyMarketplaceListingRepository(db);
    const visible = await repository.listForUserMarketplace({
      environment: 'local',
      limit: 50,
      offset: 0,
    });

    expect(visible.items.map((listing) => listing.mcpServerSlug)).toContain('swiggy-mock');
    expect(visible.items.map((listing) => listing.status)).toEqual(['published']);
    expect(visible.items.every((listing) => listing.targetEnvironments.includes('local'))).toBe(true);
  });

  it('hides unpublished, inactive provider, inactive MCP server, and wrong-environment listings', async () => {
    const repository = new KyselyMarketplaceListingRepository(db);
    const visible = await repository.listForUserMarketplace({
      environment: 'local',
      limit: 50,
      offset: 0,
    });

    expect(visible.items.find((listing) => listing.mcpServerSlug === 'draft-server')).toBeUndefined();
    expect(visible.items.find((listing) => listing.providerSlug === 'inactive-provider')).toBeUndefined();
    expect(visible.items.find((listing) => listing.mcpServerSlug === 'inactive-server')).toBeUndefined();
    expect(visible.items.find((listing) => listing.targetEnvironments.includes('prod'))).toBeUndefined();
  });

  it('marks published listings without active endpoint or visible tools as temporarily unavailable', async () => {
    const repository = new KyselyMarketplaceListingRepository(db);
    const visible = await repository.listForUserMarketplace({
      environment: 'local',
      limit: 50,
      offset: 0,
    });

    const listing = visible.items.find((item) => item.mcpServerSlug === 'published-no-endpoint');
    expect(listing?.availability.status).toBe('temporarily_unavailable');
    expect(listing?.connectable).toBe(false);
  });

  it('finds one visible marketplace listing by provider and MCP server slug', async () => {
    const repository = new KyselyMarketplaceListingRepository(db);
    const listing = await repository.findForUserMarketplace({
      environment: 'local',
      providerSlug: 'pinecommerce',
      mcpServerSlug: 'swiggy-mock',
    });

    expect(listing?.providerSlug).toBe('pinecommerce');
    expect(listing?.mcpServerSlug).toBe('swiggy-mock');
    expect(JSON.stringify(listing)).not.toContain('endpoint_url');
    expect(JSON.stringify(listing)).not.toContain('auth_config_ref');
  });

  it('supports provider, category, tag, and safe search filters with bounded pagination', async () => {
    const repository = new KyselyMarketplaceListingRepository(db);
    const result = await repository.listForUserMarketplace({
      environment: 'local',
      providerSlug: 'pinecommerce',
      categorySlug: 'quick_commerce',
      tag: 'groceries',
      query: 'swiggy',
      limit: 1,
      offset: 0,
    });

    expect(result.items).toHaveLength(1);
    expect(result.limit).toBe(1);
    expect(result.offset).toBe(0);
    expect(result.totalVisible).toBeGreaterThanOrEqual(1);
    expect(typeof result.hasMore).toBe('boolean');
  });
  ```

  Use the existing seed helpers in the test file. If the existing fixture helpers do not cover an unavailable published listing, add focused fixture rows in the test setup using safe values only.

- [x] **Step 3: Run focused repository tests and confirm red**

  Run:

  ```bash
  pnpm --filter @pine-connect/db test -- marketplace-listing-repository.test.ts
  ```

  Expected: fail because `listForUserMarketplace` and `findForUserMarketplace` do not exist.

- [x] **Step 4: Add user marketplace repository types**

  In `packages/db/src/developer/kysely-marketplace-listing-repository.ts`, add exported types near the existing marketplace listing interfaces:

  ```ts
  export type UserMarketplaceAvailabilityStatus =
    | 'available'
    | 'temporarily_unavailable'
    | 'blocked_by_policy';

  export type UserMarketplaceAvailabilityReason =
    | 'active_endpoint_available'
    | 'no_active_endpoint_for_environment'
    | 'no_visible_tools_for_environment'
    | 'runtime_safety_blocked'
    | 'organization_policy_blocked';

  export interface UserMarketplaceAvailability {
    readonly status: UserMarketplaceAvailabilityStatus;
    readonly reason: UserMarketplaceAvailabilityReason;
  }

  export interface UserMarketplaceListing {
    readonly listingId: string;
    readonly listingSlug: string;
    readonly providerSlug: string;
    readonly providerDisplayName: string;
    readonly mcpServerSlug: string;
    readonly mcpServerDisplayName: string;
    readonly title: string;
    readonly shortDescription: string;
    readonly longDescription: string;
    readonly categorySlugs: readonly string[];
    readonly tags: readonly string[];
    readonly targetEnvironments: readonly EndpointEnvironment[];
    readonly documentationUrl: string | null;
    readonly supportUrl: string | null;
    readonly termsUrl: string | null;
    readonly privacyUrl: string | null;
    readonly logoAssetRef: string | null;
    readonly screenshotAssetRefs: readonly string[];
    readonly securityReviewRequired: boolean;
    readonly publishedAt: Date;
    readonly availability: UserMarketplaceAvailability;
    readonly connectable: boolean;
    readonly visibleToolCount: number;
    readonly highRiskToolCount: number;
  }

  export interface ListUserMarketplaceListingsInput {
    readonly environment: EndpointEnvironment;
    readonly query?: string;
    readonly categorySlug?: string;
    readonly tag?: string;
    readonly providerSlug?: string;
    readonly limit: number;
    readonly offset: number;
  }

  export interface UserMarketplaceListingPage {
    readonly items: readonly UserMarketplaceListing[];
    readonly limit: number;
    readonly offset: number;
    readonly totalVisible: number;
    readonly hasMore: boolean;
  }

  export interface FindUserMarketplaceListingInput {
    readonly environment: EndpointEnvironment;
    readonly providerSlug: string;
    readonly mcpServerSlug: string;
  }
  ```

- [x] **Step 5: Add repository methods**

  Add methods to `KyselyMarketplaceListingRepository`:

  ```ts
  async listForUserMarketplace(
    input: ListUserMarketplaceListingsInput,
  ): Promise<UserMarketplaceListingPage> {
    const boundedLimit = Math.min(Math.max(input.limit, 1), 100);
    const boundedOffset = Math.max(input.offset, 0);
    const baseQuery = this.userMarketplaceQuery(input);
    const totalRow = await baseQuery
      .clearSelect()
      .select((eb) => eb.fn.countAll<string>().as('total'))
      .executeTakeFirst();
    const rows = await this.userMarketplaceQuery(input)
      .orderBy('marketplace_listings.published_at', 'desc')
      .orderBy('marketplace_listings.id', 'asc')
      .limit(boundedLimit)
      .offset(boundedOffset)
      .execute();

    const totalVisible = Number(totalRow?.total ?? 0);
    return {
      items: rows.map(mapUserMarketplaceListingRow),
      limit: boundedLimit,
      offset: boundedOffset,
      totalVisible,
      hasMore: boundedOffset + rows.length < totalVisible,
    };
  }

  async findForUserMarketplace(
    input: FindUserMarketplaceListingInput,
  ): Promise<UserMarketplaceListing | null> {
    const row = await this.userMarketplaceQuery({
      environment: input.environment,
      providerSlug: input.providerSlug,
      limit: 1,
      offset: 0,
    })
      .where('mcp_servers.slug', '=', input.mcpServerSlug)
      .executeTakeFirst();

    return row ? mapUserMarketplaceListingRow(row) : null;
  }
  ```

  Add the private query helper to the same class. It must:

  - filter `marketplace_listings.status = 'published'`;
  - filter provider and MCP server status to `active`;
  - filter `marketplace_listings.target_environments` to contain the input environment;
  - compute active endpoint count for the environment;
  - compute active visible tool count;
  - compute high-risk active visible tool count;
  - filter by provider, category, tag, and search query when supplied;
  - select only safe columns.

  Use JSONB array containment for `category_slugs`, `tags`, and `target_environments`, following the existing admin environment filter pattern.

- [x] **Step 6: Add safe row mapper**

  Add a mapper that converts aggregate counts into availability:

  ```ts
  function mapUserMarketplaceListingRow(row: UserMarketplaceProjectionRow): UserMarketplaceListing {
    const activeEndpointCount = Number(row.activeEndpointCount);
    const visibleToolCount = Number(row.visibleToolCount);
    const availability =
      activeEndpointCount > 0 && visibleToolCount > 0
        ? { status: 'available' as const, reason: 'active_endpoint_available' as const }
        : activeEndpointCount === 0
          ? { status: 'temporarily_unavailable' as const, reason: 'no_active_endpoint_for_environment' as const }
          : { status: 'temporarily_unavailable' as const, reason: 'no_visible_tools_for_environment' as const };

    return {
      listingId: row.id,
      listingSlug: row.slug,
      providerSlug: row.providerSlug,
      providerDisplayName: row.providerDisplayName,
      mcpServerSlug: row.mcpServerSlug,
      mcpServerDisplayName: row.mcpServerDisplayName,
      title: row.title,
      shortDescription: row.shortDescription,
      longDescription: row.longDescription,
      categorySlugs: row.categorySlugs,
      tags: row.tags,
      targetEnvironments: row.targetEnvironments,
      documentationUrl: row.documentationUrl,
      supportUrl: row.supportUrl,
      termsUrl: row.termsUrl,
      privacyUrl: row.privacyUrl,
      logoAssetRef: row.logoAssetRef,
      screenshotAssetRefs: row.screenshotAssetRefs,
      securityReviewRequired: row.securityReviewRequired,
      publishedAt: row.publishedAt,
      availability,
      connectable: availability.status === 'available',
      visibleToolCount,
      highRiskToolCount: Number(row.highRiskToolCount),
    };
  }
  ```

  Keep line lengths and formatting aligned with existing lint rules.

- [x] **Step 7: Export new repository types and methods**

  Update `packages/db/src/index.ts` exports for:

  - `FindUserMarketplaceListingInput`
  - `ListUserMarketplaceListingsInput`
  - `UserMarketplaceAvailability`
  - `UserMarketplaceAvailabilityReason`
  - `UserMarketplaceAvailabilityStatus`
  - `UserMarketplaceListing`
  - `UserMarketplaceListingPage`

- [x] **Step 8: Run focused DB verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/db test -- marketplace-listing-repository.test.ts
  pnpm --filter @pine-connect/db lint
  ```

  Expected: pass.

- [x] **Step 9: Task review gate**

  Review subagent checks:

  - Repository returns only safe fields.
  - No endpoint URL/auth config ref leaves the repository projection.
  - Pagination has a default and maximum.
  - Search is server-side and does not require unsafe raw values in logs.
  - Audit eligibility: not applicable because this task only adds persistence reads and no request/user decision.
  - Observability eligibility: not applicable because this task has no route/runtime behavior.

- [x] **Step 10: Commit Task 1**

  ```bash
  git add packages/db/src/developer/kysely-marketplace-listing-repository.ts packages/db/src/index.ts packages/db/src/__tests__/marketplace-listing-repository.test.ts
  git commit -m "feat: add user marketplace listing repository reads"
  ```

### Task 1 Completion Notes

- Worker status: DONE.
- TDD evidence: worker confirmed the new repository tests failed before `listForUserMarketplace` and `findForUserMarketplace` existed, then passed after implementation.
- Spec review: approved; safe projection, published/active/environment visibility, availability mapping, filters, and pagination were confirmed.
- Code quality review: approved; repository responsibilities remained bounded and exported types include TSDoc.
- Audit eligibility: not applicable because this task only adds persistence reads and no request/user decision.
- Audit compliance: not applicable.
- Observability eligibility: applicable because the change adds database read behavior.
- Observability compliance: passed; reads are bounded, count queries are explicit, and the repository does not log unsafe raw search values or secrets.
- Verification:
  - `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- marketplace-listing-repository.test.ts`
  - `pnpm --filter @pine-connect/db lint`
  - `pnpm --filter @pine-connect/db typecheck`
  - `git diff --check`

## Task 2: User Marketplace API Service, Policy, Route, And OpenAPI

**Owner:** API worker.

**Files:**

- Create: `apps/api/src/marketplace/user-marketplace-service.ts`
- Create: `apps/api/src/marketplace/user-marketplace-audit.ts`
- Create: `apps/api/src/routes/marketplace-route.ts`
- Modify: `apps/api/src/app.ts`
- Modify: `apps/api/src/runtime/api-service-factory.ts`
- Modify: `apps/api/src/openapi/http-schemas.ts`
- Test: `apps/api/src/__tests__/user-marketplace-route.test.ts`

### Steps

- [x] **Step 1: Write failing API route tests**

  Add `apps/api/src/__tests__/user-marketplace-route.test.ts` with these cases:

  ```ts
  it('returns 401 for unauthenticated marketplace listing requests', async () => {
    const app = await buildTestApp({ user: null });
    const response = await app.inject({ method: 'GET', url: '/marketplace/listings' });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: 'authentication_required',
      message: 'Sign in to Pine Connect to browse the marketplace.',
    });
  });

  it('returns 403 for signed-in users without end_user role and audits the denial', async () => {
    const auditWriter = createMockAuditWriter();
    const app = await buildTestApp({
      auditWriter,
      user: { id: userId, roles: ['pine_admin'], email: 'admin@example.test' },
    });
    const response = await app.inject({ method: 'GET', url: '/marketplace/listings' });
    expect(response.statusCode).toBe(403);
    expect(auditWriter.events).toContainEqual(
      expect.objectContaining({
        eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
        decision: 'deny',
        reason: 'insufficient_role',
      }),
    );
  });

  it('lists safe published marketplace listings for end users', async () => {
    const app = await buildTestApp({ user: endUser, repository: repositoryWithVisibleListing });
    const response = await app.inject({ method: 'GET', url: '/marketplace/listings?query=swiggy&limit=25&offset=0' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      listings: [
        {
          providerSlug: 'pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          availability: { status: 'available' },
          connectorHref: '/connectors/pinecommerce/swiggy-mock',
          connectHref: '/connectors/pinecommerce/swiggy-mock/connect',
          permissionsHref: '/connectors/pinecommerce/swiggy-mock/permissions',
        },
      ],
      pagination: {
        limit: 25,
        offset: 0,
        totalVisible: 1,
        hasMore: false,
      },
    });
    expect(response.body).not.toContain('endpoint_url');
    expect(response.body).not.toContain('auth_config_ref');
    expect(response.body).not.toContain('token');
  });

  it('returns safe listing detail and 404 for invisible detail', async () => {
    const app = await buildTestApp({ user: endUser, repository: repositoryWithVisibleListing });
    const visible = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/swiggy-mock',
    });
    expect(visible.statusCode).toBe(200);
    expect(visible.json().listing.longDescription).toBe('Safe marketplace detail copy.');

    const invisible = await app.inject({
      method: 'GET',
      url: '/marketplace/listings/pinecommerce/unpublished',
    });
    expect(invisible.statusCode).toBe(404);
    expect(invisible.json()).toMatchObject({
      error: 'marketplace_listing_not_found',
      message: 'Pine Connect could not find that marketplace listing.',
    });
  });
  ```

  Follow existing API tests for `buildApp`, cookie/session helpers, and mock service bundles. Test mocks must return repository DTOs shaped like the Task 1 repository types.

- [x] **Step 2: Run focused API test and confirm red**

  Run:

  ```bash
  pnpm --filter @pine-connect/api test -- user-marketplace-route.test.ts
  ```

  Expected: fail because the marketplace route and service do not exist.

- [x] **Step 3: Add API service types and visibility policy**

  Create `apps/api/src/marketplace/user-marketplace-service.ts` with:

  ```ts
  import type {
    FindUserMarketplaceListingInput,
    ListUserMarketplaceListingsInput,
    UserMarketplaceListing,
    UserMarketplaceListingPage,
  } from '@pine-connect/db';
  import type { EndpointEnvironment } from '@pine-connect/registry';
  import type { CurrentUserDetails } from '../auth/current-user.js';

  export interface UserMarketplaceListingRepository {
    listForUserMarketplace(input: ListUserMarketplaceListingsInput): Promise<UserMarketplaceListingPage>;
    findForUserMarketplace(input: FindUserMarketplaceListingInput): Promise<UserMarketplaceListing | null>;
  }

  export interface MarketplaceVisibilityPolicy {
    canBrowse(input: {
      readonly user: CurrentUserDetails;
      readonly environment: EndpointEnvironment;
    }): { readonly allowed: true } | { readonly allowed: false; readonly reason: string };
  }

  export class DefaultMarketplaceVisibilityPolicy implements MarketplaceVisibilityPolicy {
    canBrowse(input: {
      readonly user: CurrentUserDetails;
      readonly environment: EndpointEnvironment;
    }): { readonly allowed: true } | { readonly allowed: false; readonly reason: string } {
      return input.user.roles.includes('end_user')
        ? { allowed: true }
        : { allowed: false, reason: 'insufficient_role' };
    }
  }
  ```

  Add service methods `listListings` and `getListingDetail` that:

  - call the policy;
  - bound `limit` to default 50 and maximum 100;
  - build safe connector links from provider/MCP slugs;
  - return result unions for `allowed`, `denied`, and `not_found`;
  - do not log raw search query.

- [x] **Step 4: Add safe audit helper**

  Create `apps/api/src/marketplace/user-marketplace-audit.ts` with:

  ```ts
  import type { AuditDecision, AuditEventWriter } from '@pine-connect/audit';
  import type { PineEnvironment } from '@pine-connect/config';

  export interface UserMarketplaceAccessAuditInput {
    readonly writer: AuditEventWriter;
    readonly requestId: string;
    readonly environment: PineEnvironment;
    readonly actorUserId: string | null;
    readonly decision: AuditDecision;
    readonly reason: string;
    readonly providerSlug?: string;
    readonly mcpServerSlug?: string;
  }

  export async function writeUserMarketplaceAccessAuditEvent(
    input: UserMarketplaceAccessAuditInput,
  ): Promise<void> {
    await input.writer.write({
      eventType: 'MARKETPLACE_LISTING_ACCESS_DENIED',
      actorUserId: input.actorUserId,
      targetType: input.mcpServerSlug ? 'marketplace_listing' : 'marketplace_catalog',
      targetId:
        input.providerSlug && input.mcpServerSlug
          ? `${input.providerSlug}/${input.mcpServerSlug}`
          : null,
      requestId: input.requestId,
      environment: input.environment,
      decision: input.decision,
      reason: input.reason,
      metadata: {
        providerSlug: input.providerSlug ?? null,
        mcpServerSlug: input.mcpServerSlug ?? null,
        reasonCode: input.reason,
      },
    });
  }
  ```

  Use this helper only for denied access. Ordinary successful list reads are not audited per the design.

- [x] **Step 5: Add OpenAPI schemas**

  In `apps/api/src/openapi/http-schemas.ts`, add JSON schemas for:

  - `userMarketplaceAvailabilityJsonSchema`
  - `userMarketplaceListingSummaryJsonSchema`
  - `userMarketplaceListingDetailJsonSchema`
  - `userMarketplaceListingListResponseJsonSchema`
  - `userMarketplaceListingDetailResponseJsonSchema`

  Include `pagination` with `limit`, `offset`, `totalVisible`, and `hasMore`. Keep `additionalProperties: false`.

- [x] **Step 6: Add marketplace route**

  Create `apps/api/src/routes/marketplace-route.ts` with `registerMarketplaceRoute`. Follow `registerConnectorRoute` for auth resolution, but call `UserMarketplaceService`.

  Route behavior:

  - `GET /marketplace/listings`:
    - requires session;
    - requires `end_user` through service policy;
    - accepts `query`, `categorySlug`, `tag`, `providerSlug`, `environment`, `limit`, `offset`;
    - returns `401`, `403`, `503`, or `200`.
  - `GET /marketplace/listings/:providerSlug/:mcpServerSlug`:
    - requires session;
    - requires `end_user`;
    - returns `401`, `403`, `404`, `503`, or `200`.

  Safe user-facing error messages:

  ```ts
  const marketplaceErrors = {
    authenticationRequired: {
      error: 'authentication_required',
      message: 'Sign in to Pine Connect to browse the marketplace.',
    },
    insufficientRole: {
      error: 'insufficient_role',
      message: 'Your Pine Connect account cannot access the marketplace.',
    },
    listingNotFound: {
      error: 'marketplace_listing_not_found',
      message: 'Pine Connect could not find that marketplace listing.',
    },
    authUnavailable: {
      error: 'authentication_unavailable',
      message: 'Pine Connect could not verify your session. Try again shortly.',
    },
  } as const;
  ```

- [x] **Step 7: Wire services into factory and app**

  Update `apps/api/src/runtime/api-service-factory.ts`:

  - add `listForUserMarketplace` and `findForUserMarketplace` to `ApiMarketplaceListingRepository`;
  - keep the same `KyselyMarketplaceListingRepository` instance.

  Update `apps/api/src/app.ts`:

  - import `registerMarketplaceRoute`;
  - register it after `registerConnectorRoute`;
  - pass `authService`, `auditWriter`, and `marketplaceListingRepository`.

- [x] **Step 8: Run focused API verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/api test -- user-marketplace-route.test.ts
  pnpm --filter @pine-connect/api lint
  ```

  Expected: pass.

- [x] **Step 9: Task review gate**

  Review subagent checks:

  - Auth and `end_user` gating are server-side.
  - Direct hidden listing detail returns safe `404`.
  - Responses exclude endpoint URLs, auth refs, tokens, review notes, validation evidence, and raw tool schemas.
  - Audit eligibility: applicable for denied marketplace access.
  - Audit compliance: denied role/detail access writes `MARKETPLACE_LISTING_ACCESS_DENIED` with safe metadata.
  - Observability eligibility: applicable for marketplace request paths.
  - Observability compliance: route/service uses request ID and safe reason codes; raw query text is not logged.

- [x] **Step 10: Commit Task 2**

  ```bash
  git add apps/api/src/marketplace/user-marketplace-service.ts apps/api/src/marketplace/user-marketplace-audit.ts apps/api/src/routes/marketplace-route.ts apps/api/src/app.ts apps/api/src/runtime/api-service-factory.ts apps/api/src/openapi/http-schemas.ts apps/api/src/__tests__/user-marketplace-route.test.ts
  git commit -m "feat: add user marketplace discovery api"
  ```

### Task 2 Completion Notes

- Worker implementation: initial API worker added the user marketplace service, audit helper, routes, OpenAPI schemas, app wiring, factory wiring, and route tests; focused follow-up workers resolved review findings around service-owned visibility policy, safe denied audits, strict route validation, bounded pagination, and OpenAPI/runtime consistency.
- TDD evidence: focused route test started red before route/service wiring, then passed after implementation.
- Spec review: approved after final rereview. Earlier findings were resolved for `/marketplace/listings` routes, service-owned `MarketplaceVisibilityPolicy`, `{ listings, pagination }` response shape, denied audit behavior, safe detail targets, and runtime/OpenAPI query/path validation.
- Code quality/security review: approved after final rereview. Earlier findings were resolved for invalid detail slugs, positive bounded `limit`, bounded `offset`, and regenerated OpenAPI.
- Audit eligibility: applicable for denied marketplace access.
- Audit compliance: denied marketplace list/detail access writes `MARKETPLACE_LISTING_ACCESS_DENIED` with request ID, actor user ID when available, environment, decision, reason code, and safe marketplace catalog/listing target metadata.
- Observability eligibility: applicable for marketplace request paths.
- Observability compliance: route/service paths preserve request IDs and safe reason codes, avoid raw query logging, and avoid exposing endpoint URLs, auth refs, tokens, validation evidence, review notes, or raw tool schemas.
- Verification:
  - `pnpm --filter @pine-connect/api test -- user-marketplace-route.test.ts openapi-generation.test.ts api-service-factory.test.ts` passed with 46 files and 694 tests.
  - `pnpm --filter @pine-connect/api lint` passed.
  - `pnpm --filter @pine-connect/api typecheck` passed.
  - `git diff --check` passed.

## Task 3: Customer Marketplace API Client And Portal Navigation

**Owner:** Web client worker.

**Files:**

- Create: `apps/web/src/lib/marketplace-api-client.ts`
- Modify: `apps/web/src/components/user-portal-shell.tsx`
- Test: `apps/web/src/components/__tests__/user-portal-shell.test.tsx`

### Steps

- [x] **Step 1: Write failing navigation and client tests**

  Add or update tests to assert:

  ```ts
  it('renders marketplace navigation links in customer portal shell', () => {
    render(
      <UserPortalShell activeSection="marketplace">
        <p>Body</p>
      </UserPortalShell>,
    );

    expect(screen.getAllByRole('link', { name: /Marketplace/u })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Marketplace' }).getAttribute('href')).toBe('/marketplace');
  });
  ```

  Add API client validator tests in `apps/web/src/lib/marketplace-api-client.test.ts` if the project already has lib tests. If lib tests are not present, cover validation through the marketplace component tests in Task 4.

- [x] **Step 2: Run focused web test and confirm red**

  Run:

  ```bash
  pnpm --filter @pine-connect/web test -- user-portal-shell.test.tsx
  ```

  Expected: fail because the shell does not support `marketplace`.

- [x] **Step 3: Add marketplace client**

  Create `apps/web/src/lib/marketplace-api-client.ts` with:

  - safe error allowlist;
  - `MarketplaceListingSummary`;
  - `MarketplaceListingDetail`;
  - `MarketplaceListingListResponse`;
  - `MarketplaceListingDetailResponse`;
  - `getMarketplaceListings(filters)`;
  - `getMarketplaceListingDetail(providerSlug, mcpServerSlug)`;
  - runtime response validators that reject unexpected shapes.

  The client must discard unsafe API response fields and surface only safe user messages. Include these safe messages:

  ```ts
  const safeMarketplaceApiErrorMessages = new Set([
    'Sign in to Pine Connect to browse the marketplace.',
    'Your Pine Connect account cannot access the marketplace.',
    'Pine Connect could not find that marketplace listing.',
    'Pine Connect could not verify your session. Try again shortly.',
    'Pine Connect could not load marketplace data. Please try again.',
  ]);
  ```

- [x] **Step 4: Add customer marketplace navigation**

  Update `apps/web/src/components/user-portal-shell.tsx`:

  - extend `UserPortalSection` to include `'marketplace'`;
  - add top nav link `<a href="/marketplace">Marketplace</a>`;
  - add sidebar link with `data-label="Marketplace"`;
  - keep existing Developer Portal and Admin Dashboard links.

- [x] **Step 5: Run focused web verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/web test -- user-portal-shell.test.tsx
  pnpm --filter @pine-connect/web lint
  ```

  Expected: pass.

- [x] **Step 6: Task review gate**

  Review subagent checks:

  - Marketplace client does not expose arbitrary API error messages.
  - Portal navigation uses real routes and no hardcoded provider data.
  - Audit eligibility: not applicable because this task is client navigation and read client code only.
  - Observability eligibility: not applicable because this task adds no server/runtime behavior.

- [x] **Step 7: Commit Task 3**

  ```bash
  git add apps/web/src/lib/marketplace-api-client.ts apps/web/src/components/user-portal-shell.tsx apps/web/src/components/__tests__/user-portal-shell.test.tsx
  git commit -m "feat: add customer marketplace navigation client"
  ```

### Task 3 Completion Notes

- Worker implementation: customer marketplace API client, client validator tests, customer shell Marketplace navigation, and a minimal `/marketplace` route placeholder were implemented through worker commits `e996c0e` and `2d00d53`.
- TDD evidence: missing Marketplace navigation and missing marketplace client module failed before implementation, then passed after the client/navigation work.
- Spec review: approved after final rereview.
- Code quality/security review: approved after follow-up hardening for marketplace route availability, derived connector/connect/permissions hrefs, safe URL allowlists, safe asset reference allowlists, and tests for unsafe values.
- Audit eligibility: not applicable because this task is client navigation and read client code only.
- Audit compliance: not applicable.
- Observability eligibility: not applicable because this task adds no server/runtime behavior.
- Observability compliance: not applicable.
- Verification:
  - `pnpm --filter @pine-connect/web test -- user-portal-shell.test.tsx marketplace-api-client.test.ts` passed with 24 files and 216 tests.
  - `pnpm --filter @pine-connect/web lint` passed.
  - `pnpm --filter @pine-connect/web typecheck` passed.
  - `git diff --check` passed.

## Task 4: Customer Marketplace List And Detail UI

**Owner:** Web UI worker.

**Files:**

- Create: `apps/web/src/components/marketplace-listing-grid-view.tsx`
- Create: `apps/web/src/components/marketplace-listing-detail-view.tsx`
- Create: `apps/web/src/app/marketplace/page.tsx`
- Create: `apps/web/src/app/marketplace/[providerSlug]/[mcpServerSlug]/page.tsx`
- Test: `apps/web/src/components/__tests__/marketplace-listing-grid-view.test.tsx`
- Test: `apps/web/src/components/__tests__/marketplace-listing-detail-view.test.tsx`

### Steps

- [x] **Step 1: Write failing marketplace UI tests**

  Add grid tests:

  ```ts
  it('renders marketplace listings from API data and links to connector flows', async () => {
    mockSession({ authenticated: true, user: endUser });
    mockMarketplaceListings({
      listings: [
        {
          listingId: '11111111-1111-4111-8111-111111111111',
          listingSlug: 'pinecommerce-swiggy-mock',
          providerSlug: 'pinecommerce',
          providerDisplayName: 'Pinecommerce',
          mcpServerSlug: 'swiggy-mock',
          mcpServerDisplayName: 'Swiggy Mock',
          title: 'Swiggy Mock',
          shortDescription: 'Safe marketplace summary.',
          categorySlugs: ['quick_commerce'],
          tags: ['groceries'],
          targetEnvironments: ['local'],
          logoAssetRef: null,
          availability: { status: 'available', reason: 'active_endpoint_available' },
          visibleToolCount: 5,
          connectorHref: '/connectors/pinecommerce/swiggy-mock',
          connectHref: '/connectors/pinecommerce/swiggy-mock/connect',
          permissionsHref: '/connectors/pinecommerce/swiggy-mock/permissions',
        },
      ],
      pagination: { limit: 50, offset: 0, totalVisible: 1, hasMore: false },
    });

    render(<MarketplaceListingGridView />);

    expect(await screen.findByRole('heading', { name: 'Swiggy Mock' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View listing' }).getAttribute('href')).toBe('/marketplace/pinecommerce/swiggy-mock');
    expect(screen.getByRole('link', { name: 'Connect' }).getAttribute('href')).toBe('/connectors/pinecommerce/swiggy-mock/connect');
    expect(document.body.textContent).not.toContain('endpoint_url');
    expect(document.body.textContent).not.toContain('auth_config_ref');
  });
  ```

  Add detail tests:

  ```ts
  it('renders safe marketplace detail with connector, connect, and permission links', async () => {
    mockSession({ authenticated: true, user: endUser });
    mockMarketplaceDetail(visibleDetail);

    render(
      <MarketplaceListingDetailView
        providerSlug="pinecommerce"
        mcpServerSlug="swiggy-mock"
      />,
    );

    expect(await screen.findByRole('heading', { name: 'Swiggy Mock' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open connector' }).getAttribute('href')).toBe('/connectors/pinecommerce/swiggy-mock');
    expect(screen.getByRole('link', { name: 'Connect' }).getAttribute('href')).toBe('/connectors/pinecommerce/swiggy-mock/connect');
    expect(screen.getByRole('link', { name: 'Permissions' }).getAttribute('href')).toBe('/connectors/pinecommerce/swiggy-mock/permissions');
    expect(document.body.textContent).not.toContain('token');
    expect(document.body.textContent).not.toContain('raw validation');
  });
  ```

- [x] **Step 2: Run focused UI tests and confirm red**

  Run:

  ```bash
  pnpm --filter @pine-connect/web test -- marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx
  ```

  Expected: fail because components/routes do not exist.

- [x] **Step 3: Build marketplace grid view**

  Create `MarketplaceListingGridView` as a client component. It must:

  - call `getSession`;
  - call `getMarketplaceListings` only after authenticated session;
  - render sign-in CTA when unauthenticated;
  - render safe API errors;
  - show a hero panel;
  - render search input and filter controls that update API query state;
  - render cards using API listings;
  - disable or de-emphasize connect action when `availability.status !== 'available'`;
  - link to `/marketplace/${providerSlug}/${mcpServerSlug}`;
  - link to provided connector/connect/permissions hrefs.

- [x] **Step 4: Build marketplace detail view**

  Create `MarketplaceListingDetailView` as a client component. It must:

  - call `getSession`;
  - call `getMarketplaceListingDetail(providerSlug, mcpServerSlug)` only after authenticated session;
  - render safe not-found/error states;
  - show safe provider, MCP server, title, descriptions, category, tags, support/docs links, availability, and tool summary;
  - link to connector/connect/permissions hrefs;
  - disable or de-emphasize connect action when unavailable.

- [x] **Step 5: Add app routes**

  Create:

  ```tsx
  // apps/web/src/app/marketplace/page.tsx
  import { MarketplaceListingGridView } from '../../components/marketplace-listing-grid-view.js';

  export default function MarketplacePage() {
    return <MarketplaceListingGridView />;
  }
  ```

  ```tsx
  // apps/web/src/app/marketplace/[providerSlug]/[mcpServerSlug]/page.tsx
  import { MarketplaceListingDetailView } from '../../../../components/marketplace-listing-detail-view.js';

  interface MarketplaceListingDetailPageProps {
    readonly params: Promise<{
      readonly providerSlug: string;
      readonly mcpServerSlug: string;
    }>;
  }

  export default async function MarketplaceListingDetailPage(
    props: MarketplaceListingDetailPageProps,
  ) {
    const params = await props.params;
    return (
      <MarketplaceListingDetailView
        providerSlug={params.providerSlug}
        mcpServerSlug={params.mcpServerSlug}
      />
    );
  }
  ```

- [x] **Step 6: Run focused UI verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/web test -- marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx
  pnpm --filter @pine-connect/web lint
  ```

  Expected: pass.

- [x] **Step 7: Task review gate**

  Review subagent checks:

  - UI renders live API data only.
  - No provider/MCP/listing values are hardcoded as runtime data.
  - Unsafe fields are not rendered.
  - Unavailable listings are not presented as connectable.
  - Layout follows full-bleed portal shell and compact metadata.
  - Audit eligibility: not applicable because this task is client rendering only.
  - Observability eligibility: not applicable because this task adds no server/runtime behavior.

- [x] **Step 8: Commit Task 4**

  ```bash
  git add apps/web/src/components/marketplace-listing-grid-view.tsx apps/web/src/components/marketplace-listing-detail-view.tsx apps/web/src/app/marketplace/page.tsx apps/web/src/app/marketplace/[providerSlug]/[mcpServerSlug]/page.tsx apps/web/src/components/__tests__/marketplace-listing-grid-view.test.tsx apps/web/src/components/__tests__/marketplace-listing-detail-view.test.tsx
  git commit -m "feat: add customer marketplace views"
  ```

### Task 4 Completion Notes

- Worker implementation: marketplace grid and detail views, `/marketplace` route, `/marketplace/[providerSlug]/[mcpServerSlug]` route, and focused component tests were implemented by the web UI worker.
- TDD evidence: focused UI tests failed while the marketplace grid/detail modules were absent, then passed after implementation.
- Spec review: approved.
- Code quality/security review: approved after follow-up request sequencing and stale-detail-state fixes.
- Audit eligibility: not applicable because this task is client rendering only.
- Audit compliance: not applicable.
- Observability eligibility: not applicable because this task adds no server/runtime request handling.
- Observability compliance: not applicable.
- Verification:
  - `pnpm --filter @pine-connect/web test -- marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx` passed with 26 files and 226 tests.
  - `pnpm --filter @pine-connect/web lint` passed.
  - `pnpm --filter @pine-connect/web typecheck` passed.
  - `git diff --check` passed.

## Task 5: Docs, OpenAPI Generation, And Phase Tracker Reconciliation

**Owner:** Docs worker.

**Files:**

- Modify: `apps/docs/sidebars.ts`
- Create: `apps/docs/docs/marketplace/user-marketplace.md`
- Modify generated API docs under: `apps/docs/docs/api-reference/generated/`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/superpowers/plans/2026-05-16-slice-47-user-marketplace-discovery.md`

### Steps

- [x] **Step 1: Write docs content**

  Create `apps/docs/docs/marketplace/user-marketplace.md` with sections:

  - "User marketplace discovery"
  - "Visibility rules"
  - "Availability states"
  - "Safe marketplace fields"
  - "Connector handoff"
  - "Troubleshooting empty marketplace states"

  Include this masking statement:

  ```md
  Marketplace APIs never return provider tokens, Pine Connect tokens, auth codes,
  callback state, session cookies, endpoint auth refs, raw review notes, raw
  validation evidence, raw provider payloads, or endpoint URLs.
  ```

- [x] **Step 2: Add docs sidebar entry**

  Update `apps/docs/sidebars.ts` to add the marketplace doc under the Phase 5 or marketplace section used by current docs. Keep existing sections intact.

- [x] **Step 3: Generate OpenAPI docs**

  Run the existing OpenAPI/docs generation script:

  ```bash
  pnpm docs:openapi
  ```

  Expected: `apps/docs/static/openapi/pine-connect-api.json` is refreshed and generated files for `GET /marketplace/listings` and `GET /marketplace/listings/:providerSlug/:mcpServerSlug` appear under `apps/docs/docs/api-reference/generated/`.

- [x] **Step 4: Update phase tracker and plan status**

  Update `docs/product/2026-05-05-pine-connect-phase-tracker.md` with Slice 47 status and residual boundary that provider analytics remain Slice 48.

  Update this plan’s "Current Status" section if one is added during execution.

- [x] **Step 5: Run docs verification**

  Run:

  ```bash
  pnpm --filter @pine-connect/api test -- openapi-generation.test.ts
  pnpm --filter @pine-connect/docs build
  git diff --check
  ```

  Expected: docs build passes. Existing non-blocking Docusaurus warnings may appear only if they already existed before the slice.

- [x] **Step 6: Task review gate**

  Review subagent checks:

  - Docs describe visibility and availability accurately.
  - Docs do not include tokens, endpoint URLs, raw review notes, or raw validation evidence.
  - Generated docs match route schemas.
  - Audit eligibility: not applicable because this task changes docs only.
  - Observability eligibility: not applicable because this task changes docs only.

- [x] **Step 7: Commit Task 5**

  ```bash
  git add apps/docs/sidebars.ts apps/docs/docs/marketplace/user-marketplace.md apps/docs/docs/api-reference/generated docs/product/2026-05-05-pine-connect-phase-tracker.md docs/superpowers/plans/2026-05-16-slice-47-user-marketplace-discovery.md
  git commit -m "docs: document user marketplace discovery"
  ```

### Task 5 Completion Notes

- Worker implementation: user marketplace Docusaurus page, Marketplace sidebar
  entry, generated OpenAPI marketplace pages, phase tracker Slice 47 status,
  and Task 5 plan reconciliation were completed by the docs worker.
- TDD evidence: not applicable because this task changes docs, generated API
  reference artifacts, and tracker notes rather than feature or bugfix behavior.
  Nearest practical verification was OpenAPI generation, API OpenAPI tests,
  Docusaurus build, and diff whitespace checks.
- Spec review: passed; docs cover user marketplace discovery, visibility rules,
  availability states, safe marketplace fields, connector handoff, and empty
  state troubleshooting with the required masking statement. The final docs
  explicitly include the server-side marketplace visibility policy gate and
  emergency-disable/runtime-safety effects on availability.
- Generated docs: `pnpm docs:openapi` generated pages for
  `GET /marketplace/listings` and
  `GET /marketplace/listings/:providerSlug/:mcpServerSlug`.
- Code quality/security review: passed; docs do not include tokens, endpoint
  URLs, raw review notes, raw validation evidence, raw provider payloads, or
  provider/Pine Connect secrets.
- Audit eligibility: not applicable because this task changes docs only.
- Audit compliance: not applicable.
- Observability eligibility: not applicable because this task changes docs only.
- Observability compliance: not applicable.
- Verification:
  - `pnpm docs:openapi` passed and generated user marketplace API reference
    files.
  - `pnpm --filter @pine-connect/api test -- openapi-generation.test.ts`
    passed with 46 files and 694 tests.
  - `pnpm --filter @pine-connect/docs build` passed; Docusaurus reported
    non-blocking generated/theme warnings for `SchemaTabs` default export and
    CSS minification font size.
  - `git diff --check` passed.
- Commit status: completed in `5bb88e7 docs: document user marketplace discovery`.

## Task 6: Full Slice Verification And Completion Review

**Owner:** Verification worker.

**Files:**

- Modify: `docs/superpowers/plans/2026-05-16-slice-47-user-marketplace-discovery.md`

### Steps

- [x] **Step 1: Run focused package checks**

  Run:

  ```bash
  pnpm --filter @pine-connect/db test -- marketplace-listing-repository.test.ts
  pnpm --filter @pine-connect/api test -- user-marketplace-route.test.ts
  pnpm --filter @pine-connect/web test -- marketplace-listing-grid-view.test.tsx marketplace-listing-detail-view.test.tsx user-portal-shell.test.tsx
  ```

  Expected: pass.

- [x] **Step 2: Run full baseline checks**

  Run:

  ```bash
  pnpm lint
  pnpm typecheck
  pnpm test
  pnpm --filter @pine-connect/docs build
  git diff --check
  ```

  Expected: pass.

- [x] **Step 3: Run spec compliance review**

  Compare implementation against:

  - `docs/superpowers/specs/2026-05-16-slice-47-user-marketplace-discovery-design.md`
  - `docs/superpowers/plans/2026-05-15-phase-5-implementation-roadmap.md`
  - `docs/engineering/agent-development-process.md`

  Confirm:

  - End users see only published policy-visible listings.
  - Unavailable visible listings are not connectable.
  - Detail for invisible listings returns safe `404`.
  - API and UI do not expose unsafe fields.
  - Connect/manage links use existing connector routes.
  - Pagination is bounded.

- [x] **Step 4: Run audit/observability/security review**

  Record in this plan:

  ```text
  Audit eligibility: applicable for denied marketplace access.
  Audit compliance: passed after verifying safe MARKETPLACE_LISTING_ACCESS_DENIED events.
  Observability eligibility: applicable for marketplace list/detail request paths.
  Observability compliance: passed after verifying request id and safe reason-code fields without raw query text.
  Security/masking compliance: passed after verifying no endpoint URLs, auth refs, tokens, raw review notes, raw validation evidence, or raw tool schemas leave the user marketplace API/UI.
  ```

- [x] **Step 5: Commit final plan status**

  ```bash
  git add docs/superpowers/plans/2026-05-16-slice-47-user-marketplace-discovery.md
  git commit -m "docs: record slice 47 verification"
  ```

### Task 6 Completion Notes

- Worker implementation: final review-fix pass closed the remaining Slice 47
  review findings for marketplace runtime safety availability, API DTO
  sanitization, configured-environment isolation, safe marketplace request
  logging, web slug validation, and marketplace list pagination.
- TDD evidence:
  - Red DB test verified marketplace listings ignored active runtime kill
    switches before the fix.
  - Red API tests verified unsafe URL/asset fields leaked, cross-environment
    list filters were accepted, and raw marketplace search text appeared in
    request logs before the fixes.
  - Red web tests verified registry-compatible underscore slugs were rejected
    and pagination controls were missing before the fixes.
  - Green focused tests passed after implementation.
- Spec review: passed with no code blockers. The reviewer confirmed the
  implementation covers kill-switch availability, API DTO sanitization,
  environment filtering, logging redaction, web slug handling, and pagination.
  Plan/status reconciliation was the only remaining note and is recorded here.
- Code quality/security review: passed with no blockers. The reviewer confirmed
  runtime kill switches are reflected through generic availability metadata,
  DTO sanitization is applied before API responses, marketplace search logs
  redact raw query text while retaining useful route/provider context,
  environment isolation happens before repository access, and client hrefs are
  rebuilt only after safe slug validation.
- Audit eligibility: applicable for denied marketplace access.
- Audit compliance: passed after verifying safe
  `MARKETPLACE_LISTING_ACCESS_DENIED` events remain bounded to safe reason
  codes and configured environment/provider/server context.
- Observability eligibility: applicable for marketplace list/detail request
  paths.
- Observability compliance: passed after verifying request logging keeps route
  and safe filter context while redacting raw marketplace search text.
- Security/masking compliance: passed after verifying endpoint URLs, auth refs,
  tokens, raw review notes, raw validation evidence, raw tool schemas, unsafe
  marketplace URLs, and unsafe asset refs are not exposed through the user
  marketplace API/UI.
- Verification:
  - `RUN_DB_TESTS=true pnpm --filter @pine-connect/db test -- marketplace-listing-repository.test.ts`
    passed with 24 files and 134 tests.
  - `pnpm --filter @pine-connect/api test -- user-marketplace-route.test.ts`
    passed with 46 files and 697 tests.
  - `pnpm --filter @pine-connect/web test -- marketplace-api-client.test.ts marketplace-listing-grid-view.test.tsx`
    passed with 26 files and 228 tests.
  - `pnpm --filter @pine-connect/db lint`, `pnpm --filter @pine-connect/api lint`,
    and `pnpm --filter @pine-connect/web lint` passed.
  - `pnpm --filter @pine-connect/api typecheck` passed.
  - `pnpm lint` passed.
  - `pnpm typecheck` passed.
  - `pnpm test` passed; the normal DB package run skips DB-backed tests without
    `RUN_DB_TESTS=true`, so the DB-backed marketplace repository test was run
    separately with the required environment flag above.
  - `pnpm --filter @pine-connect/docs build` passed; existing non-blocking
    Docusaurus warnings appeared for generated/theme `SchemaTabs` default export
    and CSS minification font size.
  - `git diff --check` passed.
- Commit status: completed in this final verification commit.

## Final Merge Checklist

Before merging to local `main`:

- [ ] `git status --short` is clean in the Slice 47 worktree.
- [ ] All task commits are present on `codex/slice-47-user-marketplace-discovery`.
- [ ] Full verification commands passed in the worktree.
- [ ] Fast-forward merge to `main`.
- [ ] Run merged `main` verification:

  ```bash
  pnpm lint
  pnpm typecheck
  pnpm test
  pnpm --filter @pine-connect/docs build
  git diff --check
  ```

- [ ] Remove Slice 47 worktree and delete `codex/slice-47-user-marketplace-discovery` only after merge and verification.

## Residual Boundaries After Slice 47

- Provider analytics remain Slice 48.
- Verification badges remain Slice 49.
- Organization marketplace controls and reusable policy templates remain Slice 50.
- Commercial readiness and usage reporting remain Slice 51.
- Marketplace release gate remains Slice 52.
