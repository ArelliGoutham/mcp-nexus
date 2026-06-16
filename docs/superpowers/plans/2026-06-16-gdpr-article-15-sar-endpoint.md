# GDPR Article 15 Subject Access Request Endpoint — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement `GET /user/data` that returns a GDPR Article 15-compliant JSON export of all personal data Pine Connect holds about the authenticated user.

**Architecture:** A new route handler (`user-sar-route.ts`) calls a `UserSarService` that fetches data from four existing repositories in parallel, then a `UserSarAssembler` shapes the raw data into the GDPR response envelope. The SAR request itself is written as an audit event for compliance traceability.

**Tech Stack:** Fastify, Kysely, Vitest, TypeScript strict mode. No new dependencies required.

**Spec:** `docs/superpowers/specs/2026-06-16-gdpr-article-15-subject-access-request-design.md`

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `apps/api/src/user-sar/user-sar-assembler.ts` | Shapes raw DB data into GDPR response shape |
| Create | `apps/api/src/user-sar/user-sar-service.ts` | Fetches user data from repositories |
| Create | `apps/api/src/routes/user-sar-route.ts` | Fastify route handler for `GET /user/data` |
| Create | `apps/api/src/user-sar/user-sar-audit.ts` | Writes `user.subject_access_request_fulfilled` audit event |
| Modify | `apps/api/src/app.ts` | Register the new route |
| Create | `apps/api/src/user-sar/__tests__/user-sar-assembler.test.ts` | Unit tests for assembler |
| Create | `apps/api/src/user-sar/__tests__/user-sar-service.test.ts` | Unit tests for service |
| Create | `apps/api/src/user-sar/__tests__/user-sar-route.test.ts` | Integration tests for route |

---

## Task 1: UserSarAssembler — GDPR Response Shaper

The assembler takes raw repository data and wraps it in the GDPR Article 15 envelope. This is pure data transformation — no I/O, easy to test.

**Files:**
- Create: `apps/api/src/user-sar/user-sar-assembler.ts`
- Create: `apps/api/src/user-sar/__tests__/user-sar-assembler.test.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/src/user-sar/__tests__/user-sar-assembler.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { UserSarAssembler } from '../user-sar-assembler.js';

const fakeProfile = {
  id: 'user-1',
  email: 'jane@example.com',
  displayName: 'Jane Doe',
  roles: ['user'] as string[],
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const fakeConnection = {
  providerSlug: 'swiggy',
  mcpServerSlug: 'dineout',
  environment: 'prod' as const,
  status: 'active' as const,
  scopes: ['orders.read'],
  externalAccountRef: 'acct-123',
  connectedAt: new Date('2026-03-15T08:00:00.000Z'),
  revokedAt: null,
};

const fakePermission = {
  toolSlug: 'get-order-status',
  providerSlug: 'swiggy',
  decision: 'allow' as const,
  grantedAt: new Date('2026-03-15T08:05:00.000Z'),
};

const fakeAuditEvent = {
  eventType: 'mcp.tool_call_completed',
  targetType: 'mcp_tool',
  decision: 'allow' as const,
  reason: 'tool_call_success',
  environment: 'prod',
  createdAt: new Date('2026-06-15T14:30:00.000Z'),
};

describe('UserSarAssembler', () => {
  it('includes all required GDPR Article 15 fields in gdpr envelope', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [fakeConnection],
      toolPermissions: [fakePermission],
      auditEvents: { totalCount: 1, events: [fakeAuditEvent] },
      generatedAt: new Date('2026-06-16T10:00:00.000Z'),
    });

    expect(result.gdpr.article).toBe('15');
    expect(result.gdpr.dataController).toBe('Pine Connect');
    expect(result.gdpr.purposeOfProcessing).toBeInstanceOf(Array);
    expect(result.gdpr.categoriesOfData).toBeInstanceOf(Array);
    expect(result.gdpr.recipients).toBeTypeOf('string');
    expect(result.gdpr.retentionPolicy).toBeDefined();
    expect(result.gdpr.yourRights).toBeDefined();
    expect(result.gdpr.generatedAt).toBe('2026-06-16T10:00:00.000Z');
  });

  it('maps profile fields correctly', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [],
      toolPermissions: [],
      auditEvents: { totalCount: 0, events: [] },
      generatedAt: new Date('2026-06-16T10:00:00.000Z'),
    });

    expect(result.profile.id).toBe('user-1');
    expect(result.profile.email).toBe('jane@example.com');
    expect(result.profile.displayName).toBe('Jane Doe');
    expect(result.profile.roles).toEqual(['user']);
    expect(result.profile.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('maps connectedProviders correctly and excludes token material', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [fakeConnection],
      toolPermissions: [],
      auditEvents: { totalCount: 0, events: [] },
      generatedAt: new Date(),
    });

    const conn = result.connectedProviders[0];
    expect(conn).toBeDefined();
    expect(conn!.providerSlug).toBe('swiggy');
    expect(conn!.scopesGranted).toEqual(['orders.read']);
    expect(conn!.externalAccountRef).toBe('acct-123');
    // vault_token_id must not be present
    expect(conn).not.toHaveProperty('vaultTokenId');
  });

  it('maps activityLog with period and totalEvents', () => {
    const assembler = new UserSarAssembler();
    const result = assembler.toGdprResponse({
      profile: fakeProfile,
      connections: [],
      toolPermissions: [],
      auditEvents: { totalCount: 42, events: [fakeAuditEvent] },
      generatedAt: new Date(),
    });

    expect(result.activityLog.periodCoveredDays).toBe(90);
    expect(result.activityLog.totalEvents).toBe(42);
    expect(result.activityLog.events[0]!.eventType).toBe('mcp.tool_call_completed');
    // metadata must not be present
    expect(result.activityLog.events[0]).not.toHaveProperty('metadata');
    expect(result.activityLog.events[0]).not.toHaveProperty('requestId');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/api test -- --reporter=verbose 2>&1 | grep -A5 "UserSarAssembler"
```

