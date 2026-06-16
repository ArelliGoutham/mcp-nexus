# Category A Security — Remaining Items Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the four remaining Category A security items: dependency scanning, key rotation config guard, consent tracking, and authenticated user rate limiting.

**Architecture:** Four independent tasks — each can be merged on its own. No cross-task dependencies. Execute in order 1→4.

**Tech Stack:** GitHub Dependabot, Zod config validation, Kysely migrations, TypeScript strict mode, Vitest.

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `.github/dependabot.yml` | Automated dependency vulnerability scanning |
| Modify | `packages/config/src/config-schema.ts` | Enforce key version format in prod |
| Create | `docs/operations/key-rotation-runbook.md` | Key rotation procedures |
| Create | `packages/db/src/migrations/0024_create_user_consents.ts` | `user_consents` table |
| Modify | `packages/db/src/database.ts` | Add `UserConsentTable` interface |
| Modify | `packages/db/src/auth/kysely-auth-repository.ts` | Write default consent on user upsert |
| Modify | `apps/api/src/user-sar/user-sar-service.ts` | Include consents in SAR data |
| Modify | `apps/api/src/user-sar/user-sar-assembler.ts` | Include consents in GDPR response |
| Modify | `apps/api/src/app.ts` | Add per-user HTTP rate limit bucket |

---

## Task 1: Dependency Scanning via Dependabot

**Files:**
- Create: `.github/dependabot.yml`

- [ ] **Step 1: Check if dependabot.yml already exists**

```bash
ls /Users/arelligoutham/Desktop/pine-connect/.github/
```

- [ ] **Step 2: Create dependabot.yml**

Create `/Users/arelligoutham/Desktop/pine-connect/.github/dependabot.yml`:

```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "weekly"
      day: "monday"
      time: "09:00"
      timezone: "Asia/Kolkata"
    open-pull-requests-limit: 10
    labels:
      - "dependencies"
      - "security"
    commit-message:
      prefix: "chore"
      prefix-development: "chore"
      include: "scope"
    groups:
      development-dependencies:
        dependency-type: "development"
      production-dependencies:
        dependency-type: "production"
```

- [ ] **Step 3: Verify the file is valid YAML**

```bash
python3 -c "import yaml; yaml.safe_load(open('/Users/arelligoutham/Desktop/pine-connect/.github/dependabot.yml'))" && echo "Valid YAML"
```

Expected: `Valid YAML`

- [ ] **Step 4: Commit**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git add .github/dependabot.yml
git commit -m "chore: Add Dependabot weekly dependency vulnerability scanning"
```

---

## Task 2: Key Rotation Config Guard + Runbook

**Files:**
- Modify: `packages/config/src/config-schema.ts`
- Create: `docs/operations/key-rotation-runbook.md`

### Step 2a: Config guard

- [ ] **Step 1: Read the current TOKEN_ENCRYPTION_KEY_VERSION validation**

```bash
sed -n '205,220p' /Users/arelligoutham/Desktop/pine-connect/packages/config/src/config-schema.ts
```

- [ ] **Step 2: Check what prod environment validation looks like**

```bash
grep -n "prod\|NODE_ENV\|PINE_ENV\|environment.*prod\|refine.*prod" \
  /Users/arelligoutham/Desktop/pine-connect/packages/config/src/config-schema.ts | head -20
```

- [ ] **Step 3: Add format validation to TOKEN_ENCRYPTION_KEY_VERSION**

The current schema has:
```typescript
TOKEN_ENCRYPTION_KEY_VERSION: z.string().min(1),
```

Find that line and replace it with a stricter schema that rejects the local default in production. The key version format should be `<environment>-v<number>` or a KMS key alias. Add a refinement:

In `packages/config/src/config-schema.ts`, find and update the `TOKEN_ENCRYPTION_KEY_VERSION` line:

```typescript
TOKEN_ENCRYPTION_KEY_VERSION: z
  .string()
  .min(1)
  .refine(
    (v) => v !== 'local-v1' || process.env['PINE_ENV'] !== 'prod',
    'TOKEN_ENCRYPTION_KEY_VERSION must not use local default in production',
  ),
