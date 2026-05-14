import type { ProviderDeveloperMembership } from '@pine-connect/auth';
import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineConfig } from '@pine-connect/config';
import type {
  CreateMcpServerSubmissionDraftInput,
  StoredMcpServerSubmission,
  UpdateMcpServerSubmissionDraftInput,
} from '@pine-connect/db';
import {
  authBoundaries,
  authConfigRefSchema,
  endpointAuthTypes,
  endpointEnvironments,
  endpointTransports,
  providerStatuses,
  type JsonObject,
  type JsonValue,
} from '@pine-connect/registry';
import { z } from 'zod';
import type { CurrentUserDetails } from '../auth/current-user.js';
import type { DeveloperMembershipRepository } from './developer-session-service.js';

/**
 * Repository surface required by developer MCP server submission APIs.
 */
export interface DeveloperMcpServerSubmissionRepository {
  /**
   * Creates an MCP server draft owned by a developer's provider membership.
   */
  createDraft(input: CreateMcpServerSubmissionDraftInput): Promise<StoredMcpServerSubmission>;

  /**
   * Lists submissions for providers where the user has active membership.
   */
  listForDeveloper(userId: string): Promise<readonly StoredMcpServerSubmission[]>;

  /**
   * Reads one submission by ID for pre-mutation ownership checks.
   */
  findById(submissionId: string): Promise<StoredMcpServerSubmission | null>;

  /**
   * Updates an editable developer submission if the user owns the provider.
   */
  updateDeveloperDraft(
    submissionId: string,
    userId: string,
    input: UpdateMcpServerSubmissionDraftInput,
  ): Promise<StoredMcpServerSubmission | null>;

  /**
   * Submits an editable developer submission if the user owns the provider.
   */
  submitDeveloperDraft(
    submissionId: string,
    userId: string,
    submittedByUserId: string,
  ): Promise<StoredMcpServerSubmission | null>;
}

const nullableTextSchema = z
  .string()
  .trim()
  .max(2000)
  .transform((value) => (value.length === 0 ? null : value))
  .nullable()
  .optional()
  .default(null);
const nullableSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u)
  .nullable()
  .optional()
  .default(null);
const jsonObjectSchema = z
  .record(z.unknown())
  .refine(isJsonObject, { message: 'Auth metadata must be JSON-compatible.' });
const httpEndpointUrlSchema = z
  .string()
  .trim()
  .url()
  .max(2048)
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return (
          (url.protocol === 'http:' || url.protocol === 'https:') &&
          url.username.length === 0 &&
          url.password.length === 0
        );
      } catch {
        return false;
      }
    },
    { message: 'Endpoint URL must use http or https and must not include credentials.' },
  );
const authSecretSchema = z
  .string()
  .trim()
  .min(1)
  .max(4096)
  .nullable()
  .optional()
  .default(null);

const developerMcpEndpointSubmissionSchema = z
  .object({
    environment: z.enum(endpointEnvironments),
    endpointUrl: httpEndpointUrlSchema,
    transport: z.enum(endpointTransports),
    authType: z.enum(endpointAuthTypes),
    authConfigRef: z
      .preprocess(
        (value) => (value === '' || value === null ? null : value),
        authConfigRefSchema.nullable(),
      )
      .optional()
      .default(null),
    authMetadata: jsonObjectSchema.default({}),
    authSecret: authSecretSchema,
    status: z.enum(providerStatuses).default('draft'),
  })
  .strict();

const developerMcpServerSubmissionBaseObjectSchema = z
  .object({
    mcpServerSlug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u),
    mcpServerDisplayName: z.string().trim().min(1).max(240),
    description: nullableTextSchema,
    categorySlug: nullableSlugSchema,
    authBoundary: z.enum(authBoundaries),
    endpoints: z.array(developerMcpEndpointSubmissionSchema).min(1).max(12),
  })
  .strict();

const developerMcpServerSubmissionBaseSchema =
  developerMcpServerSubmissionBaseObjectSchema.superRefine(validateEndpointBoundaryRules);

/**
 * Validates developer MCP server submission draft creation.
 */
export const developerMcpServerSubmissionCreateSchema =
  developerMcpServerSubmissionBaseObjectSchema
    .extend({
      providerId: z.string().uuid(),
    })
    .superRefine(validateEndpointBoundaryRules);