Expected: FAIL — `UserSarAssembler` not found.

- [ ] **Step 3: Create the assembler**

Create `apps/api/src/user-sar/user-sar-assembler.ts`:

```typescript
export interface SarProfile {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly string[];
  readonly createdAt: Date;
}

export interface SarConnection {
  readonly providerSlug: string;
  readonly mcpServerSlug: string | null;
  readonly environment: string;
  readonly status: string;
  readonly scopes: readonly string[];
  readonly externalAccountRef: string | null;
  readonly connectedAt: Date;
  readonly revokedAt: Date | null;
}

export interface SarToolPermission {
  readonly toolSlug: string;
  readonly providerSlug: string;
  readonly decision: 'allow' | 'deny';
  readonly grantedAt: Date;
}

export interface SarAuditEvent {
  readonly eventType: string;
  readonly targetType: string;
  readonly decision: string;
  readonly reason: string;
  readonly environment: string;
  readonly createdAt: Date;
}

export interface SarInput {
  readonly profile: SarProfile;
  readonly connections: readonly SarConnection[];
  readonly toolPermissions: readonly SarToolPermission[];
  readonly auditEvents: {
    readonly totalCount: number;
    readonly events: readonly SarAuditEvent[];
  };
  readonly generatedAt: Date;
}

export class UserSarAssembler {
  toGdprResponse(input: SarInput) {
    return {
      gdpr: {
        article: '15',
        generatedAt: input.generatedAt.toISOString(),
        dataController: 'Pine Connect',
        purposeOfProcessing: [
          'Providing authenticated access to registered MCP tool providers',
          'Maintaining security audit logs for compliance and incident response',
          'Managing OAuth connections between users and third-party providers',
        ],
        categoriesOfData: [
          'Account identity (email, display name)',
          'Provider connection metadata (which services connected, when, with what scopes)',
          'Activity log (tool calls, permission decisions, authentication events)',
          'Tool permission preferences',
        ],
        recipients:
          'No personal data is shared with third parties. Provider connections are made at the user\'s explicit request.',
        retentionPolicy: {
          accountData: 'Retained for the lifetime of the account',
          activityLog: '90 days rolling window',
          connectionMetadata: 'Retained until connection is revoked, then 30 days',
        },
        yourRights: {
          rectification: 'Contact support to update your account profile',
          erasure: 'Delete your account to remove all personal data',
          restriction:
            'Disconnect individual providers to stop processing for those services',
          portability: 'This response is your portable data export in JSON format',
          complaint:
            'You may lodge a complaint with your national data protection authority',
        },
      },
      profile: {
        id: input.profile.id,
        email: input.profile.email,
        displayName: input.profile.displayName,
        roles: [...input.profile.roles],
        createdAt: input.profile.createdAt.toISOString(),
      },
      connectedProviders: input.connections.map((c) => ({
        providerSlug: c.providerSlug,
        mcpServerSlug: c.mcpServerSlug,
        environment: c.environment,
        status: c.status,
        scopesGranted: [...c.scopes],
        externalAccountRef: c.externalAccountRef,
        connectedAt: c.connectedAt.toISOString(),
        revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
      })),
      toolPermissions: input.toolPermissions.map((p) => ({
        toolSlug: p.toolSlug,
        providerSlug: p.providerSlug,
        decision: p.decision,
        grantedAt: p.grantedAt.toISOString(),
      })),
      activityLog: {
        periodCoveredDays: 90,
        totalEvents: input.auditEvents.totalCount,
        events: input.auditEvents.events.map((e) => ({
          eventType: e.eventType,
          targetType: e.targetType,
          decision: e.decision,
          reason: e.reason,
          environment: e.environment,
          occurredAt: e.createdAt.toISOString(),
        })),
      },
    };
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
pnpm --filter @pine-connect/api test -- --reporter=verbose 2>&1 | grep -A10 "UserSarAssembler"
```

