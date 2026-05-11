# Slice 28 KMS Token Encryption Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Phase 3 token encryption foundation by introducing a KMS-shaped envelope encryption boundary for production while preserving deterministic local/dev token-vault testing.

**Architecture:** Keep token material behind the existing `packages/vault` service boundary. Extend the existing `TokenCipher` contract to carry key ID and algorithm metadata, add local and fake-KMS cipher implementations, persist encryption metadata in `vault_tokens`, and make production configuration fail closed unless KMS mode has a non-local provider and key ID.

**Tech Stack:** TypeScript, Kysely/PostgreSQL, Fastify config, Zod config validation, Vitest, existing vault/token repositories, existing audit and masking conventions.

---

## Scope

Slice 28 covers token encryption foundation only.

In scope:

- Harden the existing `TokenCipher` and `EncryptedTokenValue` boundary.
- Add KMS provider/key ID config on top of existing `TOKEN_ENCRYPTION_MODE` and `TOKEN_ENCRYPTION_KEY_VERSION`.
- Add a deterministic fake-KMS cipher for local/dev tests.
- Add production config validation that blocks local/fake encryption in production.
- Add encryption key ID and algorithm metadata to vault token persistence.
- Add a safe re-encryption planning read model.
- Update docs and tracker.

Out of scope:

- Cloud-specific AWS/GCP/Azure SDK calls.
- Provider token revoke/delete flows. Those are Slice 29.
- Immutable audit storage. That is Slice 32.
- Emergency kill switches and rate limits. Those are Slice 31.

## Expected File Map

- Modify: `packages/config/src/config-schema.ts`  
  Add `TOKEN_ENCRYPTION_KMS_PROVIDER`, `TOKEN_ENCRYPTION_KMS_KEY_ID`, and vault KMS config mapping.
- Modify: `packages/config/src/__tests__/config-schema.test.ts`  
  Add production fail-closed and fake-KMS lower-environment tests.
- Modify: `.env.example`  
  Document local defaults for new KMS config fields.
- Modify: `packages/vault/src/vault-ports.ts`  
  Extend `EncryptedTokenValue` and update `TokenCipher.decrypt` to accept the full encrypted token value.
- Modify: `packages/vault/src/vault-schemas.ts`  
  Validate `ciphertext`, `keyId`, `keyVersion`, and `algorithm`.
- Modify: `packages/vault/src/local-token-cipher.ts`  
  Return local key ID and algorithm metadata; accept full encrypted token values for decrypt.
- Create: `packages/vault/src/fake-kms-token-cipher.ts`  
  Deterministic fake-KMS implementation for local/dev tests only.
- Modify: `packages/vault/src/vault-token-service.ts`  
  Pass full encrypted token values into decrypt and expose safe key metadata only.
- Modify: `packages/vault/src/index.ts`  
  Export the new fake-KMS test adapter and updated types.
- Modify: `packages/vault/src/__tests__/local-token-cipher.test.ts`
- Create: `packages/vault/src/__tests__/fake-kms-token-cipher.test.ts`
- Modify: `packages/vault/src/__tests__/vault-token-service.test.ts`
- Create: `packages/db/src/migrations/0009_add_vault_token_encryption_metadata.ts`
- Modify: `packages/db/src/database.ts`
- Modify: `packages/db/src/vault/kysely-vault-token-repository.ts`
- Modify: `packages/db/src/__tests__/vault-token-repository.test.ts`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`

## Task 1: Config Fails Closed For Production Vault Encryption

Security critical: yes. Production must not start with local or fake token encryption.

- [ ] **Step 1: Write failing config tests**

In `packages/config/src/__tests__/config-schema.test.ts`, add tests:

```ts
it('requires KMS provider and key ID when vault encryption is kms', () => {
  expect(() =>
    loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'prod',
      NODE_ENV: 'production',
      AUTH_MODE: 'keycloak',
      SESSION_COOKIE_SECURE: 'true',
      APP_BASE_URL: 'https://app.pineconnect.example',
      API_PUBLIC_URL: 'https://api.pineconnect.example',
      ...nonLocalHttpsUrls,
      TOKEN_ENCRYPTION_MODE: 'kms',
      TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
      TOKEN_ENCRYPTION_KEY_VERSION: 'prod-v1',
      TOKEN_ENCRYPTION_KMS_PROVIDER: undefined,
      TOKEN_ENCRYPTION_KMS_KEY_ID: undefined,
    }),
  ).toThrow(/TOKEN_ENCRYPTION_KMS/u);
});