/**
 * Validates developer MCP server submission draft updates.
 */
export const developerMcpServerSubmissionUpdateSchema =
  developerMcpServerSubmissionBaseSchema;

/**
 * Safe MCP server submission DTO returned by developer and admin APIs.
 */
export interface McpServerSubmissionDto {
  readonly id: string;
  readonly providerId: string;
  readonly mcpServerId: string | null;
  readonly createdByUserId: string;
  readonly updatedByUserId: string | null;
  readonly submittedByUserId: string | null;
  readonly reviewedByUserId: string | null;
  readonly status: StoredMcpServerSubmission['status'];
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string | null;
  readonly categorySlug: string | null;
  readonly authBoundary: StoredMcpServerSubmission['authBoundary'];
  readonly reviewComment: string | null;
  readonly endpoints: readonly {
    readonly id: string;
    readonly environment: StoredMcpServerSubmission['endpoints'][number]['environment'];
    readonly endpointHost: string;
    readonly endpointPath: string;
    readonly transport: StoredMcpServerSubmission['endpoints'][number]['transport'];
    readonly authType: StoredMcpServerSubmission['endpoints'][number]['authType'];
    readonly hasAuthConfigRef: boolean;
    readonly hasAuthMetadata: boolean;
    readonly hasAuthSecret: boolean;
    readonly status: StoredMcpServerSubmission['endpoints'][number]['status'];
    readonly createdAt: string;
    readonly updatedAt: string;
  }[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly submittedAt: string | null;
  readonly reviewedAt: string | null;
}

/**
 * Developer MCP server submission service result.
 */
export type DeveloperMcpServerSubmissionResult =
  | { readonly status: 'allowed'; readonly submission: McpServerSubmissionDto }
  | { readonly status: 'listed'; readonly submissions: readonly McpServerSubmissionDto[] }
  | { readonly status: 'denied'; readonly reason: string }
  | { readonly status: 'not_found' }
  | { readonly status: 'unavailable' };

/**
 * Handles developer-owned MCP server and endpoint submission workflows.
 */
export class DeveloperMcpServerSubmissionService {
  constructor(
    private readonly options: {
      readonly config: Pick<PineConfig, 'environment'>;
      readonly membershipRepository: DeveloperMembershipRepository;
      readonly submissionRepository: DeveloperMcpServerSubmissionRepository;
      readonly auditWriter: AuditEventWriter;
    },
  ) {}