Expected: All 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/user-sar/user-sar-assembler.ts \
        apps/api/src/user-sar/__tests__/user-sar-assembler.test.ts
git commit -m "feat: Add UserSarAssembler for GDPR Article 15 response shaping"
```

---

## Task 2: UserSarService — Data Aggregator

Fetches data from four repositories in parallel and returns the raw data needed by the assembler. Includes activity log bounds (90 days, 1000 events cap).

**Files:**
- Create: `apps/api/src/user-sar/user-sar-service.ts`
- Create: `apps/api/src/user-sar/__tests__/user-sar-service.test.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/api/src/user-sar/__tests__/user-sar-service.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { UserSarService } from '../user-sar-service.js';

const mockUserRepo = {
  findById: vi.fn(),
};

const mockConnectionRepo = {
  findByUserId: vi.fn(),
};

const mockAuditReader = {
  listAuditEvents: vi.fn(),
};

const mockPermissionRepo = {
  findByUserId: vi.fn(),
};

const fakeUser = {
  id: 'user-1',
  email: 'jane@example.com',
  displayName: 'Jane Doe',
  roles: ['user'],
  createdAt: new Date('2026-01-01'),
};

describe('UserSarService', () => {
  it('fetches all four data sources and returns assembled inputs', async () => {
    mockUserRepo.findById.mockResolvedValue(fakeUser);
    mockConnectionRepo.findByUserId.mockResolvedValue([]);
    mockAuditReader.listAuditEvents.mockResolvedValue({ events: [], totalCount: 0 });
    mockPermissionRepo.findByUserId.mockResolvedValue([]);

    const service = new UserSarService({
      userRepo: mockUserRepo as any,
      connectionRepo: mockConnectionRepo as any,
      auditReader: mockAuditReader as any,
      permissionRepo: mockPermissionRepo as any,
    });

    const result = await service.assembleUserData({
      userId: 'user-1',
      requestId: 'req-1',
      environment: 'prod',
    });

    expect(result.profile.id).toBe('user-1');
    expect(mockConnectionRepo.findByUserId).toHaveBeenCalledWith('user-1');
    expect(mockPermissionRepo.findByUserId).toHaveBeenCalledWith('user-1');
  });

  it('passes 90-day window and 1000 event cap to audit reader', async () => {
    mockUserRepo.findById.mockResolvedValue(fakeUser);
    mockConnectionRepo.findByUserId.mockResolvedValue([]);
    mockAuditReader.listAuditEvents.mockResolvedValue({ events: [], totalCount: 0 });
    mockPermissionRepo.findByUserId.mockResolvedValue([]);

    const service = new UserSarService({
      userRepo: mockUserRepo as any,
      connectionRepo: mockConnectionRepo as any,
      auditReader: mockAuditReader as any,
      permissionRepo: mockPermissionRepo as any,
    });

    await service.assembleUserData({
      userId: 'user-1',
      requestId: 'req-1',
      environment: 'prod',
    });

    const auditCall = mockAuditReader.listAuditEvents.mock.calls[0]![0];
    expect(auditCall.filter.actorUserId).toBe('user-1');
    expect(auditCall.filter.limit).toBe(1000);
    expect(auditCall.filter.daysBack).toBe(90);
  });

  it('returns not_found error when user does not exist', async () => {
    mockUserRepo.findById.mockResolvedValue(null);
    mockConnectionRepo.findByUserId.mockResolvedValue([]);
    mockAuditReader.listAuditEvents.mockResolvedValue({ events: [], totalCount: 0 });
    mockPermissionRepo.findByUserId.mockResolvedValue([]);

    const service = new UserSarService({
      userRepo: mockUserRepo as any,
      connectionRepo: mockConnectionRepo as any,
      auditReader: mockAuditReader as any,
      permissionRepo: mockPermissionRepo as any,
    });

    const result = await service.assembleUserData({
      userId: 'nonexistent',
      requestId: 'req-1',
      environment: 'prod',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('user_not_found');
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm --filter @pine-connect/api test -- --reporter=verbose 2>&1 | grep -A5 "UserSarService"
```

Expected: FAIL — `UserSarService` not found.

- [ ] **Step 3: Explore the KyselyAuditEventReader listAuditEvents input shape**

Before implementing, check the exact input type for `listAuditEvents`:

```bash
grep -n "listAuditEvents\|AuditEventFilter\|actorUserId" \
  packages/db/src/audit/kysely-audit-event-reader.ts | head -30
```

Use the actual filter field names in the service. If `daysBack` is not a supported field, use a `createdAfter` date instead (compute as `new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)`).

- [ ] **Step 4: Create the service**

Create `apps/api/src/user-sar/user-sar-service.ts`:

```typescript
import type { SarAuditEvent, SarConnection, SarPermission, SarProfile } from './user-sar-assembler.js';

const ACTIVITY_LOG_DAYS = 90;
const ACTIVITY_LOG_LIMIT = 1000;

export interface UserSarDeps {
  readonly userRepo: {
    findById(userId: string): Promise<{
      id: string;
      email: string;
      displayName: string;
      roles: string[];
      createdAt: Date;
    } | null>;
  };
  readonly connectionRepo: {
    findByUserId(userId: string): Promise<Array<{
      providerSlug: string;
      mcpServerSlug: string | null;
      environment: string;
      status: string;
      scopes: string[];
      externalAccountRef: string | null;
      connectedAt: Date;
      revokedAt: Date | null;
    }>>;
  };
  readonly auditReader: {
    listAuditEvents(input: {
      filter: {
        actorUserId: string;
        limit: number;
        createdAfter: Date;
      };
    }): Promise<{
      events: Array<{
        eventType: string;
        targetType: string;
        decision: string;
        reason: string;
        environment: string;
        createdAt: Date;
      }>;
      totalCount: number;
    }>;
  };
  readonly permissionRepo: {
    findByUserId(userId: string): Promise<Array<{
      toolSlug: string;
      providerSlug: string;
      decision: 'allow' | 'deny';
      grantedAt: Date;
    }>>;
  };
}

export interface UserSarInput {
  readonly userId: string;
  readonly requestId: string;
  readonly environment: string;
}

export type UserSarResult =
  | { readonly ok: true; readonly profile: SarProfile; readonly connections: SarConnection[]; readonly toolPermissions: SarPermission[]; readonly auditEvents: { totalCount: number; events: SarAuditEvent[] } }
  | { readonly ok: false; readonly error: 'user_not_found' };

export class UserSarService {
  constructor(private readonly deps: UserSarDeps) {}

  async assembleUserData(input: UserSarInput): Promise<UserSarResult> {
    const createdAfter = new Date(Date.now() - ACTIVITY_LOG_DAYS * 24 * 60 * 60 * 1000);

    const [user, connections, auditResult, permissions] = await Promise.all([
      this.deps.userRepo.findById(input.userId),
      this.deps.connectionRepo.findByUserId(input.userId),
      this.deps.auditReader.listAuditEvents({
        filter: {
          actorUserId: input.userId,
          limit: ACTIVITY_LOG_LIMIT,
          createdAfter,
        },
      }),
      this.deps.permissionRepo.findByUserId(input.userId),
    ]);

    if (user === null) {
      return { ok: false, error: 'user_not_found' };
    }

    return {
      ok: true,
      profile: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        roles: user.roles,
        createdAt: user.createdAt,
      },
      connections: connections.map((c) => ({
        providerSlug: c.providerSlug,
        mcpServerSlug: c.mcpServerSlug,
        environment: c.environment,
        status: c.status,
        scopes: c.scopes,
        externalAccountRef: c.externalAccountRef,
        connectedAt: c.connectedAt,
        revokedAt: c.revokedAt,
      })),
      toolPermissions: permissions.map((p) => ({
        toolSlug: p.toolSlug,
        providerSlug: p.providerSlug,
        decision: p.decision,
        grantedAt: p.grantedAt,
      })),
      auditEvents: {
        totalCount: auditResult.totalCount,
        events: auditResult.events.map((e) => ({
          eventType: e.eventType,
          targetType: e.targetType,
          decision: e.decision,
          reason: e.reason,
          environment: e.environment,
          createdAt: e.createdAt,
        })),
      },
    };
  }
}
```

> **Note:** The `SarPermission` type needs to be exported from `user-sar-assembler.ts`. Add it alongside `SarToolPermission`:
> ```typescript
> export type SarPermission = SarToolPermission;
> ```

- [ ] **Step 5: Fix the assembler import if needed**

Add this export alias to `user-sar-assembler.ts` if it doesn't already exist:

```typescript
export type SarPermission = SarToolPermission;
```

- [ ] **Step 6: Run test to verify it passes**

```bash
pnpm --filter @pine-connect/api test -- --reporter=verbose 2>&1 | grep -A10 "UserSarService"
```

Expected: All 3 tests PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/user-sar/user-sar-service.ts \
        apps/api/src/user-sar/__tests__/user-sar-service.test.ts \
        apps/api/src/user-sar/user-sar-assembler.ts
git commit -m "feat: Add UserSarService to aggregate user data for GDPR SAR"
```

---

## Task 3: SAR Audit Writer

A thin function that writes the `user.subject_access_request_fulfilled` audit event. Follows the same pattern as other audit event writers in the codebase.

**Files:**
- Create: `apps/api/src/user-sar/user-sar-audit.ts`

- [ ] **Step 1: Create the audit writer**

Create `apps/api/src/user-sar/user-sar-audit.ts`:

```typescript
import type { AuditEventWriter } from '@pine-connect/audit';

export interface UserSarAuditInput {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: string;
  readonly actorUserId: string;
}

export async function writeUserSarAuditEvent(input: UserSarAuditInput): Promise<void> {
  await input.writer.write({
    eventType: 'user.subject_access_request_fulfilled',
    actorUserId: input.actorUserId,
    targetType: 'user_account',
    targetId: input.actorUserId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: 'gdpr_article_15_request',
    metadata: {},
  });
}
```

- [ ] **Step 2: Verify it compiles**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/api exec tsc --noEmit 2>&1 | head -20
```

Expected: No errors related to `user-sar-audit.ts`.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/user-sar/user-sar-audit.ts
git commit -m "feat: Add SAR audit event writer for GDPR compliance traceability"
```

---

## Task 4: Route Handler

Wires the service, assembler, and audit writer together into a Fastify route. Follows the `requireEndUser` + audit pattern from connector routes.

**Files:**
- Create: `apps/api/src/routes/user-sar-route.ts`
- Create: `apps/api/src/user-sar/__tests__/user-sar-route.test.ts`

- [ ] **Step 1: Write the failing route test**

Create `apps/api/src/user-sar/__tests__/user-sar-route.test.ts`:

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import Fastify from 'fastify';
import { registerUserSarRoute } from '../../routes/user-sar-route.js';

// Minimal mocks
const mockConfig = {
  environment: 'local' as const,
  session: { cookieName: 'pine-session' },
};

const fakeUser = {
  id: 'user-1',
  email: 'jane@example.com',
  displayName: 'Jane Doe',
  roles: ['user'],
  createdAt: new Date('2026-01-01'),
};

const mockServices = {
  authService: { resolveSession: vi.fn() },
  auditWriter: { write: vi.fn().mockResolvedValue(undefined) },
  userRepository: { findById: vi.fn().mockResolvedValue(fakeUser) },
  connectionRepository: { findByUserId: vi.fn().mockResolvedValue([]) },
  auditEventReader: {
    listAuditEvents: vi.fn().mockResolvedValue({ events: [], totalCount: 0 }),
  },
  toolPermissionRepository: { findByUserId: vi.fn().mockResolvedValue([]) },
};

async function buildApp() {
  const app = Fastify({ logger: false });
  registerUserSarRoute(app, mockConfig as any, mockServices as any);
  await app.ready();
  return app;
}

describe('GET /user/data', () => {
  it('returns 401 when not authenticated', async () => {
    // Simulate requireEndUser returning unauthenticated
    mockServices.authService.resolveSession.mockResolvedValue(null);

    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/user/data' });
    expect(res.statusCode).toBe(401);
  });

  it('returns 200 with GDPR envelope when authenticated', async () => {
    mockServices.authService.resolveSession.mockResolvedValue({
      userId: 'user-1',
      sessionId: 'sess-1',
    });

    const app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/user/data',
      headers: { cookie: 'pine-session=valid-token' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.gdpr).toBeDefined();
    expect(body.gdpr.article).toBe('15');
    expect(body.profile).toBeDefined();
    expect(body.connectedProviders).toBeInstanceOf(Array);
    expect(body.activityLog).toBeDefined();
  });

  it('writes SAR audit event on success', async () => {
    mockServices.authService.resolveSession.mockResolvedValue({
      userId: 'user-1',
      sessionId: 'sess-1',
    });

    const app = await buildApp();
    await app.inject({
      method: 'GET',
      url: '/user/data',
      headers: { cookie: 'pine-session=valid-token' },
    });

    expect(mockServices.auditWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'user.subject_access_request_fulfilled',
        actorUserId: 'user-1',
      }),
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm --filter @pine-connect/api test -- --reporter=verbose 2>&1 | grep -A5 "GET /user/data"
```

Expected: FAIL — `registerUserSarRoute` not found.

- [ ] **Step 3: Create the route handler**

Create `apps/api/src/routes/user-sar-route.ts`:

```typescript
import type { FastifyInstance } from 'fastify';
import { requireEndUser } from '../auth/current-user.js';
import { UserSarService } from '../user-sar/user-sar-service.js';
import { UserSarAssembler } from '../user-sar/user-sar-assembler.js';
import { writeUserSarAuditEvent } from '../user-sar/user-sar-audit.js';

type UserSarConfig = {
  readonly environment: string;
  readonly session: { readonly cookieName: string };
};

type UserSarServices = {
  readonly authService: Parameters<typeof requireEndUser>[2];
  readonly auditWriter: Parameters<typeof writeUserSarAuditEvent>[0]['writer'];
  readonly userRepository: ConstructorParameters<typeof UserSarService>[0]['userRepo'];
  readonly connectionRepository: ConstructorParameters<typeof UserSarService>[0]['connectionRepo'];
  readonly auditEventReader: ConstructorParameters<typeof UserSarService>[0]['auditReader'];
  readonly toolPermissionRepository: ConstructorParameters<typeof UserSarService>[0]['permissionRepo'];
};

const assembler = new UserSarAssembler();

export function registerUserSarRoute(
  app: FastifyInstance,
  config: UserSarConfig,
  services: UserSarServices,
): void {
  app.get('/user/data', {
    schema: {
      tags: ['User'],
      summary: 'GDPR Article 15 — Subject Access Request',
      description:
        'Returns a complete export of all personal data Pine Connect holds about the authenticated user.',
      security: [{ PineConnectSession: [] }],
    },
  }, async (request, reply) => {
    const currentUser = await requireEndUser(request, config, services.authService);
    if (!currentUser.authenticated) {
      return reply.code(currentUser.statusCode).send(currentUser.body);
    }

    const sarService = new UserSarService({
      userRepo: services.userRepository,
      connectionRepo: services.connectionRepository,
      auditReader: services.auditEventReader,
      permissionRepo: services.toolPermissionRepository,
    });

    const result = await sarService.assembleUserData({
      userId: currentUser.user.id,
      requestId: request.id,
      environment: config.environment,
    });

    if (!result.ok) {
      return reply.code(404).send({ error: result.error });
    }

    const sarResponse = assembler.toGdprResponse({
      profile: result.profile,
      connections: result.connections,
      toolPermissions: result.toolPermissions,
      auditEvents: result.auditEvents,
      generatedAt: new Date(),
    });

    await writeUserSarAuditEvent({
      writer: services.auditWriter,
      requestId: request.id,
      environment: config.environment,
      actorUserId: currentUser.user.id,
    });

    return reply.send(sarResponse);
  });
}
```

- [ ] **Step 4: Adapt requireEndUser call signature**

Check the exact signature of `requireEndUser` in `apps/api/src/auth/current-user.ts`:

```bash
grep -n "export.*requireEndUser\|async function requireEndUser" \
  apps/api/src/auth/current-user.ts | head -5
```

Update the route to match the actual signature (typically `requireEndUser(request, config, services)`). Adjust imports if the function expects `services.authService` or a flat `authService` parameter.

- [ ] **Step 5: Run tests to verify they pass**

```bash
pnpm --filter @pine-connect/api test -- --reporter=verbose 2>&1 | grep -A10 "GET /user/data"
```

Expected: All 3 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/routes/user-sar-route.ts \
        apps/api/src/user-sar/__tests__/user-sar-route.test.ts
git commit -m "feat: Add GET /user/data route handler for GDPR Article 15 SAR"
```

---

## Task 5: Register Route in App

Wire the new route into the Fastify app alongside existing routes.

**Files:**
- Modify: `apps/api/src/app.ts`

- [ ] **Step 1: Find the registration location**

```bash
grep -n "registerConnectorRoute\|registerMarketplaceRoute" apps/api/src/app.ts | head -5
```

- [ ] **Step 2: Add the import and registration**

In `apps/api/src/app.ts`, add the import alongside existing route imports:

```typescript
import { registerUserSarRoute } from './routes/user-sar-route.js';
```

Then add the registration call next to the existing route registrations:

```typescript
registerUserSarRoute(app, config, services);
```

- [ ] **Step 3: Check what services are available in app.ts**

```bash
grep -n "services\." apps/api/src/app.ts | grep -E "auditWriter|authService|userRepository|connectionRepository|auditEventReader|toolPermission" | head -10
```

If `userRepository`, `connectionRepository`, `auditEventReader`, or `toolPermissionRepository` are not in the services bundle, check `apps/api/src/runtime/api-service-factory.ts` for the correct names and adjust the route's `UserSarServices` type to match.

- [ ] **Step 4: Verify TypeScript compiles**

```bash
pnpm --filter @pine-connect/api exec tsc --noEmit 2>&1 | head -30
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/app.ts
git commit -m "feat: Register GET /user/data SAR route in Fastify app"
```

---

## Task 6: Full Test Run & Smoke Test

Verify all tests pass and the endpoint responds correctly.

- [ ] **Step 1: Run full api test suite**

```bash
pnpm --filter @pine-connect/api test 2>&1 | tail -20
```

Expected: All tests pass, no regressions.

- [ ] **Step 2: Restart services and smoke test**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
docker compose restart web && sleep 4 && docker logs pine-connect-web 2>&1 | grep -E "Ready|Error" | tail -6
```

- [ ] **Step 3: Test unauthenticated returns 401**

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/user/data
```

Expected: `401`

- [ ] **Step 4: Test authenticated returns GDPR response**

Get a valid session cookie by logging in via the UI, then:

```bash
curl -s -H "Cookie: pine-connect-session=<your-session-token>" \
  http://localhost:3000/user/data | jq '.gdpr.article'
```

Expected: `"15"`

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "feat: GDPR Article 15 SAR endpoint — GET /user/data complete"
```

---

## Self-Review Checklist

- [x] **Spec coverage:** All GDPR Art. 15 fields in response (✓ Task 1); data aggregation from 4 sources (✓ Task 2); audit event on request (✓ Task 3); route auth + error handling (✓ Task 4); route registration (✓ Task 5)
- [x] **Placeholder scan:** No TBD/TODO. Step 3 of Task 2 explicitly tells engineer to inspect `listAuditEvents` filter shape before implementing — avoids guessing
- [x] **Type consistency:** `SarProfile`, `SarConnection`, `SarPermission`, `SarAuditEvent` defined in Task 1 and imported in Task 2. `SarPermission` alias added explicitly
- [x] **No metadata leakage:** Assembler explicitly maps only safe fields; test asserts `metadata` and `requestId` absent from events
- [x] **Token exclusion:** Test asserts `vaultTokenId` absent from `connectedProviders`
