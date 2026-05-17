import { sql, type Kysely } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KyselyCommercialReadinessRepository } from '../commercial/kysely-commercial-readiness-repository.js';
import { createDatabase, type PineDatabase } from '../database.js';
import { createMigrator } from '../migrator.js';

const runDatabaseTests = process.env.RUN_DB_TESTS === 'true';
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://pine:pinedev@localhost:5432/pine_connect';

describe.skipIf(!runDatabaseTests)('KyselyCommercialReadinessRepository', () => {
  let db: Kysely<PineDatabase>;
  let repository: KyselyCommercialReadinessRepository;

  beforeEach(async () => {
    db = createDatabase(databaseUrl);
    const result = await createMigrator(db).migrateToLatest();
    expect(result.error).toBeUndefined();
    await clearCommercialReadinessTables(db);
    repository = new KyselyCommercialReadinessRepository(db);
  });

  afterEach(async () => {
    await clearCommercialReadinessTables(db);
    await db.destroy();
  });

  it('upserts, reads, and lists provider commercial profiles by scope', async () => {
    const { provider, otherProvider, operator, admin } =
      await seedCommercialReadinessGraph(db);

    const first = await repository.upsertProfile({
      providerId: provider.id,
      environment: 'local',
      planKey: 'pilot',
      commercialStatus: 'evaluation',
      billingAccountRef: 'acct.local.pilot',
      billingContactRef: 'contact.local.ops',
      effectiveFrom: new Date('2026-05-01T00:00:00.000Z'),
      effectiveUntil: null,
      safeNotes: 'Pilot profile for aggregate commercial reporting.',
      actorUserId: operator.id,
    });
    const updated = await repository.upsertProfile({
      providerId: provider.id,
      environment: 'local',
      planKey: 'growth',
      commercialStatus: 'active',
      billingAccountRef: 'acct.local.growth',
      billingContactRef: null,
      effectiveFrom: new Date('2026-05-15T00:00:00.000Z'),
      effectiveUntil: new Date('2026-06-15T00:00:00.000Z'),
      safeNotes: null,
      actorUserId: admin.id,
    });
    await repository.upsertProfile({
      providerId: otherProvider.id,
      environment: 'prod',
      planKey: 'enterprise',
      commercialStatus: 'suspended',
      billingAccountRef: null,
      billingContactRef: null,
      effectiveFrom: new Date('2026-05-01T00:00:00.000Z'),
      effectiveUntil: null,
      safeNotes: 'Separate production profile.',
      actorUserId: operator.id,
    });

    expect(updated.id).toBe(first.id);
    expect(updated).toMatchObject({
      providerId: provider.id,
      environment: 'local',
      planKey: 'growth',
      commercialStatus: 'active',
      billingAccountRef: 'acct.local.growth',
      billingContactRef: null,
      safeNotes: null,
      createdByUserId: operator.id,
      updatedByUserId: admin.id,
    });
    expect(updated.createdAt).toBeInstanceOf(Date);
    expect(updated.updatedAt).toBeInstanceOf(Date);

    await expect(repository.getProfile(provider.id, 'local')).resolves.toMatchObject({
      id: updated.id,
      planKey: 'growth',
      commercialStatus: 'active',
    });
    await expect(repository.getProfile(provider.id, 'prod')).resolves.toBeNull();

    await expect(repository.listProfiles()).rejects.toMatchObject({
      code: 'commercial_readiness_invalid_profile',
    });
    await expect(repository.listProfiles({ environment: 'local' })).resolves.toEqual([
      expect.objectContaining({ id: updated.id, providerId: provider.id }),
    ]);
    await expect(
      repository.listProfiles({ environment: 'prod', commercialStatus: 'suspended' }),
    ).resolves.toEqual([
      expect.objectContaining({ providerId: otherProvider.id, environment: 'prod' }),
    ]);
  });

  it('rejects unsafe billing references before persistence', async () => {
    const { provider, operator } = await seedCommercialReadinessGraph(db);

    await expect(
      repository.upsertProfile({
        providerId: provider.id,
        environment: 'local',
        planKey: 'pilot',
        commercialStatus: 'evaluation',
        billingAccountRef: 'FAKE_STRIPE_TEST_KEY_payment_token_1234567890abcdef',
        billingContactRef: null,
        effectiveFrom: new Date('2026-05-01T00:00:00.000Z'),
        effectiveUntil: null,
        safeNotes: null,
        actorUserId: operator.id,
      }),
    ).rejects.toMatchObject({ code: 'commercial_readiness_invalid_profile' });

    const count = await db
      .selectFrom('provider_commercial_profiles')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(0);
  });

  it('rejects unsafe safe notes and separated card-like references before persistence', async () => {
    const { provider, operator } = await seedCommercialReadinessGraph(db);

    await expect(
      repository.upsertProfile({
        providerId: provider.id,
        environment: 'local',
        planKey: 'pilot',
        commercialStatus: 'evaluation',
        billingAccountRef: 'acct.local.pilot',
        billingContactRef: null,
        effectiveFrom: new Date('2026-05-01T00:00:00.000Z'),
        effectiveUntil: null,
        safeNotes: `Requested by userId=${operator.id}`,
        actorUserId: operator.id,
      }),
    ).rejects.toMatchObject({ code: 'commercial_readiness_invalid_profile' });

    await expect(
      repository.upsertProfile({
        providerId: provider.id,
        environment: 'local',
        planKey: 'pilot',
        commercialStatus: 'evaluation',
        billingAccountRef: 'acct.4242-4242-4242-4242.2026',
        billingContactRef: null,
        effectiveFrom: new Date('2026-05-01T00:00:00.000Z'),
        effectiveUntil: null,
        safeNotes: null,
        actorUserId: operator.id,
      }),
    ).rejects.toMatchObject({ code: 'commercial_readiness_invalid_profile' });

    await expect(
      db
        .insertInto('provider_commercial_profiles')
        .values({
          provider_id: provider.id,
          environment: 'local',
          plan_key: 'pilot',
          commercial_status: 'evaluation',
          billing_account_ref: 'acct.4242-4242-4242-4242.2026',
          billing_contact_ref: null,
          effective_from: new Date('2026-05-01T00:00:00.000Z'),
          effective_until: null,
          safe_notes: null,
          created_by_user_id: operator.id,
        })
        .execute(),
    ).rejects.toThrow();

    await expect(
      db
        .insertInto('provider_commercial_profiles')
        .values({
          provider_id: provider.id,
          environment: 'local',
          plan_key: 'pilot',
          commercial_status: 'evaluation',
          billing_account_ref: 'acct.local.pilot',
          billing_contact_ref: null,
          effective_from: new Date('2026-05-01T00:00:00.000Z'),
          effective_until: null,
          safe_notes: `Requested by userId=${operator.id}`,
          created_by_user_id: operator.id,
        })
        .execute(),
    ).rejects.toThrow();

    const count = await db
      .selectFrom('provider_commercial_profiles')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(0);
  });

  it('creates, reads, and lists safe usage report artifacts', async () => {
    const { provider, otherProvider, operator } = await seedCommercialReadinessGraph(db);
    const artifact = {
      containsUserLevelData: false,
      containsRawPayloads: false,
      containsSecrets: false,
      containsPaymentCredentials: false,
      totals: {
        toolCallCount: 12,
        allowedCount: 10,
        deniedCount: 1,
        errorCount: 1,
      },
      buckets: [
        {
          start: '2026-05-01T00:00:00.000Z',
          end: '2026-05-02T00:00:00.000Z',
          toolCallCount: 12,
        },
      ],
    };

    const report = await repository.createUsageReport({
      providerId: provider.id,
      environment: 'local',
      periodStart: new Date('2026-05-01T00:00:00.000Z'),
      periodEnd: new Date('2026-05-02T00:00:00.000Z'),
      reportKind: 'provider_usage_summary',
      format: 'json',
      artifact,
      generatedByUserId: operator.id,
    });
    await repository.createUsageReport({
      providerId: otherProvider.id,
      environment: 'prod',
      periodStart: new Date('2026-05-01T00:00:00.000Z'),
      periodEnd: new Date('2026-05-02T00:00:00.000Z'),
      reportKind: 'provider_usage_summary',
      format: 'json',
      artifact,
      generatedByUserId: operator.id,
    });

    expect(report).toMatchObject({
      providerId: provider.id,
      environment: 'local',
      reportKind: 'provider_usage_summary',
      format: 'json',
      artifact,
      generatedByUserId: operator.id,
    });
    expect(report.generatedAt).toBeInstanceOf(Date);
    await expect(repository.getUsageReport(report.id)).resolves.toMatchObject({
      id: report.id,
      artifact,
    });
    await expect(
      repository.listUsageReports({
        providerId: provider.id,
        environment: 'local',
        periodStart: new Date('2026-05-01T00:00:00.000Z'),
        periodEnd: new Date('2026-05-03T00:00:00.000Z'),
      }),
    ).resolves.toEqual([expect.objectContaining({ id: report.id })]);
    await expect(repository.listUsageReports()).rejects.toMatchObject({
      code: 'commercial_readiness_invalid_report',
    });
  });

  it('regenerates an existing usage report window by replacing the safe artifact', async () => {
    const { provider, operator } = await seedCommercialReadinessGraph(db);
    const baseReportInput = {
      providerId: provider.id,
      environment: 'local' as const,
      periodStart: new Date('2026-05-01T00:00:00.000Z'),
      periodEnd: new Date('2026-05-02T00:00:00.000Z'),
      reportKind: 'provider_usage_summary' as const,
      format: 'json' as const,
      generatedByUserId: operator.id,
    };
    const first = await repository.createUsageReport({
      ...baseReportInput,
      artifact: {
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
        containsPaymentCredentials: false,
        totals: {
          toolCallCount: 12,
        },
      },
    });
    const replacement = await repository.createUsageReport({
      ...baseReportInput,
      artifact: {
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
        containsPaymentCredentials: false,
        totals: {
          toolCallCount: 99,
        },
      },
    });

    expect(replacement.id).not.toBe(first.id);
    expect(replacement.artifact).toMatchObject({ totals: { toolCallCount: 99 } });

    const rows = await repository.listUsageReports({
      providerId: provider.id,
      environment: 'local',
      periodStart: new Date('2026-05-01T00:00:00.000Z'),
      periodEnd: new Date('2026-05-02T00:00:00.000Z'),
    });
    expect(rows).toEqual([expect.objectContaining({ id: replacement.id })]);
  });

  it('requires allowlisted safe usage report artifacts before persistence', async () => {
    const { provider, operator } = await seedCommercialReadinessGraph(db);

    for (const artifact of [
      {
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
        containsPaymentCredentials: true,
        totals: { toolCallCount: 12 },
      },
      {
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
        containsPaymentCredentials: false,
        totals: { toolCallCount: 12 },
        actor_user_id: '11111111-1111-4111-8111-111111111111',
      },
      {
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
        containsPaymentCredentials: false,
        totals: { toolCallCount: 12 },
        endpoint_url: 'https://internal.example/mcp',
      },
      {
        containsUserLevelData: false,
        containsRawPayloads: false,
        containsSecrets: false,
        containsPaymentCredentials: false,
        totals: { toolCallCount: 12 },
        billing: { reference: '4242424242424242' },
      },
    ]) {
      await expect(
        repository.createUsageReport({
          providerId: provider.id,
          environment: 'local',
          periodStart: new Date('2026-05-01T00:00:00.000Z'),
          periodEnd: new Date('2026-05-02T00:00:00.000Z'),
          reportKind: 'provider_usage_summary',
          format: 'json',
          artifact,
          generatedByUserId: operator.id,
        }),
      ).rejects.toMatchObject({ code: 'commercial_readiness_invalid_report' });
    }

    const count = await db
      .selectFrom('commercial_usage_reports')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(0);
  });
});