```

Use `replace_string_in_file` to make this change — include 3 lines of context before and after.

- [ ] **Step 4: Verify config package still compiles**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/config exec tsc --noEmit 2>&1 | head -10
```

Expected: No errors.

- [ ] **Step 5: Commit the config guard**

```bash
git add packages/config/src/config-schema.ts
git commit -m "feat: Reject local TOKEN_ENCRYPTION_KEY_VERSION default in production"
```

### Step 2b: Runbook doc

- [ ] **Step 6: Create the runbook**

Create `docs/operations/key-rotation-runbook.md`:

```markdown
# Key Rotation Runbook

This document covers rotation procedures for Pine Connect cryptographic secrets.

## Secrets Requiring Rotation

| Secret | Env Var | Rotation Frequency | Impact of Compromise |
|--------|---------|-------------------|---------------------|
| Session signing secret | `SESSION_SECRET` | Every 90 days or on suspected leak | All active sessions invalidated |
| Token encryption key (local) | `TOKEN_ENCRYPTION_LOCAL_SECRET` | Every 90 days or on suspected leak | All stored vault tokens must be re-encrypted |
| KMS key (production) | `TOKEN_ENCRYPTION_KMS_KEY_ID` | Managed by AWS/GCP KMS auto-rotation | KMS handles transparently |
| Key version tag | `TOKEN_ENCRYPTION_KEY_VERSION` | On every key rotation | Must match the active encryption key |

---

## 1. Rotating SESSION_SECRET

Session tokens are signed with HS256. Rotating this key invalidates all active sessions — users will be logged out.

**Steps:**
1. Generate a new secret (minimum 32 characters):
   ```bash
   openssl rand -base64 48
   ```
2. Update `SESSION_SECRET` in your secret manager / deployment env
3. Deploy the updated config
4. All existing sessions will be invalidated on the next request — users re-authenticate automatically

**Zero-downtime option:** Not supported. Session invalidation is instantaneous on deploy.

---

## 2. Rotating TOKEN_ENCRYPTION_LOCAL_SECRET (local/dev only)

This is used by `LocalTokenCipher` to encrypt vault tokens at rest. Rotating requires re-encrypting all stored tokens.

> **Production note:** Production uses KMS. See section 3.

**Steps:**
1. Generate a new secret:
   ```bash
   openssl rand -base64 48
   ```
2. Update `TOKEN_ENCRYPTION_LOCAL_SECRET`
3. Increment `TOKEN_ENCRYPTION_KEY_VERSION` (e.g., `local-v1` → `local-v2`)
4. Deploy — new tokens will be encrypted with the new key
5. Existing tokens encrypted with the old key will fail to decrypt on next use → user's connection will be marked `reconnect_required` → they will be prompted to re-authenticate with the provider

**If you need to re-encrypt existing tokens without user disruption:**
- This requires a migration script that reads and re-encrypts each vault token. Contact the platform team — this is a data migration, not a config change.

---

## 3. KMS Key Rotation (Production)

AWS KMS and GCP Cloud KMS support automatic key rotation. Existing ciphertext is not automatically re-encrypted — it remains decryptable with the old key material. New encryptions use the new key.

**AWS KMS:**
```bash
aws kms enable-key-rotation --key-id <key-id>
```

**What to update in config after rotation:**
- `TOKEN_ENCRYPTION_KEY_VERSION` — update to reflect the new key version/alias
- `TOKEN_ENCRYPTION_KMS_KEY_ID` — only if the key alias changes

---

## 4. Emergency Rotation (Suspected Compromise)

If a secret is suspected to be compromised:

1. **Rotate immediately** using the steps above
2. **Revoke all user connections** — run the admin kill-switch if necessary
3. **Check audit logs** for suspicious activity in the 48h before the suspected compromise
4. **Notify affected users** if vault tokens may have been decrypted

**Audit query:**
```sql
SELECT * FROM audit_events
WHERE created_at >= now() - interval '48 hours'
AND decision = 'allow'
AND event_type LIKE 'mcp.%'
ORDER BY created_at DESC;
```
```