  /**
   * Lists MCP server submissions visible to the developer.
   */
  async list(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
  }): Promise<DeveloperMcpServerSubmissionResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    try {
      return {
        status: 'listed',
        submissions: (
          await this.options.submissionRepository.listForDeveloper(input.user.id)
        ).map(toMcpServerSubmissionDto),
      };
    } catch {
      return { status: 'unavailable' };
    }
  }

  /**
   * Creates an owned MCP server submission draft.
   */
  async createDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly body: z.infer<typeof developerMcpServerSubmissionCreateSchema>;
  }): Promise<DeveloperMcpServerSubmissionResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const membership = access.memberships.find(
      (candidate) => candidate.providerId === input.body.providerId,
    );
    if (!membership) {
      await this.writeDeniedAudit(input, 'provider_membership_required', input.body.providerId);
      return { status: 'denied', reason: 'provider_membership_required' };
    }

    await this.options.auditWriter.write({
      eventType: 'developer.mcp_server_submission_created',
      actorUserId: input.user.id,
      targetType: 'mcp_server_submission',
      targetId: null,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'mcp_server_submission_created',
      metadata: {
        decision: 'allow',
        reason: 'mcp_server_submission_created',
        providerId: membership.providerId,
        providerSlug: membership.providerSlug,
        mcpServerSlug: input.body.mcpServerSlug,
        endpointCount: input.body.endpoints.length,
        endpointEnvironments: input.body.endpoints.map((endpoint) => endpoint.environment),
        status: 'draft',
      },
    });

    const submission = await this.options.submissionRepository.createDraft({
      providerId: membership.providerId,
      createdByUserId: input.user.id,
      updatedByUserId: input.user.id,
      providerSlug: membership.providerSlug,
      mcpServerSlug: input.body.mcpServerSlug,
      mcpServerDisplayName: input.body.mcpServerDisplayName,
      description: input.body.description,
      categorySlug: input.body.categorySlug,
      authBoundary: input.body.authBoundary,
      endpoints: input.body.endpoints,
    });

    return { status: 'allowed', submission: toMcpServerSubmissionDto(submission) };
  }

  /**
   * Updates an owned editable MCP server submission draft.
   */
  async updateDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly submissionId: string;
    readonly body: z.infer<typeof developerMcpServerSubmissionUpdateSchema>;
  }): Promise<DeveloperMcpServerSubmissionResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const existing = await this.findOwnedSubmission(input.submissionId, access.memberships);
    if (!existing) {
      return { status: 'not_found' };
    }

    await this.options.auditWriter.write({
      eventType: 'developer.mcp_server_submission_updated',
      actorUserId: input.user.id,
      targetType: 'mcp_server_submission',
      targetId: input.submissionId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'mcp_server_submission_updated',
      metadata: {
        decision: 'allow',
        reason: 'mcp_server_submission_updated',
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        mcpServerSlug: input.body.mcpServerSlug,
        endpointCount: input.body.endpoints.length,
        endpointEnvironments: input.body.endpoints.map((endpoint) => endpoint.environment),
        status: 'draft',
      },
    });

    const submission = await this.options.submissionRepository.updateDeveloperDraft(
      input.submissionId,
      input.user.id,
      {
        updatedByUserId: input.user.id,
        mcpServerSlug: input.body.mcpServerSlug,
        mcpServerDisplayName: input.body.mcpServerDisplayName,
        description: input.body.description,
        categorySlug: input.body.categorySlug,
        authBoundary: input.body.authBoundary,
        endpoints: input.body.endpoints,
      },
    );

    return submission
      ? { status: 'allowed', submission: toMcpServerSubmissionDto(submission) }
      : { status: 'not_found' };
  }

  /**
   * Submits an owned editable MCP server submission for admin review.
   */
  async submitDraft(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
    readonly submissionId: string;
  }): Promise<DeveloperMcpServerSubmissionResult> {
    const access = await this.resolveAccess(input);
    if (access.status !== 'allowed') {
      return access;
    }

    const existing = await this.findOwnedSubmission(input.submissionId, access.memberships);
    if (!existing) {
      return { status: 'not_found' };
    }

    await this.options.auditWriter.write({
      eventType: 'developer.mcp_server_submission_submitted',
      actorUserId: input.user.id,
      targetType: 'mcp_server_submission',
      targetId: input.submissionId,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'allow',
      reason: 'mcp_server_submission_submitted',
      metadata: {
        decision: 'allow',
        reason: 'mcp_server_submission_submitted',
        providerId: existing.providerId,
        providerSlug: existing.providerSlug,
        mcpServerSlug: existing.mcpServerSlug,
        endpointCount: existing.endpoints.length,
        endpointEnvironments: existing.endpoints.map((endpoint) => endpoint.environment),
        status: 'submitted',
      },
    });

    const submission = await this.options.submissionRepository.submitDeveloperDraft(
      input.submissionId,
      input.user.id,
      input.user.id,
    );

    return submission
      ? { status: 'allowed', submission: toMcpServerSubmissionDto(submission) }
      : { status: 'not_found' };
  }

  private async resolveAccess(input: {
    readonly requestId: string;
    readonly user: CurrentUserDetails;
  }): Promise<
    | { readonly status: 'allowed'; readonly memberships: readonly ProviderDeveloperMembership[] }
    | Extract<DeveloperMcpServerSubmissionResult, { readonly status: 'denied' | 'unavailable' }>
  > {
    if (!input.user.roles.includes('provider_developer')) {
      await this.writeDeniedAudit(input, 'provider_developer_role_required', null);
      return { status: 'denied', reason: 'provider_developer_role_required' };
    }

    try {
      const memberships = await this.options.membershipRepository.listActiveMembershipsForUser(
        input.user.id,
      );
      if (memberships.length === 0) {
        await this.writeDeniedAudit(input, 'active_provider_membership_required', null);
        return { status: 'denied', reason: 'active_provider_membership_required' };
      }

      return { status: 'allowed', memberships };
    } catch {
      return { status: 'unavailable' };
    }
  }

  private async findOwnedSubmission(
    submissionId: string,
    memberships: readonly ProviderDeveloperMembership[],
  ): Promise<StoredMcpServerSubmission | null> {
    const existing = await this.options.submissionRepository.findById(submissionId);
    if (!existing) {
      return null;
    }

    return memberships.some((membership) => membership.providerId === existing.providerId)
      ? existing
      : null;
  }

  private writeDeniedAudit(
    input: { readonly requestId: string; readonly user: CurrentUserDetails },
    reason: string,
    providerId: string | null,
  ): Promise<void> {
    return this.options.auditWriter.write({
      eventType: 'developer.mcp_server_submission_access_denied',
      actorUserId: input.user.id,
      targetType: 'mcp_server_submission',
      targetId: null,
      requestId: input.requestId,
      environment: this.options.config.environment,
      decision: 'deny',
      reason,
      metadata: {
        decision: 'deny',
        reason,
        providerId,
      },
    });
  }
}

