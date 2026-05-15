import type { JsonObject } from '@pine-connect/registry';
import { sql, type Kysely, type Selectable } from 'kysely';
import type {
  PineDatabase,
  ProviderSubmissionTable,
  McpServerSubmissionTable,
  SubmissionReviewChecklistTable,
  SubmissionReviewDecision,
  SubmissionReviewEventTable,
  SubmissionReviewResourceType,
  SubmissionReviewStandardChecklistStatus,
  SubmissionReviewValidationChecklistStatus,
  SubmissionReviewVisibility,
} from '../database.js';

/**
 * Input accepted for append-only submission review events.
 */
export interface CreateSubmissionReviewEventInput {
  readonly resourceType: SubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly actorUserId: string | null;
  readonly eventType: string;
  readonly decision: SubmissionReviewDecision;
  readonly visibility: SubmissionReviewVisibility;
  readonly safeMessage: string | null;
  readonly safeReasonCode: string | null;
  readonly metadata: JsonObject;
  readonly requestId: string;
}

/**
 * Input accepted when updating current checklist status.
 */
export interface UpsertSubmissionReviewChecklistInput {
  readonly resourceType: SubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly securityReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly validationReviewStatus: SubmissionReviewValidationChecklistStatus;
  readonly toolPreviewReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly riskReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly productionGateStatus: SubmissionReviewStandardChecklistStatus;
  readonly safeSummary: string | null;
  readonly updatedByUserId: string | null;
}

/**
 * Safe persisted review event.
 */
export interface StoredSubmissionReviewEvent {
  readonly id: string;
  readonly resourceType: SubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly actorUserId: string | null;
  readonly eventType: string;
  readonly decision: SubmissionReviewDecision;
  readonly visibility: SubmissionReviewVisibility;
  readonly safeMessage: string | null;
  readonly safeReasonCode: string | null;
  readonly metadata: JsonObject;
  readonly requestId: string;
  readonly createdAt: Date;
}

/**
 * Safe current checklist state.
 */
export interface StoredSubmissionReviewChecklist {
  readonly id: string;
  readonly resourceType: SubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly securityReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly validationReviewStatus: SubmissionReviewValidationChecklistStatus;
  readonly toolPreviewReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly riskReviewStatus: SubmissionReviewStandardChecklistStatus;
  readonly productionGateStatus: SubmissionReviewStandardChecklistStatus;
  readonly safeSummary: string | null;
  readonly updatedByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Safe reviewable submission summary used by unified queues.
 */
export interface StoredSubmissionReviewQueueItem {
  readonly resourceType: SubmissionReviewResourceType;
  readonly resourceId: string;
  readonly providerId: string;
  readonly providerSlug: string;
  readonly title: string;
  readonly status: string;
  readonly riskSummary: string;
  readonly validationStatus: string;
  readonly toolPreviewStatus: string;
  readonly securityReviewStatus: string;
  readonly lastActivityAt: Date;
}

/**
 * Safe review detail for admin and developer-visible review feedback.
 */
export interface StoredSubmissionReviewDetail {
  readonly item: StoredSubmissionReviewQueueItem;
  readonly checklist: StoredSubmissionReviewChecklist | null;
  readonly events: readonly StoredSubmissionReviewEvent[];
}

type ReviewEventRow = Selectable<SubmissionReviewEventTable>;
type ReviewChecklistRow = Selectable<SubmissionReviewChecklistTable>;
type ProviderSubmissionRow = Selectable<ProviderSubmissionTable>;
type McpServerSubmissionRow = Selectable<McpServerSubmissionTable>;

/**
 * Kysely-backed repository for unified submission review activity.
 *
 * Read methods intentionally expose safe submission identifiers, lifecycle
 * statuses, checklist statuses, and sanitized review event fields only. They do
 * not join endpoint submission rows, auth refs, auth metadata, or provider
 * validation bodies into review DTOs.
 */
export class KyselySubmissionReviewRepository {
  constructor(private readonly db: Kysely<PineDatabase>) {}