- [ ] **Step 7: Commit the runbook**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git add docs/operations/key-rotation-runbook.md
git commit -m "docs: Add key rotation runbook for SESSION_SECRET and token encryption keys"
```

---

## Task 3: Consent Tracking

**Files:**
- Create: `packages/db/src/migrations/0024_create_user_consents.ts`
- Modify: `packages/db/src/database.ts`
- Modify: `packages/db/src/auth/kysely-auth-repository.ts`
- Modify: `apps/api/src/user-sar/user-sar-service.ts`
- Modify: `apps/api/src/user-sar/user-sar-assembler.ts`

### Step 3a: Database migration

- [ ] **Step 1: Check existing migration structure**

```bash
head -30 /Users/arelligoutham/Desktop/pine-connect/packages/db/src/migrations/0023_harden_commercial_readiness_constraints.ts
```

Use the same `Kysely` migration pattern found there.

- [ ] **Step 2: Create the migration**

Create `packages/db/src/migrations/0024_create_user_consents.ts`:

```typescript
import type { Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('user_consents')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(db.fn.gen_random_uuid()),
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('pine_users.id').onDelete('cascade'),
    )
    .addColumn('consent_type', 'text', (col) => col.notNull())
    .addColumn('granted', 'boolean', (col) => col.notNull())
    .addColumn('granted_at', 'timestamptz')
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('ip_address', 'text')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(db.fn.now()),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(db.fn.now()),
    )
    .execute();

  await db.schema
    .createIndex('idx_user_consents_user_id')
    .on('user_consents')
    .column('user_id')
    .execute();

  // Unique: one consent record per user per consent type
  await db.schema
    .createIndex('idx_user_consents_user_id_type')
    .on('user_consents')
    .columns(['user_id', 'consent_type'])
    .unique()
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('user_consents').execute();
}
```

- [ ] **Step 3: Check how migrations are registered**

```bash
grep -n "0023\|migrations\|migrationProvider" \
  packages/db/src/migrations/index.ts 2>/dev/null \
  || grep -rn "0023\|getMigrations\|migrationFolder" packages/db/src/ --include="*.ts" | grep -v test | head -10
```

Register the new migration the same way as existing ones.

- [ ] **Step 4: Add UserConsentTable to database.ts**

In `packages/db/src/database.ts`, find the `PineDatabase` interface (which lists all tables) and:

1. Add the `UserConsentTable` interface near other user-related tables:

```typescript
export interface UserConsentTable {
  readonly id: Generated<string>;
  readonly user_id: string;
  readonly consent_type: string;
  readonly granted: boolean;
  readonly granted_at: NullableTimestampColumn;
  readonly revoked_at: NullableTimestampColumn;
  readonly ip_address: string | null;
  readonly created_at: TimestampColumn;
  readonly updated_at: TimestampColumn;
}
```

2. Add `readonly user_consents: UserConsentTable;` to the `PineDatabase` interface.

Use `replace_string_in_file` to make both changes with proper context lines.

- [ ] **Step 5: Verify the db package compiles**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/db exec tsc --noEmit 2>&1 | head -10
```

Expected: No errors.

- [ ] **Step 6: Commit the migration and schema**

```bash
git add packages/db/src/migrations/0024_create_user_consents.ts \
        packages/db/src/database.ts \
        packages/db/src/migrations/index.ts
git commit -m "feat: Add user_consents table for GDPR consent tracking"
```

### Step 3b: Write default consent on user creation

- [ ] **Step 7: Add writeDefaultConsent to KyselyAuthRepository**

In `packages/db/src/auth/kysely-auth-repository.ts`, add a method that upserts the `data_processing` consent for a user. This should be called after a successful `upsertUser`:

```typescript
async upsertDefaultConsent(userId: string): Promise<void> {
  await this.db
    .insertInto('user_consents')
    .values({
      user_id: userId,
      consent_type: 'data_processing',
      granted: true,
      granted_at: sql<Date>`now()`,
    })
    .onConflict((oc) =>
      oc.columns(['user_id', 'consent_type']).doNothing(),
    )
    .execute();
}
```

`DO NOTHING` on conflict means repeat logins don't overwrite an existing consent record.

- [ ] **Step 8: Write a test for upsertDefaultConsent**

In `packages/db/src/__tests__/` (find existing auth repo test file):

```bash
find /Users/arelligoutham/Desktop/pine-connect/packages/db/src/__tests__ -name "*auth*" | head -5
```