it('rejects fake KMS provider in production', () => {
  expect(() =>
    loadConfigFromEnv({
      ...validEnv,
      PINE_ENV: 'prod',
      NODE_ENV: 'production',
      AUTH_MODE: 'keycloak',
      SESSION_COOKIE_SECURE: 'true',
      APP_BASE_URL: 'https://app.pineconnect.example',
      API_PUBLIC_URL: 'https://api.pineconnect.example',
      ...nonLocalHttpsUrls,
      TOKEN_ENCRYPTION_MODE: 'kms',
      TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
      TOKEN_ENCRYPTION_KEY_VERSION: 'prod-v1',
      TOKEN_ENCRYPTION_KMS_PROVIDER: 'local-fake',
      TOKEN_ENCRYPTION_KMS_KEY_ID: 'fake-prod-key',
    }),
  ).toThrow(/local-fake/u);
});

it('loads fake KMS config in local for deterministic tests', () => {
  const config = loadConfigFromEnv({
    ...validEnv,
    TOKEN_ENCRYPTION_MODE: 'kms',
    TOKEN_ENCRYPTION_LOCAL_SECRET: undefined,
    TOKEN_ENCRYPTION_KEY_VERSION: 'fake-v1',
    TOKEN_ENCRYPTION_KMS_PROVIDER: 'local-fake',
    TOKEN_ENCRYPTION_KMS_KEY_ID: 'fake-local-key',
  });

  expect(config.vault).toEqual({
    encryptionMode: 'kms',
    localSecret: null,
    keyVersion: 'fake-v1',
    kms: {
      provider: 'local-fake',
      keyId: 'fake-local-key',
    },
  });
});
```

- [ ] **Step 2: Run config tests and verify failure**

Run:

```bash
pnpm --filter @pine-connect/config test
```

Expected: fails because `TOKEN_ENCRYPTION_KMS_PROVIDER`, `TOKEN_ENCRYPTION_KMS_KEY_ID`, and `config.vault.kms` are not implemented.

- [ ] **Step 3: Implement config schema**

In `packages/config/src/config-schema.ts`:

- Add `tokenEncryptionKmsProviderSchema = z.enum(['local-fake', 'aws', 'gcp', 'azure'])`.
- Add optional raw fields `TOKEN_ENCRYPTION_KMS_PROVIDER` and `TOKEN_ENCRYPTION_KMS_KEY_ID`.
- Require both fields when `TOKEN_ENCRYPTION_MODE='kms'`.
- Reject `TOKEN_ENCRYPTION_KMS_PROVIDER='local-fake'` when `PINE_ENV='prod'`.
- Add `config.vault.kms`.

Use this output shape:

```ts
readonly vault: {
  readonly encryptionMode: 'local' | 'kms';
  readonly localSecret: string | null;
  readonly keyVersion: string;
  readonly kms: null | {
    readonly provider: 'local-fake' | 'aws' | 'gcp' | 'azure';
    readonly keyId: string;
  };
};
```

- [ ] **Step 4: Update `.env.example`**

Add local defaults:

```text
TOKEN_ENCRYPTION_KMS_PROVIDER=local-fake
TOKEN_ENCRYPTION_KMS_KEY_ID=local-fake-key
```

Keep `TOKEN_ENCRYPTION_MODE=local` as the default local mode.

- [ ] **Step 5: Verify config tests pass**

Run:

```bash
pnpm --filter @pine-connect/config test
```

Expected: config tests pass.

## Task 2: Extend Vault Encryption Metadata Contract

Security critical: yes. Metadata must be safe to persist and safe to show in admin evidence; ciphertext remains sensitive and must not leave vault internals.

- [ ] **Step 1: Write failing schema and cipher tests**

In `packages/vault/src/__tests__/local-token-cipher.test.ts`, update expectations:

```ts
expect(encrypted).toMatchObject({
  keyId: 'local',
  keyVersion: 'local-v1',
  algorithm: 'AES-256-GCM',
});
await expect(cipher.decrypt(encrypted, context)).resolves.toBe(plaintext);
```

Create `packages/vault/src/__tests__/fake-kms-token-cipher.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { FakeKmsTokenCipher } from '../fake-kms-token-cipher.js';