function validateEndpointBoundaryRules(
  value: z.infer<typeof developerMcpServerSubmissionBaseObjectSchema>,
  context: z.RefinementCtx,
): void {
  const environments = new Set<string>();
  for (const [index, endpoint] of value.endpoints.entries()) {
    if (environments.has(endpoint.environment)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endpoints', index, 'environment'],
        message: 'Duplicate endpoint environment.',
      });
    }
    environments.add(endpoint.environment);

    if (endpoint.environment === 'prod' && endpoint.authType === 'none') {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endpoints', index, 'authType'],
        message: 'No-auth MCP endpoints are not allowed in prod.',
      });
    }

    if (endpoint.authType === 'none' && endpoint.authConfigRef !== null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endpoints', index, 'authConfigRef'],
        message: 'No-auth endpoints cannot have an auth config reference.',
      });
    }

    if (endpoint.authType === 'oauth2') {
      if (endpoint.authConfigRef === null) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endpoints', index, 'authConfigRef'],
          message: 'OAuth endpoints require an auth config reference.',
        });
        continue;
      }

      const expectedPrefix =
        value.authBoundary === 'provider'
          ? 'provider-auth-config:'
          : 'mcp-auth-config:';
      if (!endpoint.authConfigRef.startsWith(expectedPrefix)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endpoints', index, 'authConfigRef'],
          message: 'OAuth endpoint auth config reference must match the selected auth boundary.',
        });
      }
    }
  }
}

export function toMcpServerSubmissionDto(
  submission: StoredMcpServerSubmission,
): McpServerSubmissionDto {
  return {
    id: submission.id,
    providerId: submission.providerId,
    mcpServerId: submission.mcpServerId,
    createdByUserId: submission.createdByUserId,
    updatedByUserId: submission.updatedByUserId,
    submittedByUserId: submission.submittedByUserId,
    reviewedByUserId: submission.reviewedByUserId,
    status: submission.status,
    providerSlug: submission.providerSlug,
    mcpServerSlug: submission.mcpServerSlug,
    mcpServerDisplayName: submission.mcpServerDisplayName,
    description: submission.description,
    categorySlug: submission.categorySlug,
    authBoundary: submission.authBoundary,
    reviewComment: submission.reviewComment,
    endpoints: submission.endpoints.map((endpoint) => ({
      id: endpoint.id,
      environment: endpoint.environment,
      endpointHost: endpoint.endpointHost,
      endpointPath: endpoint.endpointPath,
      transport: endpoint.transport,
      authType: endpoint.authType,
      hasAuthConfigRef: endpoint.hasAuthConfigRef,
      hasAuthMetadata: endpoint.hasAuthMetadata,
      hasAuthSecret: endpoint.hasAuthSecret,
      status: endpoint.status,
      createdAt: endpoint.createdAt.toISOString(),
      updatedAt: endpoint.updatedAt.toISOString(),
    })),
    createdAt: submission.createdAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
    submittedAt: submission.submittedAt?.toISOString() ?? null,
    reviewedAt: submission.reviewedAt?.toISOString() ?? null,
  };
}

function isJsonObject(value: unknown): value is JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  return Object.values(value).every(isJsonValue);
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    value === null
  ) {
    return typeof value !== 'number' || Number.isFinite(value);
  }

  if (Array.isArray(value)) {
    return value.every(isJsonValue);
  }

  return isJsonObject(value);
}