Add a test to the existing auth repository test file:

```typescript
it('upsertDefaultConsent creates data_processing consent for new user', async () => {
  const user = await repo.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'sub-consent-test',
    email: 'consent@example.com',
    displayName: 'Consent Test',
    roles: ['user'],
    status: 'active',
  });

  await repo.upsertDefaultConsent(user.id);

  const consents = await testDb
    .selectFrom('user_consents')
    .selectAll()
    .where('user_id', '=', user.id)
    .execute();

  expect(consents).toHaveLength(1);
  expect(consents[0]!.consent_type).toBe('data_processing');
  expect(consents[0]!.granted).toBe(true);
});

it('upsertDefaultConsent is idempotent on repeat calls', async () => {
  const user = await repo.upsertUser({
    authProvider: 'keycloak',
    authSubject: 'sub-consent-idempotent',
    email: 'consent2@example.com',
    displayName: 'Consent Idem',
    roles: ['user'],
    status: 'active',
  });

  await repo.upsertDefaultConsent(user.id);
  await repo.upsertDefaultConsent(user.id); // second call

  const consents = await testDb
    .selectFrom('user_consents')
    .selectAll()
    .where('user_id', '=', user.id)
    .execute();

  expect(consents).toHaveLength(1); // still 1 — idempotent
});
```

Run the DB tests to verify:

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/db test 2>&1 | tail -15
```

- [ ] **Step 9: Call upsertDefaultConsent from auth-service.ts**

In `packages/auth/src/auth-service.ts`, the `continueWithIdentity` method calls `this.repository.upsertUser(input.identity)`. After that call (line ~162), add:

```typescript
const user = await this.repository.upsertUser(input.identity);
// Write default data_processing consent if this is a new or returning user.
// upsertDefaultConsent is idempotent — safe to call on every login.
await this.repository.upsertDefaultConsent(user.id);
```

**Before adding this call**, check that `this.repository` interface (`AuthRepository` in `packages/auth/src/auth-ports.ts`) includes `upsertDefaultConsent`. If not, add it to the interface:

```bash
grep -n "upsertUser\|interface.*Repository\|AuthRepository" packages/auth/src/auth-ports.ts | head -10
```

Add `upsertDefaultConsent(userId: string): Promise<void>;` to the `AuthRepository` interface.

- [ ] **Step 10: Verify auth package compiles**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/auth exec tsc --noEmit 2>&1 | head -10
```

- [ ] **Step 11: Commit**

```bash
git add packages/db/src/auth/kysely-auth-repository.ts \
        packages/auth/src/auth-ports.ts \
        packages/auth/src/auth-service.ts
git commit -m "feat: Write default data_processing consent on user upsert"
```

### Step 3c: Include consents in SAR response

- [ ] **Step 12: Add findByUserId to consent repo (or inline in SAR service)**

Add a method to `KyselyAuthRepository` (or a new `KyselyConsentRepository`) to fetch consents:

```typescript
async findUserConsents(userId: string): Promise<ReadonlyArray<{
  consentType: string;
  granted: boolean;
  grantedAt: Date | null;
  revokedAt: Date | null;
}>> {
  const rows = await this.db
    .selectFrom('user_consents')
    .select(['consent_type', 'granted', 'granted_at', 'revoked_at'])
    .where('user_id', '=', userId)
    .execute();

  return rows.map((r) => ({
    consentType: r.consent_type,
    granted: r.granted,
    grantedAt: r.granted_at,
    revokedAt: r.revoked_at,
  }));
}
```

- [ ] **Step 13: Add SarConsent type to user-sar-assembler.ts**

In `apps/api/src/user-sar/user-sar-assembler.ts`, add:

```typescript
export interface SarConsent {
  readonly consentType: string;
  readonly granted: boolean;
  readonly grantedAt: Date | null;
  readonly revokedAt: Date | null;
}
```

Add `readonly consents: readonly SarConsent[];` to `SarInput`.

Update `toGdprResponse` to include `consents` in the return value:

```typescript
consents: input.consents.map((c) => ({
  consentType: c.consentType,
  granted: c.granted,
  grantedAt: c.grantedAt ? c.grantedAt.toISOString() : null,
  revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
})),
```