describe('FakeKmsTokenCipher', () => {
  it('round trips token material with KMS-shaped metadata', async () => {
    const cipher = new FakeKmsTokenCipher({
      keyId: 'fake-local-key',
      keyVersion: 'fake-v1',
    });
    const context = {
      userConnectionId: '11111111-1111-4111-8111-111111111111',
      tokenType: 'access_token',
    } as const;

    const encrypted = await cipher.encrypt('provider-token', context);

    expect(encrypted).toMatchObject({
      keyId: 'fake-local-key',
      keyVersion: 'fake-v1',
      algorithm: 'FAKE-KMS-AES-256-GCM',
    });
    expect(encrypted.ciphertext).toMatch(/^kms:v1:/u);
    expect(JSON.stringify(encrypted)).not.toContain('provider-token');
    await expect(cipher.decrypt(encrypted, context)).resolves.toBe('provider-token');
  });
});
```

- [ ] **Step 2: Run vault tests and verify failure**

Run:

```bash
pnpm --filter @pine-connect/vault test
```

Expected: fails because metadata fields and fake KMS cipher do not exist.

- [ ] **Step 3: Update `packages/vault/src/vault-ports.ts`**

Change `EncryptedTokenValue` to:

```ts
export interface EncryptedTokenValue {
  readonly ciphertext: string;
  readonly keyId: string;
  readonly keyVersion: string;
  readonly algorithm: string;
}
```

Change `TokenCipher.decrypt` to:

```ts
decrypt(encryptedToken: EncryptedTokenValue, context: TokenCipherContext): Promise<string>;
```

- [ ] **Step 4: Update `packages/vault/src/vault-schemas.ts`**

Allow local and fake-KMS ciphertext formats:

```ts
export const encryptedTokenCiphertextSchema = z
  .string()
  .regex(/^(local:v1|kms:v1):[A-Za-z0-9_:-]+$/u);