  /**
   * Creates one append-only safe review activity event.
   */
  async createEvent(
    input: CreateSubmissionReviewEventInput,
  ): Promise<StoredSubmissionReviewEvent> {
    const row = await this.db
      .insertInto('submission_review_events')
      .values({
        resource_type: input.resourceType,
        resource_id: input.resourceId,
        provider_id: input.providerId,
        actor_user_id: input.actorUserId,
        event_type: input.eventType,
        decision: input.decision,
        visibility: input.visibility,
        safe_message: input.safeMessage,
        safe_reason_code: input.safeReasonCode,
        metadata: input.metadata,
        request_id: input.requestId,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapEvent(row);
  }

  /**
   * Inserts or updates current checklist state for one reviewable resource.
   */
  async upsertChecklist(
    input: UpsertSubmissionReviewChecklistInput,
  ): Promise<StoredSubmissionReviewChecklist> {
    const row = await this.db
      .insertInto('submission_review_checklists')
      .values({
        resource_type: input.resourceType,
        resource_id: input.resourceId,
        provider_id: input.providerId,
        security_review_status: input.securityReviewStatus,
        validation_review_status: input.validationReviewStatus,
        tool_preview_review_status: input.toolPreviewReviewStatus,
        risk_review_status: input.riskReviewStatus,
        production_gate_status: input.productionGateStatus,
        safe_summary: input.safeSummary,
        updated_by_user_id: input.updatedByUserId,
      })
      .onConflict((oc) =>
        oc.columns(['resource_type', 'resource_id']).doUpdateSet({
          provider_id: input.providerId,
          security_review_status: input.securityReviewStatus,
          validation_review_status: input.validationReviewStatus,
          tool_preview_review_status: input.toolPreviewReviewStatus,
          risk_review_status: input.riskReviewStatus,
          production_gate_status: input.productionGateStatus,
          safe_summary: input.safeSummary,
          updated_by_user_id: input.updatedByUserId,
          updated_at: sql<Date>`now()`,
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapChecklist(row);
  }

  /**
   * Lists provider and MCP server submission review summaries.
   */
  async listQueueSummaries(): Promise<readonly StoredSubmissionReviewQueueItem[]> {
    const [providerRows, mcpRows, checklists, latestEvents] = await Promise.all([
      this.db.selectFrom('provider_submissions').selectAll().execute(),
      this.db.selectFrom('mcp_server_submissions').selectAll().execute(),
      this.listAllChecklists(),
      this.listLatestEvents(),
    ]);

    const checklistMap = mapByResource(checklists);
    const eventMap = mapByResource(latestEvents);
    const items = [
      ...providerRows.map((row) =>
        toQueueItem({
          resourceType: 'provider_submission',
          row,
          checklist: checklistMap.get(resourceKey('provider_submission', row.id)) ?? null,
          latestEvent: eventMap.get(resourceKey('provider_submission', row.id)) ?? null,
        }),
      ),
      ...mcpRows.map((row) =>
        toQueueItem({
          resourceType: 'mcp_server_submission',
          row,
          checklist: checklistMap.get(resourceKey('mcp_server_submission', row.id)) ?? null,
          latestEvent: eventMap.get(resourceKey('mcp_server_submission', row.id)) ?? null,
        }),
      ),
    ];

    return items.sort((left, right) => right.lastActivityAt.getTime() - left.lastActivityAt.getTime());
  }

  /**
   * Reads one admin review detail including internal and developer-visible events.
   */
  async getAdminDetail(input: {
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }): Promise<StoredSubmissionReviewDetail | null> {
    const item = await this.findQueueItem(input);
    if (!item) {
      return null;
    }

    const [checklist, events] = await Promise.all([
      this.findChecklist(input),
      this.listEvents(input),
    ]);

    return { item, checklist, events };
  }

  /**
   * Lists developer-visible review feedback for provider-owned resources.
   */
  async listDeveloperFeedbackForUser(
    userId: string,
  ): Promise<readonly StoredSubmissionReviewDetail[]> {
    const queue = await this.listQueueSummaries();
    const details = await Promise.all(
      queue.map((item) =>
        this.getDeveloperDetail({
          userId,
          resourceType: item.resourceType,
          resourceId: item.resourceId,
        }),
      ),
    );

    return details.filter((detail): detail is StoredSubmissionReviewDetail => detail !== null);
  }

  /**
   * Reads developer-visible review feedback for one owned resource.
   */
  async getDeveloperDetail(input: {
    readonly userId: string;
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }): Promise<StoredSubmissionReviewDetail | null> {
    const item = await this.findQueueItem(input);
    if (!item) {
      return null;
    }

    const ownsProvider = await this.userOwnsProvider(input.userId, item.providerId);
    if (!ownsProvider) {
      return null;
    }

    const [checklist, events] = await Promise.all([
      this.findChecklist(input),
      this.listEvents(input, 'developer_visible'),
    ]);

    return { item, checklist, events };
  }

  private async findQueueItem(input: {
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }): Promise<StoredSubmissionReviewQueueItem | null> {
    const [checklist, latestEvent] = await Promise.all([
      this.findChecklist(input),
      this.findLatestEvent(input),
    ]);

    if (input.resourceType === 'provider_submission') {
      const row = await this.db
        .selectFrom('provider_submissions')
        .selectAll()
        .where('id', '=', input.resourceId)
        .executeTakeFirst();

      return row
        ? toQueueItem({
            resourceType: 'provider_submission',
            row,
            checklist,
            latestEvent,
          })
        : null;
    }

    const row = await this.db
      .selectFrom('mcp_server_submissions')
      .selectAll()
      .where('id', '=', input.resourceId)
      .executeTakeFirst();

    return row
      ? toQueueItem({
          resourceType: 'mcp_server_submission',
          row,
          checklist,
          latestEvent,
        })
      : null;
  }

  private async listEvents(
    input: {
      readonly resourceType: SubmissionReviewResourceType;
      readonly resourceId: string;
    },
    visibility?: SubmissionReviewVisibility,
  ): Promise<readonly StoredSubmissionReviewEvent[]> {
    let query = this.db
      .selectFrom('submission_review_events')
      .selectAll()
      .where('resource_type', '=', input.resourceType)
      .where('resource_id', '=', input.resourceId)
      .orderBy('created_at', 'asc');

    if (visibility) {
      query = query.where('visibility', '=', visibility);
    }

    return (await query.execute()).map(mapEvent);
  }

  private async findChecklist(input: {
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }): Promise<StoredSubmissionReviewChecklist | null> {
    const row = await this.db
      .selectFrom('submission_review_checklists')
      .selectAll()
      .where('resource_type', '=', input.resourceType)
      .where('resource_id', '=', input.resourceId)
      .executeTakeFirst();

    return row ? mapChecklist(row) : null;
  }

  private async findLatestEvent(input: {
    readonly resourceType: SubmissionReviewResourceType;
    readonly resourceId: string;
  }): Promise<StoredSubmissionReviewEvent | null> {
    const row = await this.db
      .selectFrom('submission_review_events')
      .selectAll()
      .where('resource_type', '=', input.resourceType)
      .where('resource_id', '=', input.resourceId)
      .orderBy('created_at', 'desc')
      .executeTakeFirst();

    return row ? mapEvent(row) : null;
  }

  private async listAllChecklists(): Promise<readonly StoredSubmissionReviewChecklist[]> {
    return (await this.db.selectFrom('submission_review_checklists').selectAll().execute()).map(
      mapChecklist,
    );
  }

  private async listLatestEvents(): Promise<readonly StoredSubmissionReviewEvent[]> {
    const rows = await this.db
      .selectFrom('submission_review_events')
      .selectAll()
      .orderBy('created_at', 'asc')
      .execute();
    const latest = new Map<string, StoredSubmissionReviewEvent>();

    for (const row of rows.map(mapEvent)) {
      latest.set(resourceKey(row.resourceType, row.resourceId), row);
    }

    return [...latest.values()];
  }

  private async userOwnsProvider(userId: string, providerId: string): Promise<boolean> {
    const row = await this.db
      .selectFrom('provider_developer_memberships')
      .select('id')
      .where('user_id', '=', userId)
      .where('provider_id', '=', providerId)
      .where('status', '=', 'active')
      .executeTakeFirst();

    return row !== undefined;
  }
}

function mapEvent(row: ReviewEventRow): StoredSubmissionReviewEvent {
  return {
    id: row.id,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    providerId: row.provider_id,
    actorUserId: row.actor_user_id,
    eventType: row.event_type,
    decision: row.decision,
    visibility: row.visibility,
    safeMessage: row.safe_message,
    safeReasonCode: row.safe_reason_code,
    metadata: row.metadata,
    requestId: row.request_id,
    createdAt: row.created_at,
  };
}

function mapChecklist(row: ReviewChecklistRow): StoredSubmissionReviewChecklist {
  return {
    id: row.id,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    providerId: row.provider_id,
    securityReviewStatus: row.security_review_status,
    validationReviewStatus: row.validation_review_status,
    toolPreviewReviewStatus: row.tool_preview_review_status,
    riskReviewStatus: row.risk_review_status,
    productionGateStatus: row.production_gate_status,
    safeSummary: row.safe_summary,
    updatedByUserId: row.updated_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toQueueItem(input: {
  readonly resourceType: 'provider_submission';
  readonly row: ProviderSubmissionRow;
  readonly checklist: StoredSubmissionReviewChecklist | null;
  readonly latestEvent: StoredSubmissionReviewEvent | null;
}): StoredSubmissionReviewQueueItem;
function toQueueItem(input: {
  readonly resourceType: 'mcp_server_submission';
  readonly row: McpServerSubmissionRow;
  readonly checklist: StoredSubmissionReviewChecklist | null;
  readonly latestEvent: StoredSubmissionReviewEvent | null;
}): StoredSubmissionReviewQueueItem;
function toQueueItem(input:
  | {
      readonly resourceType: 'provider_submission';
      readonly row: ProviderSubmissionRow;
      readonly checklist: StoredSubmissionReviewChecklist | null;
      readonly latestEvent: StoredSubmissionReviewEvent | null;
    }
  | {
      readonly resourceType: 'mcp_server_submission';
      readonly row: McpServerSubmissionRow;
      readonly checklist: StoredSubmissionReviewChecklist | null;
      readonly latestEvent: StoredSubmissionReviewEvent | null;
    }): StoredSubmissionReviewQueueItem {
  if (input.resourceType === 'provider_submission') {
    return {
      resourceType: input.resourceType,
      resourceId: input.row.id,
      providerId: input.row.provider_id,
      providerSlug: input.row.provider_slug,
      title: input.row.provider_display_name,
      status: input.row.status,
      riskSummary: summarizeRisk(input.checklist),
      validationStatus: input.checklist?.validationReviewStatus ?? 'not_required',
      toolPreviewStatus: input.checklist?.toolPreviewReviewStatus ?? 'not_required',
      securityReviewStatus: input.checklist?.securityReviewStatus ?? 'not_required',
      lastActivityAt: maxDate([
        input.row.updated_at,
        input.checklist?.updatedAt ?? null,
        input.latestEvent?.createdAt ?? null,
      ]),
    };
  }

  return {
    resourceType: input.resourceType,
    resourceId: input.row.id,
    providerId: input.row.provider_id,
    providerSlug: input.row.provider_slug,
    title: input.row.mcp_server_display_name,
    status: input.row.status,
    riskSummary: summarizeRisk(input.checklist),
    validationStatus: input.checklist?.validationReviewStatus ?? 'not_required',
    toolPreviewStatus: input.checklist?.toolPreviewReviewStatus ?? 'not_required',
    securityReviewStatus: input.checklist?.securityReviewStatus ?? 'not_required',
    lastActivityAt: maxDate([
      input.row.updated_at,
      input.checklist?.updatedAt ?? null,
      input.latestEvent?.createdAt ?? null,
    ]),
  };
}

function summarizeRisk(checklist: StoredSubmissionReviewChecklist | null): string {
  if (!checklist) {
    return 'not_required';
  }
  if (checklist.productionGateStatus === 'required') {
    return 'production_gate_required';
  }
  if (
    checklist.securityReviewStatus === 'blocked' ||
    checklist.riskReviewStatus === 'blocked'
  ) {
    return 'security_review_blocked';
  }
  if (
    checklist.securityReviewStatus === 'passed' ||
    checklist.riskReviewStatus === 'passed'
  ) {
    return 'security_review_passed';
  }

  return checklist.riskReviewStatus;
}

function mapByResource<T extends { resourceType: SubmissionReviewResourceType; resourceId: string }>(
  entries: readonly T[],
): Map<string, T> {
  return new Map(entries.map((entry) => [resourceKey(entry.resourceType, entry.resourceId), entry]));
}

function resourceKey(resourceType: SubmissionReviewResourceType, resourceId: string): string {
  return `${resourceType}:${resourceId}`;
}

function maxDate(values: readonly (Date | null)[]): Date {
  return new Date(
    Math.max(
      ...values
        .filter((value): value is Date => value !== null)
        .map((value) => value.getTime()),
    ),
  );
}