- [ ] **Step 14: Update UserSarService to fetch consents**

In `apps/api/src/user-sar/user-sar-service.ts`, add `consentRepo` to `UserSarDeps` and include it in `Promise.all`:

```typescript
// In UserSarDeps:
readonly consentRepo: {
  findUserConsents(userId: string): Promise<ReadonlyArray<{
    consentType: string;
    granted: boolean;
    grantedAt: Date | null;
    revokedAt: Date | null;
  }>>;
};

// In assembleUserData Promise.all:
const [user, connections, auditResult, permissions, consents] = await Promise.all([
  this.deps.userRepo.findById(input.userId),
  this.deps.connectionRepo.findByUserId(input.userId),
  this.deps.auditReader.listUserAuditEventsForSar({ ... }),
  this.deps.permissionRepo.findByUserId(input.userId),
  this.deps.consentRepo.findUserConsents(input.userId),
]);

// In return:
return {
  ok: true,
  ...
  consents: consents.map((c) => ({ ... })),
};
```

- [ ] **Step 15: Wire consentRepo in the route handler and app.ts**

In `apps/api/src/routes/user-sar-route.ts` and `apps/api/src/app.ts`, pass `consentRepository` (add it to `ApiServiceBundle` if needed) into the SAR service deps.

Check if `KyselyAuthRepository` now has `findUserConsents` — if so, the existing `userRepository` in the bundle can serve double duty. Otherwise add a new `consentRepository` field.

- [ ] **Step 16: Run all SAR tests**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/api test -- user-sar --reporter=verbose 2>&1 | tail -20
```

Fix any failures (update mocks to include `consentRepo`).

- [ ] **Step 17: Commit**

```bash
git add apps/api/src/user-sar/ \
        packages/db/src/auth/kysely-auth-repository.ts
git commit -m "feat: Include user consents in GDPR SAR response"
```

---

## Task 4: Authenticated User Rate Limiting

**Files:**
- Modify: `apps/api/src/app.ts`

The current IP-based rate limiter in `registerHttpRateLimit` uses `request.ip` as the bucket key. We add a second bucket map keyed by `userId`, extracted from the session JWT without re-validating (decode only, no signature check — the payload is untrusted for auth but safe for rate limiting since the worst case is a fake userId that gets its own bucket).

- [ ] **Step 1: Read the full registerHttpRateLimit function**

```bash
sed -n '695,745p' /Users/arelligoutham/Desktop/pine-connect/apps/api/src/app.ts
```

- [ ] **Step 2: Check session cookie config and JWT structure**

```bash
grep -n "cookieName\|SESSION_COOKIE\|session.*cookie" packages/config/src/config-schema.ts | head -5
grep -n "sub\|userId\|jwt.*decode\|jwtDecode\|parseJwt" packages/auth/src/session-codec.ts | head -15
```

- [ ] **Step 3: Write a test for the user rate limit behaviour**

Find the existing rate-limit test or create one:

```bash
find /Users/arelligoutham/Desktop/pine-connect/apps/api/src -name "*rate*" -o -name "*limit*" | grep test | head -5
```

Add tests to verify:
1. Requests with the same session JWT userId hit the same user bucket regardless of IP
2. Requests without a session cookie fall through to IP-only limiting
3. User rate limit returns 429 after limit is exceeded

- [ ] **Step 4: Add userId extraction helper**

In `apps/api/src/app.ts`, add a helper above `registerHttpRateLimit`:

```typescript
/**
 * Extracts the `sub` claim from a JWT without validating the signature.
 * Used only for rate-limit bucketing — NOT for authentication.
 */
function extractJwtSubjectUnsafe(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1]!, 'base64url').toString('utf8'),
    );
    return typeof payload?.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