export const encryptedTokenValueSchema = z.object({
  ciphertext: encryptedTokenCiphertextSchema,
  keyId: z.string().min(1).max(240),
  keyVersion: z.string().min(1).max(120),
  algorithm: z.string().min(1).max(120),
});
```

- [ ] **Step 5: Update `LocalTokenCipher`**

Return:

```ts
{
  ciphertext: `local:v1:${iv}:${tag}:${ciphertext}`,
  keyId: 'local',
  keyVersion: this.keyVersion,
  algorithm: 'AES-256-GCM',
}
```

Update decrypt to read `encryptedToken.ciphertext` and reject non-local algorithms with the existing safe error.

- [ ] **Step 6: Add `FakeKmsTokenCipher`**

Create `packages/vault/src/fake-kms-token-cipher.ts`. It may internally reuse AES-GCM with a deterministic key derived from `keyId:keyVersion`, but it must emit `kms:v1:` ciphertext and fake-KMS algorithm metadata.

- [ ] **Step 7: Update exports**

Export `FakeKmsTokenCipher` and updated types from `packages/vault/src/index.ts`.

- [ ] **Step 8: Verify vault tests pass**

Run:

```bash
pnpm --filter @pine-connect/vault test
```

Expected: vault tests pass after updating affected service tests.

## Task 3: Persist Encryption Metadata On Vault Tokens

Security critical: yes. Persistence must store enough metadata to decrypt and plan key rotation without returning plaintext.

- [ ] **Step 1: Write failing DB repository tests**

In `packages/db/src/__tests__/vault-token-repository.test.ts`, update encrypted token fixtures:

```ts
const encryptedToken = {
  ciphertext: 'kms:v1:ZmFrZQ:bm9uY2U:Y2lwaGVydGV4dA',
  keyId: 'fake-local-key',
  keyVersion: 'fake-v1',
  algorithm: 'FAKE-KMS-AES-256-GCM',
};
```

Assert DB row includes:

```ts
expect(row).toEqual({
  ciphertext: encryptedToken.ciphertext,
  key_id: encryptedToken.keyId,
  key_version: encryptedToken.keyVersion,
  encryption_algorithm: encryptedToken.algorithm,
  scopes: ['orders.read', 'profile.read'],
  rotated_at: rotatedAt,
});
```

- [ ] **Step 2: Run DB tests and verify failure**

Run with the repo's DB test convention:

```bash
pnpm --filter @pine-connect/db build
RUN_DB_TESTS=true pnpm --filter @pine-connect/db exec vitest run src/__tests__/vault-token-repository.test.ts
```

Expected: fails because `vault_tokens.key_id` and `vault_tokens.encryption_algorithm` do not exist.

- [ ] **Step 3: Add migration**

Create `packages/db/src/migrations/0009_add_vault_token_encryption_metadata.ts`:

```ts
import { sql } from 'kysely';
import type { Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table vault_tokens
      add column if not exists key_id text not null default 'local',
      add column if not exists encryption_algorithm text not null default 'AES-256-GCM'
  `.execute(db);

  await sql`
    alter table vault_tokens
      add constraint vault_tokens_key_id_not_empty check (key_id <> ''),
      add constraint vault_tokens_encryption_algorithm_not_empty check (encryption_algorithm <> '')
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table vault_tokens
      drop constraint if exists vault_tokens_encryption_algorithm_not_empty,
      drop constraint if exists vault_tokens_key_id_not_empty
  `.execute(db);

  await sql`
    alter table vault_tokens
      drop column if exists encryption_algorithm,
      drop column if exists key_id
  `.execute(db);
}
```

- [ ] **Step 4: Update database types and repository mapping**

In `packages/db/src/database.ts`, add:

```ts
readonly key_id: string;
readonly encryption_algorithm: string;
```

to `VaultTokenTable`.

In `packages/db/src/vault/kysely-vault-token-repository.ts`, write and map:

```ts
key_id: encryptedToken.keyId,
encryption_algorithm: encryptedToken.algorithm,
```

and return:

```ts
encryptedToken: {
  ciphertext: row.ciphertext,
  keyId: row.key_id,
  keyVersion: row.key_version,
  algorithm: row.encryption_algorithm,
}
```

- [ ] **Step 5: Verify DB tests pass**

Run:

```bash
pnpm --filter @pine-connect/db build
RUN_DB_TESTS=true pnpm --filter @pine-connect/db exec vitest run src/__tests__/vault-token-repository.test.ts
```

Expected: DB repository tests pass.

## Task 4: Wire Full Encrypted Token Values Through Vault Service

Security critical: yes. Decrypt paths must receive stored key metadata and still return raw tokens only to backend runtime callers.

- [ ] **Step 1: Update failing service tests**

In `packages/vault/src/__tests__/vault-token-service.test.ts`:

- update `RecordingTokenCipher.decryptInputs` to store `encryptedToken`.
- update current token fixtures to include `keyId` and `algorithm`.
- assert `readAccessToken()` calls decrypt with the full encrypted token object.
- assert public `VaultTokenMetadata` includes `keyId`, `keyVersion`, and `algorithm`, but not `ciphertext`.

- [ ] **Step 2: Run vault service tests and verify failure**

Run:

```bash
pnpm --filter @pine-connect/vault exec vitest run src/__tests__/vault-token-service.test.ts
```

Expected: fails until service and metadata types are updated.

- [ ] **Step 3: Update `VaultTokenMetadata`**

In `packages/vault/src/vault-token-service.ts`, add:

```ts
readonly keyId: string;
readonly algorithm: string;
```

to `VaultTokenMetadata`.

Update `toVaultTokenMetadata()` to include these fields and still exclude ciphertext.

- [ ] **Step 4: Update decrypt calls**

Change:

```ts
this.cipher.decrypt(record.encryptedToken.ciphertext, context)
```

to:

```ts
this.cipher.decrypt(record.encryptedToken, context)
```

for both access-token and refresh-token reads.

- [ ] **Step 5: Verify vault package tests pass**

Run:

```bash
pnpm --filter @pine-connect/vault test
```

Expected: vault tests pass.

## Task 5: Add Safe Re-Encryption Planning Hook

Security critical: moderate. This is read-only operational planning and must not expose token material.

- [ ] **Step 1: Write failing repository tests**

In `packages/db/src/__tests__/vault-token-repository.test.ts`, add a test that stores two current tokens with different key metadata and calls:

```ts
const plan = await vaultRepository.planTokenReencryption({
  currentKeyId: 'fake-local-key',
  currentKeyVersion: 'fake-v2',
});
```

Expected result:

```ts
expect(plan).toEqual({
  currentKeyId: 'fake-local-key',
  currentKeyVersion: 'fake-v2',
  staleTokenCount: 1,
  staleConnectionIds: [connection.id],
});
expect(JSON.stringify(plan)).not.toMatch(/kms:v1|local:v1|provider-token/u);
```

- [ ] **Step 2: Add repository port method**

In both vault repository port definitions, add:

```ts
planTokenReencryption(input: {
  readonly currentKeyId: string;
  readonly currentKeyVersion: string;
}): Promise<{
  readonly currentKeyId: string;
  readonly currentKeyVersion: string;
  readonly staleTokenCount: number;
  readonly staleConnectionIds: readonly string[];
}>;
```

- [ ] **Step 3: Implement Kysely query**

In `packages/db/src/vault/kysely-vault-token-repository.ts`, select current non-revoked tokens where `key_id` or `key_version` differs from current config. Return distinct `user_connection_id` values only.

- [ ] **Step 4: Verify DB tests pass**

Run:

```bash
pnpm --filter @pine-connect/db build
RUN_DB_TESTS=true pnpm --filter @pine-connect/db exec vitest run src/__tests__/vault-token-repository.test.ts
```

Expected: re-encryption planning tests pass.

## Task 6: Docs, Tracker, And Verification

- [x] **Step 1: Update docs**

Update:

- `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- `docs/product/2026-05-11-pine-connect-phase-3-production-security-compliance.md`
- `.env.example`

Document:

- local mode is lower-environment only.
- fake-KMS is lower-environment only.
- production requires KMS mode with a non-fake provider and key ID.
- key ID, key version, and algorithm are safe operational metadata.
- ciphertext and plaintext token material are never safe for public APIs, admin APIs, logs, alerts, screenshots, or evidence docs.
- Existing `vault.token_stored` audit remains sufficient for Slice 28 because this slice changes encryption metadata and storage, not token mutation semantics.
- Encryption adapter failures and config startup failures must be observable with safe errors and no secrets.

- [ ] **Step 2: Run final verification**

Run at minimum:

```bash
pnpm --filter @pine-connect/config test
pnpm --filter @pine-connect/vault test
pnpm --filter @pine-connect/db build
RUN_DB_TESTS=true pnpm --filter @pine-connect/db exec vitest run src/__tests__/vault-token-repository.test.ts
pnpm test
pnpm typecheck
pnpm lint
git diff --check
```

If DB containers are not running, start the local Docker Compose dependencies before `RUN_DB_TESTS=true` or document the DB-test blocker explicitly.

- [ ] **Step 3: Spec compliance review**

Check every Slice 28 deliverable:

- adapter boundary exists.
- local/dev encryption remains testable.
- production fail-closed validation exists.
- key ID, key version, and algorithm metadata are persisted.
- re-encryption planning hook exists.
- token plaintext and ciphertext are not exposed by public/service metadata results.

- [ ] **Step 4: Audit and observability compliance review**

Confirm whether Slice 28 creates new audit events. If it only changes encryption internals and metadata, document why existing `vault.token_stored` audit remains sufficient. Confirm config/startup failures and encryption adapter errors are observable without exposing secrets.

- [ ] **Step 5: Commit**

Commit with:

```bash
git add .
git commit -m "feat: add kms token encryption foundation"
```

Use a docs-only commit if this plan is created separately from implementation.