async function clearCommercialReadinessTables(db: Kysely<PineDatabase>): Promise<void> {
  await sql`
    truncate table
      commercial_usage_reports,
      provider_commercial_profiles,
      pine_users,
      providers
    restart identity cascade
  `.execute(db);
}

async function seedCommercialReadinessGraph(db: Kysely<PineDatabase>): Promise<{
  provider: { id: string };
  otherProvider: { id: string };
  operator: { id: string };
  admin: { id: string };
}> {
  const [provider, otherProvider] = await db
    .insertInto('providers')
    .values([
      {
        slug: 'pinecommerce',
        display_name: 'Pinecommerce',
        description: null,
        status: 'active',
      },
      {
        slug: 'quickshop',
        display_name: 'Quick Shop',
        description: null,
        status: 'active',
      },
    ])
    .returning(['id'])
    .execute();

  const [operator, admin] = await db
    .insertInto('pine_users')
    .values([
      {
        auth_provider: 'dev',
        auth_subject: 'commercial-operator',
        email: 'operator@example.test',
        display_name: 'Commercial Operator',
        roles: sql`'["pine_commercial_operator"]'::jsonb`,
        status: 'active',
      },
      {
        auth_provider: 'dev',
        auth_subject: 'commercial-admin',
        email: 'admin@example.test',
        display_name: 'Commercial Admin',
        roles: sql`'["pine_admin"]'::jsonb`,
        status: 'active',
      },
    ])
    .returning(['id'])
    .execute();

  return {
    provider: provider ?? failSeed('provider'),
    otherProvider: otherProvider ?? failSeed('otherProvider'),
    operator: operator ?? failSeed('operator'),
    admin: admin ?? failSeed('admin'),
  };
}

function failSeed(label: string): never {
  throw new Error(`Failed to seed ${label}.`);
}