```

- [ ] **Step 5: Add user bucket to registerHttpRateLimit**

In `registerHttpRateLimit`, add a second bucket map and check it in the `onRequest` hook:

```typescript
function registerHttpRateLimit(app: FastifyInstance, config: PineConfig): void {
  if (!config.http.rateLimitEnabled) {
    return;
  }

  const ipBuckets = new Map<string, { count: number; resetAtMs: number }>();
  const userBuckets = new Map<string, { count: number; resetAtMs: number }>();
  const windowMs = config.http.rateLimitWindowSeconds * 1000;

  const checkBucket = (
    buckets: Map<string, { count: number; resetAtMs: number }>,
    key: string,
    nowMs: number,
    limit: number,
  ): { allowed: boolean; retryAfterSeconds: number } => {
    const existing = buckets.get(key);
    const bucket =
      existing === undefined || existing.resetAtMs <= nowMs
        ? { count: 0, resetAtMs: nowMs + windowMs }
        : existing;

    bucket.count += 1;
    buckets.set(key, bucket);

    if (bucket.count <= limit) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAtMs - nowMs) / 1000)),
    };
  };

  app.addHook('onRequest', (request, reply, done) => {
    const requestPath = request.url.split('?', 1)[0] ?? request.url;
    if (requestPath === HEALTH_RATE_LIMIT_EXEMPT_PATH) {
      done();
      return;
    }

    const nowMs = Date.now();

    // IP-based rate limit
    const ipKey = request.ip || request.socket.remoteAddress || 'unknown';
    const ipResult = checkBucket(ipBuckets, ipKey, nowMs, config.http.rateLimitMaxRequests);
    if (!ipResult.allowed) {
      reply.header('retry-after', String(ipResult.retryAfterSeconds));
      reply.code(429).send({ error: 'rate_limit_exceeded', message: 'Too many requests.' });
      return;
    }

    // Per-user rate limit (authenticated requests only)
    const sessionCookie = request.cookies[config.session.cookieName];
    if (sessionCookie !== undefined) {
      const userId = extractJwtSubjectUnsafe(sessionCookie);
      if (userId !== null) {
        const userResult = checkBucket(userBuckets, userId, nowMs, config.http.rateLimitMaxRequests);
        if (!userResult.allowed) {
          reply.header('retry-after', String(userResult.retryAfterSeconds));
          reply.code(429).send({ error: 'rate_limit_exceeded', message: 'Too many requests.' });
          return;
        }
      }
    }

    done();
  });
}
```

**Note:** This replaces the existing `registerHttpRateLimit` implementation. The old `buckets` map becomes `ipBuckets`. Preserve the same logic — only adds the user bucket.

- [ ] **Step 6: Verify TypeScript compiles**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/api exec tsc --noEmit 2>&1 | grep "app.ts" | head -10
```

Fix any errors.

- [ ] **Step 7: Run full API tests**

```bash
pnpm --filter @pine-connect/api test 2>&1 | grep -E "Test Files|Tests |pass|fail" | tail -5
```

Expected: Same pass count as before (800+), no new failures from our changes.

- [ ] **Step 8: Commit**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
git add apps/api/src/app.ts
git commit -m "feat: Add per-user HTTP rate limiting alongside existing IP-based limiting"
```

---

## Final Verification

- [ ] **Run full api test suite**

```bash
cd /Users/arelligoutham/Desktop/pine-connect
pnpm --filter @pine-connect/api test 2>&1 | tail -10
```

- [ ] **Smoke test the SAR endpoint still returns consents**

```bash
# Get a session cookie by logging in via the UI, then:
curl -s -H "Cookie: pine-connect-session=<session>" \
  http://localhost:4000/user/data | jq '.consents'
```

Expected: Array containing `{ "consentType": "data_processing", "granted": true, ... }`

- [ ] **Smoke test 401 for unauthenticated SAR**

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:4000/user/data
```

Expected: `401`

---

## Self-Review

- [x] **Spec coverage:** Dependabot (Task 1) ✓; key rotation guard + runbook (Task 2) ✓; consent schema + creation + SAR inclusion (Task 3) ✓; per-user rate limit (Task 4) ✓
- [x] **Placeholder scan:** No TBDs. Step 3 explicitly tells engineer to check migration registration pattern. Step 4 tells engineer to verify cookie name config.
- [x] **Type consistency:** `SarConsent` defined in assembler and referenced in service. `UserConsentTable` added to PineDatabase before use in repository.
- [x] **Security:** `extractJwtSubjectUnsafe` explicitly documented as non-auth use; worst case is an attacker faking their userId gets a separate bucket — still bounded by IP limit.
