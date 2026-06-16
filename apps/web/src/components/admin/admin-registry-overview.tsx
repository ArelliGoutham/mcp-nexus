'use client';

import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  addAdminSubmissionReviewComment,
  AdminApiError,
  applyOrganizationMarketplacePolicyTemplate,
  applyAdminSubmissionReviewDecision,
  createAdminMcpEndpoint,
  createAdminMcpServer,
  createAdminProvider,
  discoverAdminMcpTools,
  generateAdminCommercialUsageReport,
  getOrganizationMarketplacePolicy,
  getAdminSubmissionReview,
  getAdminApiErrorMessage,
  getAdminMarketplaceListingDetail,
  getAdminOperationsSummary,
  getAdminRegistrySummary,
  getAdminSession,
  grantAdminMarketplaceListingBadge,
  importAdminMcpToolPreviewRun,
  listOrganizationMarketplacePolicyTemplates,
  listAdminMarketplaceListingBadges,
  listAdminAuditEvents,
  listAdminCommercialProfiles,
  listAdminMarketplaceListings,
  listAdminMcpEndpointValidationRuns,
  listAdminMcpEndpoints,
  listAdminMcpServers,
  listAdminMcpServerSubmissions,
  listAdminMcpToolPreviewRuns,
  listAdminMcpTools,
  listAdminProviderSubmissions,
  listAdminProviders,
  listAdminSubmissionReviews,
  publishAdminMarketplaceListing,
  revokeAdminMarketplaceListingBadge,
  reviewAdminMarketplaceListing,
  reviewAdminMcpServerSubmission,
  reviewAdminProviderSubmission,
  unpublishAdminMarketplaceListing,
  upsertAdminCommercialProfile,
  updateOrganizationMarketplacePolicy,
  updateAdminSubmissionReviewChecklist,
  updateAdminMcpEndpoint,
  updateAdminMcpEndpointStatus,
  updateAdminMcpServer,
  updateAdminMcpServerStatus,
  updateAdminMcpTool,
  updateAdminMcpToolStatus,
  updateAdminProvider,
  updateAdminProviderStatus,
  type AdminMaskedAuditEvent,
  type AdminCommercialProfile,
  type AdminCommercialProfileUpsertInput,
  type AdminCommercialUsageReport,
  type AdminMarketplaceListing,
  type AdminMarketplaceListingDetailResponse,
  type AdminMarketplaceVerificationBadge,
  type AdminMarketplaceVerificationBadgeCatalogEntry,
  type AdminMcpEndpointSummary,
  type AdminMcpEndpointValidationRun,
  type AdminMcpServerSummary,
  type AdminMcpServerSubmission,
  type AdminMcpToolSummary,
  type AdminMcpToolPreviewRun,
  type AdminOperationsSummary,
  type AdminOrganizationMarketplacePolicy,
  type AdminOrganizationMarketplacePolicyResponse,
  type AdminOrganizationMarketplacePolicyTemplate,
  type AdminOrganizationMarketplacePolicyUpdateInput,
  type AdminProviderSubmission,
  type AdminProviderSummary,
  type AdminRegistrySummary,
  type AdminSessionResponse,
  type AdminSubmissionReviewDetail,
  type AdminSubmissionReviewQueueItem,
  type AdminSubmissionReviewResourceType,
} from '../../lib/admin-api-client.js';
import { McpNexusAccessStateCard } from '../mcp-nexus/access-state-card.js';
import { AdminAccessState } from './admin-access-state.js';
import { AdminShell, type AdminSection } from './admin-shell.js';
import { buildAdminGovernanceSummary } from './admin-view-model.js';

interface AdminRegistryOverviewProps {
  readonly activeSection?: AdminSection;
}

interface LoadedAdminRegistry {
  readonly session: AdminSessionResponse;
  readonly summary: AdminRegistrySummary;
  readonly providers: readonly AdminProviderSummary[];
  readonly mcpServersByProvider: ReadonlyMap<string, readonly AdminMcpServerSummary[]>;
  readonly endpointsByServer: ReadonlyMap<string, readonly AdminMcpEndpointSummary[]>;
  readonly toolsByServer: ReadonlyMap<string, readonly AdminMcpToolSummary[]>;
  readonly loadErrorsByServer: ReadonlyMap<string, ServerLoadErrors>;
  readonly operationsSummary: AdminOperationsSummary | null;
  readonly operationsError: string | null;
  readonly auditEvents: readonly AdminMaskedAuditEvent[] | null;
  readonly auditError: string | null;
  readonly providerSubmissions: readonly AdminProviderSubmission[];
  readonly providerSubmissionError: string | null;
  readonly mcpServerSubmissions: readonly AdminMcpServerSubmission[];
  readonly mcpServerSubmissionError: string | null;
  readonly validationRunsByMcpSubmissionId: ReadonlyMap<
    string,
    readonly AdminMcpEndpointValidationRun[]
  >;
  readonly validationEvidenceError: string | null;
  readonly toolPreviewRunsByMcpSubmissionId: ReadonlyMap<string, readonly AdminMcpToolPreviewRun[]>;
  readonly toolPreviewEvidenceError: string | null;
  readonly submissionReviews: readonly AdminSubmissionReviewQueueItem[];
  readonly submissionReviewError: string | null;
  readonly submissionReviewDetailsByResource: ReadonlyMap<string, AdminSubmissionReviewDetail>;
  readonly submissionReviewDetailError: string | null;
  readonly marketplaceListings: readonly AdminMarketplaceListing[];
  readonly marketplaceListingError: string | null;
  readonly marketplaceListingDetailsById: ReadonlyMap<
    string,
    AdminMarketplaceListingDetailResponse
  >;
  readonly marketplaceBadgesByListingId: ReadonlyMap<string, AdminMarketplaceVerificationBadgeList>;
  readonly marketplaceListingDetailError: string | null;
  readonly organizationPolicyTemplates: readonly AdminOrganizationMarketplacePolicyTemplate[];
  readonly organizationPolicyTemplateError: string | null;
  readonly commercialProfiles: readonly AdminCommercialProfile[];
  readonly commercialProfileError: string | null;
}

interface AdminMarketplaceVerificationBadgeList {
  readonly badges: readonly AdminMarketplaceVerificationBadge[];
  readonly catalog: readonly AdminMarketplaceVerificationBadgeCatalogEntry[];
}

type AdminMarketplaceBadgeEnvironment = AdminMarketplaceVerificationBadge['environment'];

interface ServerLoadErrors {
  readonly endpoints?: string;
  readonly tools?: string;
}

interface ProviderFormState {
  readonly mode: 'create' | 'edit';
  readonly originalSlug: string | null;
  readonly slug: string;
  readonly displayName: string;
  readonly description: string;
  readonly status: string;
}

interface McpServerFormState {
  readonly mode: 'create' | 'edit';
  readonly providerSlug: string;
  readonly originalSlug: string | null;
  readonly slug: string;
  readonly displayName: string;
  readonly description: string;
  readonly categorySlug: string;
  readonly authBoundary: string;
  readonly status: string;
}

interface McpEndpointFormState {
  readonly mode: 'create' | 'edit';
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly originalEnvironment: string | null;
  readonly environment: string;
  readonly endpointUrl: string;
  readonly transport: string;
  readonly authType: string;
  readonly authConfigRef: string;
  readonly status: string;
}

interface McpToolFormState {
  readonly toolId: string;
  readonly displayName: string;
  readonly description: string;
  readonly riskLevel: string;
  readonly defaultPermission: string;
  readonly defaultVisibility: string;
  readonly status: string;
}

interface CommercialProfileFormState {
  readonly providerId: string;
  readonly environment: string;
  readonly planKey: AdminCommercialProfileUpsertInput['planKey'];
  readonly commercialStatus: AdminCommercialProfileUpsertInput['commercialStatus'];
  readonly billingAccountRef: string;
  readonly billingContactRef: string;
  readonly effectiveFrom: string;
  readonly effectiveUntil: string;
  readonly safeNotes: string;
}

interface CommercialReportFormState {
  readonly providerId: string;
  readonly environment: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly bucket: 'hour' | 'day';
}

/** Loads and renders the admin registry management workspace from live admin APIs. */
export function AdminRegistryOverview({ activeSection = 'registry' }: AdminRegistryOverviewProps) {
  const [registry, setRegistry] = useState<LoadedAdminRegistry | null>(null);
  const [accessState, setAccessState] = useState<{
    readonly kind: 'loading' | 'sign-in' | 'denied' | 'error';
    readonly message?: string;
  }>({ kind: 'loading' });
  const [providerForm, setProviderForm] = useState<ProviderFormState | null>(null);
  const [mcpServerForm, setMcpServerForm] = useState<McpServerFormState | null>(null);
  const [mcpEndpointForm, setMcpEndpointForm] = useState<McpEndpointFormState | null>(null);
  const [mcpToolForm, setMcpToolForm] = useState<McpToolFormState | null>(null);
  const [mutationMessage, setMutationMessage] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [submittingMutation, setSubmittingMutation] = useState(false);
  const [statusMutationKey, setStatusMutationKey] = useState<string | null>(null);
  const [discoveryEnvironmentByServer, setDiscoveryEnvironmentByServer] = useState<
    Record<string, string>
  >({});
  const [organizationPolicyOrganizationId, setOrganizationPolicyOrganizationId] = useState('');
  const [organizationPolicy, setOrganizationPolicy] =
    useState<AdminOrganizationMarketplacePolicyResponse | null>(null);
  const [organizationPolicyDraft, setOrganizationPolicyDraft] =
    useState<AdminOrganizationMarketplacePolicyUpdateInput | null>(null);
  const [organizationPolicyError, setOrganizationPolicyError] = useState<string | null>(null);
  const organizationPolicyRequestId = useRef(0);
  const providerFormRef = useRef<HTMLFormElement | null>(null);
  const mcpServerFormRef = useRef<HTMLFormElement | null>(null);
  const mcpEndpointFormRef = useRef<HTMLFormElement | null>(null);
  const mcpToolFormRef = useRef<HTMLFormElement | null>(null);
  const [commercialProfileForm, setCommercialProfileForm] =
    useState<CommercialProfileFormState | null>(null);
  const [commercialReportForm, setCommercialReportForm] =
    useState<CommercialReportFormState | null>(null);
  const [commercialReport, setCommercialReport] = useState<AdminCommercialUsageReport | null>(null);
  const [providerSearchQuery, setProviderSearchQuery] = useState('');
  const [selectedProviderSlug, setSelectedProviderSlug] = useState<string | null>(null);
  const [selectedMcpKey, setSelectedMcpKey] = useState<string | null>(null);
  const activeMutationFormKey =
    providerForm !== null
      ? `provider:${providerForm.mode}:${providerForm.originalSlug ?? providerForm.slug}`
      : mcpServerForm !== null
        ? `mcp-server:${mcpServerForm.mode}:${mcpServerForm.providerSlug}:${
            mcpServerForm.originalSlug ?? mcpServerForm.slug
          }`
        : mcpEndpointForm !== null
          ? `endpoint:${mcpEndpointForm.mode}:${mcpEndpointForm.providerSlug}:${
              mcpEndpointForm.mcpServerSlug
            }:${mcpEndpointForm.originalEnvironment ?? mcpEndpointForm.environment}`
          : mcpToolForm !== null
            ? `tool:${mcpToolForm.toolId}`
            : null;

  const loadRegistry = useCallback(async () => {
    const session = await getAdminSession();
    if (activeSection === 'organization-policy') {
      const organizationPolicyTemplateResult =
        session.adminAccess.canReadOrganizationMarketplacePolicy === true
          ? await loadSafeAdminSection(
              listOrganizationMarketplacePolicyTemplates,
              'Pine Connect could not complete that organization policy request right now.',
            )
          : { data: null, error: null };

      return createPolicyOnlyAdminRegistry(
        session,
        organizationPolicyTemplateResult.data?.templates ?? [],
        organizationPolicyTemplateResult.error,
      );
    }

    const shouldLoadRegistrySummary =
      activeSection === 'registry' ||
      (activeSection === 'commercial' && session.adminAccess.canReadCommercial === true);
    const shouldLoadProviders =
      activeSection === 'registry' ||
      activeSection === 'providers' ||
      activeSection === 'mcp-servers' ||
      activeSection === 'tool-policy';
    const shouldLoadMcpServers =
      activeSection === 'registry' ||
      activeSection === 'mcp-servers' ||
      activeSection === 'tool-policy';
    const shouldLoadEndpoints =
      activeSection === 'registry' ||
      activeSection === 'mcp-servers' ||
      activeSection === 'tool-policy';
    const shouldLoadTools = activeSection === 'registry' || activeSection === 'tool-policy';
    const shouldLoadDashboardQueues = activeSection === 'registry';

    const summaryResponse = shouldLoadRegistrySummary
      ? await getAdminRegistrySummary()
      : { summary: createEmptyAdminRegistrySummary() };
    const providersResponse = shouldLoadProviders ? await listAdminProviders() : { providers: [] };
    const serverEntries = shouldLoadMcpServers
      ? await Promise.all(
          providersResponse.providers.map(async (provider) => {
            const servers = await listAdminMcpServers(provider.providerSlug);
            return [provider.providerSlug, servers.mcpServers] as const;
          }),
        )
      : [];
    const endpointResults = await Promise.all(
      shouldLoadEndpoints
        ? serverEntries.flatMap(([providerSlug, servers]) =>
            servers.map(async (server) => {
              const key = getServerKey(providerSlug, server.mcpServerSlug);
              try {
                const endpoints = await listAdminMcpEndpoints(providerSlug, server.mcpServerSlug);
                return { key, endpoints: endpoints.endpoints, error: null } as const;
              } catch {
                return {
                  key,
                  endpoints: [],
                  error: 'Pine Connect could not load endpoint data for this MCP server.',
                } as const;
              }
            }),
          )
        : [],
    );
    const toolResults = await Promise.all(
      shouldLoadTools
        ? serverEntries.flatMap(([providerSlug, servers]) =>
            servers.map(async (server) => {
              const key = getServerKey(providerSlug, server.mcpServerSlug);
              try {
                const tools = await listAdminMcpTools(providerSlug, server.mcpServerSlug);
                return { key, tools: tools.tools, error: null } as const;
              } catch {
                return {
                  key,
                  tools: [],
                  error: 'Pine Connect could not load tool data for this MCP server.',
                } as const;
              }
            }),
          )
        : [],
    );
    const operationsResult =
      activeSection === 'registry' || activeSection === 'operations'
        ? await loadSafeAdminSection(
            getAdminOperationsSummary,
            'Pine Connect could not load operations summary. Try again shortly.',
          )
        : { data: null, error: null };
    const auditResult =
      (activeSection === 'registry' || activeSection === 'audit') &&
      session.adminAccess.canViewSecurity
        ? await loadSafeAdminSection(
            () => listAdminAuditEvents({ limit: 25 }),
            'Pine Connect could not load masked audit events. Try again shortly.',
          )
        : null;
    const providerSubmissionResult = shouldLoadDashboardQueues
      ? await loadSafeAdminSection(
          listAdminProviderSubmissions,
          'Pine Connect could not load provider submissions. Try again shortly.',
        )
      : { data: null, error: null };
    const mcpServerSubmissionResult = shouldLoadDashboardQueues
      ? await loadSafeAdminSection(
          listAdminMcpServerSubmissions,
          'Pine Connect could not load MCP server submissions. Try again shortly.',
        )
      : { data: null, error: null };
    const validationRunResults = await Promise.all(
      (mcpServerSubmissionResult.data?.submissions ?? []).map(async (submission) => {
        try {
          const result = await listAdminMcpEndpointValidationRuns(submission.id);
          return {
            submissionId: submission.id,
            validationRuns: result.validationRuns,
            error: null,
          } as const;
        } catch {
          return {
            submissionId: submission.id,
            validationRuns: [],
            error:
              'Pine Connect could not load MCP endpoint validation evidence. Try again shortly.',
          } as const;
        }
      }),
    );
    const toolPreviewRunResults = await Promise.all(
      (mcpServerSubmissionResult.data?.submissions ?? []).map(async (submission) => {
        try {
          const result = await listAdminMcpToolPreviewRuns(submission.id);
          return {
            submissionId: submission.id,
            previewRuns: result.previewRuns,
            error: null,
          } as const;
        } catch {
          return {
            submissionId: submission.id,
            previewRuns: [],
            error: 'Pine Connect could not load MCP tool preview evidence. Try again shortly.',
          } as const;
        }
      }),
    );
    const submissionReviewResult = shouldLoadDashboardQueues
      ? await loadSafeAdminSection(
          listAdminSubmissionReviews,
          'Pine Connect could not load submission reviews. Try again shortly.',
        )
      : { data: null, error: null };
    const submissionReviewDetailResults = await Promise.all(
      (submissionReviewResult.data?.reviews ?? []).map(async (review) => {
        const key = getReviewResourceKey(review.resourceType, review.resourceId);
        try {
          const result = await getAdminSubmissionReview(review.resourceType, review.resourceId);
          return { key, review: result.review, error: null } as const;
        } catch {
          return {
            key,
            review: null,
            error: 'Pine Connect could not load that submission review. Try again shortly.',
          } as const;
        }
      }),
    );
    const shouldLoadMarketplaceListings =
      activeSection === 'registry' || activeSection === 'marketplace';
    const shouldLoadMarketplaceListingDetails = activeSection === 'marketplace';
    const marketplaceListingResult = shouldLoadMarketplaceListings
      ? await loadSafeAdminSection(
          listAdminMarketplaceListings,
          'Pine Connect could not complete that marketplace listing action right now.',
        )
      : { data: null, error: null };
    const marketplaceListingDetailResults = await Promise.all(
      shouldLoadMarketplaceListingDetails
        ? (marketplaceListingResult.data?.listings ?? []).map(async (listing) => {
            try {
              const result = await getAdminMarketplaceListingDetail(listing.id);
              return { listingId: listing.id, detail: result, error: null } as const;
            } catch {
              return {
                listingId: listing.id,
                detail: null,
                error: 'Pine Connect could not complete that marketplace listing action right now.',
              } as const;
            }
          })
        : [],
    );
    const marketplaceBadgeResults = await Promise.all(
      shouldLoadMarketplaceListingDetails
        ? (marketplaceListingResult.data?.listings ?? []).map(async (listing) => {
            try {
              const result = await listAdminMarketplaceListingBadges(listing.id);
              return { listingId: listing.id, badges: result, error: null } as const;
            } catch {
              return {
                listingId: listing.id,
                badges: { badges: [], catalog: [] },
                error: 'Pine Connect could not complete that marketplace listing action right now.',
              } as const;
            }
          })
        : [],
    );
    const commercialProfileResult =
      activeSection === 'commercial' && session.adminAccess.canReadCommercial === true
        ? await loadSafeAdminSection(
            () => listAdminCommercialProfiles({ environment: summaryResponse.summary.environment }),
            'Pine Connect could not complete that commercial request right now.',
          )
        : { data: null, error: null };
    const loadErrorEntries = [...endpointResults, ...toolResults].reduce<
      Array<readonly [string, ServerLoadErrors]>
    >((entries, result) => {
      if (result.error === null) {
        return entries;
      }

      const current = entries.find(([key]) => key === result.key)?.[1] ?? {};
      const next =
        'endpoints' in result
          ? { ...current, endpoints: result.error }
          : { ...current, tools: result.error };
      const withoutCurrent = entries.filter(([key]) => key !== result.key);
      return [...withoutCurrent, [result.key, next] as const];
    }, []);

    return {
      session,
      summary: summaryResponse.summary,
      providers: providersResponse.providers,
      mcpServersByProvider: new Map(serverEntries),
      endpointsByServer: new Map(
        endpointResults.map((result) => [result.key, result.endpoints] as const),
      ),
      toolsByServer: new Map(toolResults.map((result) => [result.key, result.tools] as const)),
      loadErrorsByServer: new Map(loadErrorEntries),
      operationsSummary: operationsResult.data,
      operationsError: operationsResult.error,
      auditEvents: auditResult?.data?.events ?? null,
      auditError: auditResult?.error ?? null,
      providerSubmissions: providerSubmissionResult.data?.submissions ?? [],
      providerSubmissionError: providerSubmissionResult.error,
      mcpServerSubmissions: mcpServerSubmissionResult.data?.submissions ?? [],
      mcpServerSubmissionError: mcpServerSubmissionResult.error,
      validationRunsByMcpSubmissionId: new Map(
        validationRunResults.map((result) => [result.submissionId, result.validationRuns] as const),
      ),
      validationEvidenceError:
        validationRunResults.find((result) => result.error !== null)?.error ?? null,
      toolPreviewRunsByMcpSubmissionId: new Map(
        toolPreviewRunResults.map((result) => [result.submissionId, result.previewRuns] as const),
      ),
      toolPreviewEvidenceError:
        toolPreviewRunResults.find((result) => result.error !== null)?.error ?? null,
      submissionReviews: submissionReviewResult.data?.reviews ?? [],
      submissionReviewError: submissionReviewResult.error,
      submissionReviewDetailsByResource: new Map(
        submissionReviewDetailResults
          .filter(
            (
              result,
            ): result is {
              readonly key: string;
              readonly review: AdminSubmissionReviewDetail;
              readonly error: null;
            } => result.review !== null,
          )
          .map((result) => [result.key, result.review] as const),
      ),
      submissionReviewDetailError:
        submissionReviewDetailResults.find((result) => result.error !== null)?.error ?? null,
      marketplaceListings: marketplaceListingResult.data?.listings ?? [],
      marketplaceListingError: marketplaceListingResult.error,
      marketplaceListingDetailsById: new Map(
        marketplaceListingDetailResults
          .filter(
            (
              result,
            ): result is {
              readonly listingId: string;
              readonly detail: AdminMarketplaceListingDetailResponse;
              readonly error: null;
            } => result.detail !== null,
          )
          .map((result) => [result.listingId, result.detail] as const),
      ),
      marketplaceBadgesByListingId: new Map(
        marketplaceBadgeResults.map((result) => [result.listingId, result.badges] as const),
      ),
      marketplaceListingDetailError:
        marketplaceListingDetailResults.find((result) => result.error !== null)?.error ?? null,
      organizationPolicyTemplates: [],
      organizationPolicyTemplateError: null,
      commercialProfiles: commercialProfileResult.data?.profiles ?? [],
      commercialProfileError: commercialProfileResult.error,
    };
  }, [activeSection]);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialRegistry() {
      try {
        const nextRegistry = await loadRegistry();

        if (!cancelled) {
          setRegistry(nextRegistry);
        }
      } catch (error: unknown) {
        if (cancelled) return;

        if (error instanceof AdminApiError && error.kind === 'auth_required') {
          setAccessState({ kind: 'sign-in' });
          return;
        }

        if (error instanceof AdminApiError && error.kind === 'access_denied') {
          setAccessState({ kind: 'denied', message: error.userMessage });
          return;
        }

        setAccessState({ kind: 'error', message: getAdminApiErrorMessage(error) });
      }
    }

    void loadInitialRegistry();

    return () => {
      cancelled = true;
    };
  }, [loadRegistry]);

  useEffect(() => {
    if (activeMutationFormKey === null) return;

    const activeForm =
      providerFormRef.current ??
      mcpServerFormRef.current ??
      mcpEndpointFormRef.current ??
      mcpToolFormRef.current;
    if (typeof activeForm?.scrollIntoView === 'function') {
      activeForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeMutationFormKey]);

  async function refreshRegistryData() {
    setRegistry(await loadRegistry());
  }

  async function submitProviderForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (providerForm === null) return;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      const input = {
        displayName: providerForm.displayName.trim(),
        description: nullableText(providerForm.description),
        status: providerForm.status,
      };

      if (providerForm.mode === 'create') {
        await createAdminProvider({
          slug: providerForm.slug.trim(),
          ...input,
        });
        setMutationMessage('Provider created.');
      } else if (providerForm.originalSlug !== null) {
        await updateAdminProvider(providerForm.originalSlug, input);
        setMutationMessage('Provider updated.');
      }

      setProviderForm(null);
      setMcpEndpointForm(null);
      setMcpToolForm(null);
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function submitMcpServerForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mcpServerForm === null) return;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      const input = {
        displayName: mcpServerForm.displayName.trim(),
        description: nullableText(mcpServerForm.description),
        categorySlug: nullableText(mcpServerForm.categorySlug),
        authBoundary: mcpServerForm.authBoundary,
        status: mcpServerForm.status,
      };

      if (mcpServerForm.mode === 'create') {
        await createAdminMcpServer(mcpServerForm.providerSlug, {
          slug: mcpServerForm.slug.trim(),
          ...input,
        });
        setMutationMessage('MCP server created.');
      } else if (mcpServerForm.originalSlug !== null) {
        await updateAdminMcpServer(mcpServerForm.providerSlug, mcpServerForm.originalSlug, input);
        setMutationMessage('MCP server updated.');
      }

      setMcpServerForm(null);
      setMcpEndpointForm(null);
      setMcpToolForm(null);
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function submitMcpEndpointForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mcpEndpointForm === null) return;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      const input = {
        endpointUrl: mcpEndpointForm.endpointUrl.trim(),
        transport: mcpEndpointForm.transport,
        authType: mcpEndpointForm.authType,
        authConfigRef: nullableText(mcpEndpointForm.authConfigRef),
        status: mcpEndpointForm.status,
      };

      if (mcpEndpointForm.mode === 'create') {
        await createAdminMcpEndpoint(mcpEndpointForm.providerSlug, mcpEndpointForm.mcpServerSlug, {
          environment: mcpEndpointForm.environment,
          ...input,
        });
        setMutationMessage('Endpoint created.');
      } else if (mcpEndpointForm.originalEnvironment !== null) {
        await updateAdminMcpEndpoint(
          mcpEndpointForm.providerSlug,
          mcpEndpointForm.mcpServerSlug,
          mcpEndpointForm.originalEnvironment,
          input,
        );
        setMutationMessage('Endpoint updated.');
      }

      setMcpEndpointForm(null);
      setMcpToolForm(null);
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function discoverTools(providerSlug: string, mcpServerSlug: string, environment: string) {
    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await discoverAdminMcpTools(providerSlug, mcpServerSlug, environment);
      setMutationMessage('Tool discovery completed.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function submitMcpToolForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mcpToolForm === null) return;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await updateAdminMcpTool(mcpToolForm.toolId, {
        displayName: mcpToolForm.displayName.trim(),
        description: nullableText(mcpToolForm.description),
        riskLevel: mcpToolForm.riskLevel,
        defaultPermission: mcpToolForm.defaultPermission,
        defaultVisibility: mcpToolForm.defaultVisibility,
        status: mcpToolForm.status,
      });
      setMutationMessage('Tool metadata updated.');
      setMcpToolForm(null);
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function changeProviderStatus(provider: AdminProviderSummary, status: string) {
    if (status === provider.status) return;

    await runStatusMutation(`provider:${provider.providerSlug}`, async () => {
      await updateAdminProviderStatus(provider.providerSlug, { status });
    });
  }

  async function changeMcpServerStatus(server: AdminMcpServerSummary, status: string) {
    if (status === server.status) return;

    await runStatusMutation(
      `mcp-server:${server.providerSlug}:${server.mcpServerSlug}`,
      async () => {
        await updateAdminMcpServerStatus(server.providerSlug, server.mcpServerSlug, { status });
      },
    );
  }

  async function changeMcpEndpointStatus(endpoint: AdminMcpEndpointSummary, status: string) {
    if (status === endpoint.status) return;

    await runStatusMutation(
      `endpoint:${endpoint.providerSlug}:${endpoint.mcpServerSlug}:${endpoint.environment}`,
      async () => {
        await updateAdminMcpEndpointStatus(
          endpoint.providerSlug,
          endpoint.mcpServerSlug,
          endpoint.environment,
          { status },
        );
      },
    );
  }

  async function changeMcpToolStatus(tool: AdminMcpToolSummary, status: string) {
    if (status === tool.status) return;

    await runStatusMutation(`tool:${tool.id}`, async () => {
      await updateAdminMcpToolStatus(tool.id, { status });
    });
  }

  async function runStatusMutation(mutationKey: string, mutate: () => Promise<void>) {
    setSubmittingMutation(true);
    setStatusMutationKey(mutationKey);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await mutate();
      setMutationMessage('Status updated.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
      setStatusMutationKey(null);
    }
  }

  async function reviewProviderSubmission(
    submission: AdminProviderSubmission,
    decision: 'approve' | 'reject' | 'request_changes',
  ) {
    const reviewComment =
      decision === 'request_changes'
        ? 'Please update the provider profile details before resubmitting.'
        : null;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await reviewAdminProviderSubmission(submission.id, { decision, reviewComment });
      setMutationMessage(
        decision === 'approve'
          ? 'Provider submission approved.'
          : decision === 'reject'
            ? 'Provider submission rejected.'
            : 'Provider submission returned for changes.',
      );
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function reviewMcpServerSubmission(
    submission: AdminMcpServerSubmission,
    decision: 'approve' | 'reject' | 'request_changes',
    validationOverrideReason?: string,
  ) {
    const reviewComment =
      decision === 'request_changes'
        ? 'Please update the MCP server endpoint details before resubmitting.'
        : null;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await reviewAdminMcpServerSubmission(submission.id, {
        decision,
        reviewComment,
        ...(validationOverrideReason === undefined ? {} : { validationOverrideReason }),
      });
      setMutationMessage(
        decision === 'approve'
          ? 'MCP server submission approved.'
          : decision === 'reject'
            ? 'MCP server submission rejected.'
            : 'MCP server submission returned for changes.',
      );
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function importMcpToolPreviewRun(previewRun: AdminMcpToolPreviewRun) {
    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await importAdminMcpToolPreviewRun(previewRun.id);
      setMutationMessage('Tool preview imported into admin review.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function applySubmissionReviewDecision(
    review: AdminSubmissionReviewQueueItem,
    decision: 'approve' | 'reject' | 'request_changes',
  ) {
    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await applyAdminSubmissionReviewDecision(review.resourceType, review.resourceId, {
        decision,
        message: getSubmissionReviewDecisionMessage(decision),
      });
      setMutationMessage(getSubmissionReviewMutationMessage(decision));
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function addSubmissionReviewComment(
    review: AdminSubmissionReviewQueueItem,
    visibility: 'internal' | 'developer_visible',
  ) {
    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await addAdminSubmissionReviewComment(review.resourceType, review.resourceId, {
        visibility,
        message:
          visibility === 'developer_visible'
            ? 'Please provide production evidence.'
            : 'Internal Pine review note.',
      });
      setMutationMessage('Submission review comment added.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function markSubmissionReviewSecurityPassed(review: AdminSubmissionReviewQueueItem) {
    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await updateAdminSubmissionReviewChecklist(review.resourceType, review.resourceId, {
        productionGateStatus: 'passed',
        riskReviewStatus: 'passed',
        securityReviewStatus: 'passed',
        safeSummary: 'Security and production gates passed.',
      });
      setMutationMessage('Submission review checklist updated.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function reviewMarketplaceListing(
    listing: AdminMarketplaceListing,
    decision: 'approve' | 'request_changes' | 'reject',
  ) {
    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await reviewAdminMarketplaceListing(listing.id, {
        decision,
        summary:
          decision === 'approve'
            ? 'Approved for marketplace publication.'
            : decision === 'reject'
              ? 'Rejected for marketplace publication.'
              : 'Please update the marketplace listing and resubmit.',
      });
      setMutationMessage(
        decision === 'approve'
          ? 'Marketplace listing approved.'
          : decision === 'reject'
            ? 'Marketplace listing rejected.'
            : 'Marketplace listing returned for changes.',
      );
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function publishMarketplaceListing(listing: AdminMarketplaceListing) {
    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await publishAdminMarketplaceListing(listing.id);
      setMutationMessage('Marketplace listing published.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function unpublishMarketplaceListing(listing: AdminMarketplaceListing) {
    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await unpublishAdminMarketplaceListing(listing.id, {
        summary: 'Unpublished by Pine admin.',
      });
      setMutationMessage('Marketplace listing unpublished.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function grantMarketplaceBadge(
    listing: AdminMarketplaceListing,
    badge: AdminMarketplaceVerificationBadgeCatalogEntry,
  ) {
    const eligibleEnvironments = getEligibleMarketplaceBadgeGrantEnvironments(listing, badge);
    if (eligibleEnvironments.length === 0) {
      setMutationError('Marketplace badge mutation cancelled.');
      return;
    }

    const evidencePrompt = window.prompt(`Safe evidence summary for ${badge.label}`);
    if (evidencePrompt === null) {
      return;
    }
    const evidenceSummary = evidencePrompt.trim();
    if (evidenceSummary.length === 0) {
      setMutationError('Marketplace badge mutation cancelled.');
      return;
    }

    const environment = selectMarketplaceBadgeGrantEnvironment(badge, eligibleEnvironments);
    if (environment === null) {
      setMutationError('Marketplace badge mutation cancelled.');
      return;
    }

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await grantAdminMarketplaceListingBadge(listing.id, {
        badgeKey: badge.key,
        environment,
        evidenceSummary,
      });
      setMutationMessage('Marketplace badge granted.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function revokeMarketplaceBadge(
    listing: AdminMarketplaceListing,
    badge: AdminMarketplaceVerificationBadge,
  ) {
    const reasonPrompt = window.prompt(`Reason to revoke ${badge.label}`);
    if (reasonPrompt === null) {
      return;
    }
    const reason = reasonPrompt.trim();
    if (reason.length === 0) {
      setMutationError('Marketplace badge mutation cancelled.');
      return;
    }

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await revokeAdminMarketplaceListingBadge(listing.id, badge.id, { reason });
      setMutationMessage('Marketplace badge revoked.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function loadOrganizationPolicyForCurrentInput(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const organizationId = organizationPolicyOrganizationId.trim();
    if (organizationId.length === 0) {
      setOrganizationPolicyError('Enter an organization ID to load policy.');
      return;
    }
    const requestId = organizationPolicyRequestId.current + 1;
    organizationPolicyRequestId.current = requestId;

    setSubmittingMutation(true);
    setOrganizationPolicyError(null);
    setMutationError(null);
    setMutationMessage(null);

    try {
      const nextPolicy = await getOrganizationMarketplacePolicy(organizationId);
      if (organizationPolicyRequestId.current !== requestId) {
        return;
      }

      setOrganizationPolicy(nextPolicy);
      setOrganizationPolicyDraft(
        nextPolicy.policy === null ? null : toOrganizationPolicyUpdateInput(nextPolicy.policy),
      );
    } catch (error: unknown) {
      if (organizationPolicyRequestId.current !== requestId) {
        return;
      }

      setOrganizationPolicyError(getAdminApiErrorMessage(error));
    } finally {
      if (organizationPolicyRequestId.current === requestId) {
        setSubmittingMutation(false);
      }
    }
  }

  async function applyOrganizationPolicyTemplate(
    template: AdminOrganizationMarketplacePolicyTemplate,
  ) {
    const organizationId = getLoadedOrganizationId(organizationPolicy);
    if (
      organizationId === null ||
      !doesLoadedOrganizationPolicyMatchInput(organizationPolicy, organizationPolicyOrganizationId)
    ) {
      return;
    }

    setSubmittingMutation(true);
    setOrganizationPolicyError(null);
    setMutationError(null);
    setMutationMessage(null);

    try {
      const nextPolicy = await applyOrganizationMarketplacePolicyTemplate(
        organizationId,
        template.key,
      );
      setOrganizationPolicy(nextPolicy);
      setOrganizationPolicyDraft(
        nextPolicy.policy === null ? null : toOrganizationPolicyUpdateInput(nextPolicy.policy),
      );
      setMutationMessage('Organization policy template applied.');
    } catch (error: unknown) {
      setOrganizationPolicyError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function saveCurrentOrganizationPolicy() {
    const organizationId = getLoadedOrganizationId(organizationPolicy);
    if (
      organizationId === null ||
      !doesLoadedOrganizationPolicyMatchInput(
        organizationPolicy,
        organizationPolicyOrganizationId,
      ) ||
      organizationPolicy?.policy === null ||
      organizationPolicyDraft === null
    ) {
      return;
    }

    setSubmittingMutation(true);
    setOrganizationPolicyError(null);
    setMutationError(null);
    setMutationMessage(null);

    try {
      const nextPolicy = await updateOrganizationMarketplacePolicy(
        organizationId,
        organizationPolicyDraft,
      );
      setOrganizationPolicy(nextPolicy);
      setOrganizationPolicyDraft(
        nextPolicy.policy === null ? null : toOrganizationPolicyUpdateInput(nextPolicy.policy),
      );
      setMutationMessage('Organization policy saved.');
    } catch (error: unknown) {
      setOrganizationPolicyError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function saveCommercialProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const effectiveCommercialProfileForm =
      commercialProfileForm ??
      (registry === null
        ? null
        : createCommercialProfileForm(
            registry.commercialProfiles[0] ?? null,
            registry.summary.environment,
          ));
    if (effectiveCommercialProfileForm === null) return;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await upsertAdminCommercialProfile(effectiveCommercialProfileForm.providerId.trim(), {
        environment: effectiveCommercialProfileForm.environment,
        planKey: effectiveCommercialProfileForm.planKey,
        commercialStatus: effectiveCommercialProfileForm.commercialStatus,
        billingAccountRef: nullableText(effectiveCommercialProfileForm.billingAccountRef),
        billingContactRef: nullableText(effectiveCommercialProfileForm.billingContactRef),
        effectiveFrom: effectiveCommercialProfileForm.effectiveFrom,
        effectiveUntil: nullableText(effectiveCommercialProfileForm.effectiveUntil),
        safeNotes: nullableText(effectiveCommercialProfileForm.safeNotes),
      });
      setMutationMessage('Commercial profile saved.');
      await refreshRegistryData();
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function generateCommercialReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const effectiveCommercialReportForm =
      commercialReportForm ??
      (registry === null
        ? null
        : createCommercialReportForm(
            registry.commercialProfiles[0] ?? null,
            registry.summary.environment,
          ));
    if (effectiveCommercialReportForm === null) return;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      const response = await generateAdminCommercialUsageReport(
        effectiveCommercialReportForm.providerId.trim(),
        {
          environment: effectiveCommercialReportForm.environment,
          periodStart: effectiveCommercialReportForm.periodStart,
          periodEnd: effectiveCommercialReportForm.periodEnd,
          reportKind: 'provider_usage_summary',
          format: 'json',
          bucket: effectiveCommercialReportForm.bucket,
        },
      );
      setCommercialReport(response.report);
      setMutationMessage('Commercial usage report generated.');
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  if (registry === null) {
    return (
      <AdminAccessState
        activeSection={activeSection}
        kind={accessState.kind}
        message={accessState.message}
      />
    );
  }

  const capability = registry.session.adminAccess.canMutateRegistry
    ? 'Registry editor'
    : 'Read-only';
  const canMutateRegistry = registry.session.adminAccess.canMutateRegistry;
  const canMutateSecurityBadges = registry.session.user.roles.includes('pine_security_admin');
  const showRegistryOverview = activeSection === 'registry';
  const showProviderRegistry = activeSection === 'providers';
  const showMcpServerRegistry = activeSection === 'mcp-servers';
  const showToolPolicyRegistry = activeSection === 'tool-policy';
  const showOrganizationPolicy = activeSection === 'organization-policy';
  const showMarketplaceListings = activeSection === 'marketplace';
  const showCommercialReadiness = activeSection === 'commercial';
  const showRegistryManagement =
    showRegistryOverview || showProviderRegistry || showMcpServerRegistry || showToolPolicyRegistry;
  const showEndpointRegistry = showRegistryOverview || showMcpServerRegistry;
  const showToolRegistry = showRegistryOverview || showToolPolicyRegistry;
  const organizationPolicyMatchesInput = doesLoadedOrganizationPolicyMatchInput(
    organizationPolicy,
    organizationPolicyOrganizationId,
  );
  const sectionHero = getAdminSectionHero(activeSection);
  const governanceSummary = buildAdminGovernanceSummary({
    auditEvents: registry.auditEvents,
    marketplaceListings: registry.marketplaceListings,
    mcpServerSubmissions: registry.mcpServerSubmissions,
    operationsSummary: registry.operationsSummary,
    organizationPolicyReadable:
      registry.session.adminAccess.canReadOrganizationMarketplacePolicy === true,
    providerSubmissions: registry.providerSubmissions,
    registrySummary: registry.summary,
    submissionReviews: registry.submissionReviews,
  });

  return (
    <AdminShell
      activeSection={activeSection}
      adminAccess={registry.session.adminAccess}
      currentUser={registry.session.user}
      environment={organizationPolicy?.environment ?? registry.summary.environment}
      organizationLabel={organizationPolicy?.organization.displayName ?? null}
      role={registry.session.adminAccess.role}
    >
      {showRegistryOverview ||
      showRegistryManagement ||
      showMarketplaceListings ||
      showOrganizationPolicy ||
      showCommercialReadiness ? (
        <AdminSectionHero
          body={sectionHero.body}
          eyebrow={sectionHero.eyebrow}
          heading={sectionHero.heading}
          id={activeSection}
        >
          <div className="connector-actions" aria-label="Admin capability state">
            <span className="pc-badge pc-badge-success">{capability}</span>
            <span className="pc-badge">
              {registry.session.adminAccess.canViewSecurity ? 'Security view' : 'Registry view'}
            </span>
          </div>
          {canMutateRegistry && (showRegistryOverview || showProviderRegistry) ? (
            <div className="connector-actions" aria-label="Registry mutation actions">
              <button
                className="auth-primary-action"
                type="button"
                onClick={() => {
                  setProviderForm(emptyProviderForm());
                  setMcpServerForm(null);
                  setMcpEndpointForm(null);
                  setMcpToolForm(null);
                  setMutationError(null);
                  setMutationMessage(null);
                }}
              >
                New provider
              </button>
            </div>
          ) : null}
        </AdminSectionHero>
      ) : null}

      {mutationError === null ? null : (
        <p className="auth-error" role="alert">
          {mutationError}
        </p>
      )}
      {mutationMessage === null ? null : (
        <p className="auth-secondary-action" role="status">
          {mutationMessage}
        </p>
      )}

      {providerForm === null ? null : (
        <form
          ref={providerFormRef}
          className="pc-admin-form"
          onSubmit={(event) => {
            void submitProviderForm(event);
          }}
        >
          <div className="section-head">
            <div>
              <p className="eyebrow">Provider</p>
              <h3>{providerForm.mode === 'create' ? 'Create provider' : 'Edit provider'}</h3>
            </div>
          </div>
          <div className="pc-admin-form-grid">
            <label>
              Provider slug
              <input
                disabled={providerForm.mode === 'edit'}
                name="providerSlug"
                required
                value={providerForm.slug}
                onChange={(event) =>
                  setProviderForm({ ...providerForm, slug: event.currentTarget.value })
                }
              />
            </label>
            <label>
              Display name
              <input
                name="providerDisplayName"
                required
                value={providerForm.displayName}
                onChange={(event) =>
                  setProviderForm({ ...providerForm, displayName: event.currentTarget.value })
                }
              />
            </label>
            <label>
              Description
              <textarea
                name="providerDescription"
                value={providerForm.description}
                onChange={(event) =>
                  setProviderForm({ ...providerForm, description: event.currentTarget.value })
                }
              />
            </label>
            <label>
              Status
              <select
                name="providerStatus"
                value={providerForm.status}
                onChange={(event) =>
                  setProviderForm({ ...providerForm, status: event.currentTarget.value })
                }
              >
                <option value="draft">draft</option>
                <option value="active">active</option>
                <option value="disabled">disabled</option>
              </select>
            </label>
          </div>
          <div className="connector-actions">
            <button className="auth-primary-action" disabled={submittingMutation} type="submit">
              {providerForm.mode === 'create' ? 'Create provider' : 'Update provider'}
            </button>
            <button
              className="auth-secondary-action"
              type="button"
              onClick={() => setProviderForm(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {mcpServerForm === null ? null : (
        <form
          ref={mcpServerFormRef}
          className="pc-admin-form"
          onSubmit={(event) => {
            void submitMcpServerForm(event);
          }}
        >
          <div className="section-head">
            <div>
              <p className="eyebrow">{mcpServerForm.providerSlug}</p>
              <h3>{mcpServerForm.mode === 'create' ? 'Create MCP server' : 'Edit MCP server'}</h3>
            </div>
          </div>
          <div className="pc-admin-form-grid">
            <label>
              MCP server slug
              <input
                disabled={mcpServerForm.mode === 'edit'}
                name="mcpServerSlug"
                required
                value={mcpServerForm.slug}
                onChange={(event) =>
                  setMcpServerForm({ ...mcpServerForm, slug: event.currentTarget.value })
                }
              />
            </label>
            <label>
              MCP server display name
              <input
                name="mcpServerDisplayName"
                required
                value={mcpServerForm.displayName}
                onChange={(event) =>
                  setMcpServerForm({ ...mcpServerForm, displayName: event.currentTarget.value })
                }
              />
            </label>
            <label>
              MCP server description
              <textarea
                name="mcpServerDescription"
                value={mcpServerForm.description}
                onChange={(event) =>
                  setMcpServerForm({ ...mcpServerForm, description: event.currentTarget.value })
                }
              />
            </label>
            <label>
              Category slug
              <input
                name="categorySlug"
                value={mcpServerForm.categorySlug}
                onChange={(event) =>
                  setMcpServerForm({ ...mcpServerForm, categorySlug: event.currentTarget.value })
                }
              />
            </label>
            <label>
              Auth boundary
              <select
                name="authBoundary"
                value={mcpServerForm.authBoundary}
                onChange={(event) =>
                  setMcpServerForm({ ...mcpServerForm, authBoundary: event.currentTarget.value })
                }
              >
                <option value="provider">provider</option>
                <option value="mcp_server">mcp_server</option>
              </select>
            </label>
            <label>
              Status
              <select
                name="mcpServerStatus"
                value={mcpServerForm.status}
                onChange={(event) =>
                  setMcpServerForm({ ...mcpServerForm, status: event.currentTarget.value })
                }
              >
                <option value="draft">draft</option>
                <option value="active">active</option>
                <option value="disabled">disabled</option>
              </select>
            </label>
          </div>
          <div className="connector-actions">
            <button className="auth-primary-action" disabled={submittingMutation} type="submit">
              {mcpServerForm.mode === 'create' ? 'Create MCP server' : 'Update MCP server'}
            </button>
            <button
              className="auth-secondary-action"
              type="button"
              onClick={() => setMcpServerForm(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {mcpEndpointForm === null ? null : (
        <form
          ref={mcpEndpointFormRef}
          className="pc-admin-form"
          onSubmit={(event) => {
            void submitMcpEndpointForm(event);
          }}
        >
          <div className="section-head">
            <div>
              <p className="eyebrow">
                {mcpEndpointForm.providerSlug} / {mcpEndpointForm.mcpServerSlug}
              </p>
              <h3>{mcpEndpointForm.mode === 'create' ? 'Create endpoint' : 'Edit endpoint'}</h3>
            </div>
          </div>
          <div className="pc-admin-form-grid">
            <label>
              Environment
              <select
                disabled={mcpEndpointForm.mode === 'edit'}
                name="endpointEnvironment"
                value={mcpEndpointForm.environment}
                onChange={(event) =>
                  setMcpEndpointForm({
                    ...mcpEndpointForm,
                    environment: event.currentTarget.value,
                  })
                }
              >
                <option value="local">local</option>
                <option value="dev">dev</option>
                <option value="uat">uat</option>
                <option value="prod">prod</option>
              </select>
            </label>
            <label>
              Endpoint URL
              <input
                name="endpointUrl"
                required
                value={mcpEndpointForm.endpointUrl}
                onChange={(event) =>
                  setMcpEndpointForm({
                    ...mcpEndpointForm,
                    endpointUrl: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Transport
              <select
                name="endpointTransport"
                value={mcpEndpointForm.transport}
                onChange={(event) =>
                  setMcpEndpointForm({
                    ...mcpEndpointForm,
                    transport: event.currentTarget.value,
                  })
                }
              >
                <option value="streamable_http">streamable_http</option>
                <option value="sse">sse</option>
              </select>
            </label>
            <label>
              Auth type
              <select
                name="endpointAuthType"
                value={mcpEndpointForm.authType}
                onChange={(event) =>
                  setMcpEndpointForm({
                    ...mcpEndpointForm,
                    authType: event.currentTarget.value,
                  })
                }
              >
                <option value="none">none</option>
                <option value="oauth2">oauth2</option>
              </select>
            </label>
            <label>
              Auth config ref
              <input
                name="endpointAuthConfigRef"
                value={mcpEndpointForm.authConfigRef}
                onChange={(event) =>
                  setMcpEndpointForm({
                    ...mcpEndpointForm,
                    authConfigRef: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Status
              <select
                name="endpointStatus"
                value={mcpEndpointForm.status}
                onChange={(event) =>
                  setMcpEndpointForm({ ...mcpEndpointForm, status: event.currentTarget.value })
                }
              >
                <option value="draft">draft</option>
                <option value="active">active</option>
                <option value="disabled">disabled</option>
                <option value="archived">archived</option>
              </select>
            </label>
          </div>
          <div className="connector-actions">
            <button className="auth-primary-action" disabled={submittingMutation} type="submit">
              {mcpEndpointForm.mode === 'create' ? 'Create endpoint' : 'Update endpoint'}
            </button>
            <button
              className="auth-secondary-action"
              type="button"
              onClick={() => setMcpEndpointForm(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {mcpToolForm === null ? null : (
        <form
          ref={mcpToolFormRef}
          className="pc-admin-form"
          onSubmit={(event) => {
            void submitMcpToolForm(event);
          }}
        >
          <div className="section-head">
            <div>
              <p className="eyebrow">Discovered tool</p>
              <h3>Edit tool metadata</h3>
            </div>
          </div>
          <div className="pc-admin-form-grid">
            <label>
              Tool display name
              <input
                name="toolDisplayName"
                required
                value={mcpToolForm.displayName}
                onChange={(event) =>
                  setMcpToolForm({ ...mcpToolForm, displayName: event.currentTarget.value })
                }
              />
            </label>
            <label>
              Tool description
              <textarea
                name="toolDescription"
                value={mcpToolForm.description}
                onChange={(event) =>
                  setMcpToolForm({ ...mcpToolForm, description: event.currentTarget.value })
                }
              />
            </label>
            <label>
              Risk level
              <select
                name="toolRiskLevel"
                value={mcpToolForm.riskLevel}
                onChange={(event) =>
                  setMcpToolForm({ ...mcpToolForm, riskLevel: event.currentTarget.value })
                }
              >
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high</option>
                <option value="restricted">restricted</option>
              </select>
            </label>
            <label>
              Default permission
              <select
                name="toolDefaultPermission"
                value={mcpToolForm.defaultPermission}
                onChange={(event) =>
                  setMcpToolForm({
                    ...mcpToolForm,
                    defaultPermission: event.currentTarget.value,
                  })
                }
              >
                <option value="allow_after_connection">allow_after_connection</option>
                <option value="ask_user">ask_user</option>
                <option value="deny">deny</option>
              </select>
            </label>
            <label>
              Default visibility
              <select
                name="toolDefaultVisibility"
                value={mcpToolForm.defaultVisibility}
                onChange={(event) =>
                  setMcpToolForm({
                    ...mcpToolForm,
                    defaultVisibility: event.currentTarget.value,
                  })
                }
              >
                <option value="visible">visible</option>
                <option value="hidden">hidden</option>
              </select>
            </label>
            <label>
              Tool status
              <select
                name="toolStatus"
                value={mcpToolForm.status}
                onChange={(event) =>
                  setMcpToolForm({ ...mcpToolForm, status: event.currentTarget.value })
                }
              >
                <option value="draft">draft</option>
                <option value="active">active</option>
                <option value="disabled">disabled</option>
                <option value="archived">archived</option>
              </select>
            </label>
          </div>
          <div className="connector-actions">
            <button className="auth-primary-action" disabled={submittingMutation} type="submit">
              Update tool
            </button>
            <button
              className="auth-secondary-action"
              type="button"
              onClick={() => setMcpToolForm(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {showRegistryOverview ? (
        <section className="pc-stat-grid" aria-label="Governance summary">
          <RegistryStat label="Environment" value={registry.summary.environment} />
          {governanceSummary.tiles.map((tile) => (
            <RegistryStat key={tile.label} label={tile.label} value={tile.value} />
          ))}
        </section>
      ) : null}

      {showRegistryOverview ? (
        <section className="connector-section" aria-label="Policy posture" role="region">
          <header className="section-head">
            <div>
              <p className="eyebrow">Policy posture</p>
              <h3>Policy posture</h3>
            </div>
            <span className="pc-badge">{governanceSummary.policyPosture}</span>
          </header>
          <p className="pc-card-description">
            Organization policy controls remain server-authorized. Use Organizations to load a
            specific organization policy when the current role allows it.
          </p>
        </section>
      ) : null}

      {showRegistryOverview ? (
        <section className="connector-section" aria-label="Approval queue" role="region">
          <header className="section-head">
            <div>
              <p className="eyebrow">Reviews</p>
              <h3>Approval queue</h3>
            </div>
            <span className="pc-badge">{governanceSummary.pendingReviewCount} pending</span>
          </header>
          <div className="pc-stat-grid">
            <RegistryStat
              label="Provider submissions"
              value={registry.providerSubmissions.length}
            />
            <RegistryStat
              label="MCP server submissions"
              value={registry.mcpServerSubmissions.length}
            />
            <RegistryStat label="Submission reviews" value={registry.submissionReviews.length} />
            <RegistryStat
              label="Marketplace listing reviews"
              value={registry.marketplaceListings.length}
            />
          </div>
          {registry.marketplaceListings.length === 0 ? null : (
            <div className="connector-actions" aria-label="Marketplace review groups">
              {getMarketplaceListingReviewGroups(registry.marketplaceListings).map((group) => (
                <span className="pc-badge" key={group.label}>
                  {group.label}: {group.listings.length}
                </span>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {showRegistryOverview ? (
        <section className="connector-section" aria-label="Connector posture" role="region">
          <header className="section-head">
            <div>
              <p className="eyebrow">Connector posture</p>
              <h3>Connector posture</h3>
            </div>
          </header>
          <div className="pc-stat-grid">
            {governanceSummary.connectorPosture.map((item) => (
              <RegistryStat key={item.label} label={item.label} value={item.value} />
            ))}
          </div>
        </section>
      ) : null}

      {showRegistryOverview ? (
        <SubmissionReviewWorkflowSection
          canMutateRegistry={canMutateRegistry}
          canViewSecurity={registry.session.adminAccess.canViewSecurity}
          detailError={registry.submissionReviewDetailError}
          detailsByResource={registry.submissionReviewDetailsByResource}
          error={registry.submissionReviewError}
          isSubmitting={submittingMutation}
          reviews={registry.submissionReviews}
          onAddComment={(review, visibility) => {
            void addSubmissionReviewComment(review, visibility);
          }}
          onDecision={(review, decision) => {
            void applySubmissionReviewDecision(review, decision);
          }}
          onMarkSecurityPassed={(review) => {
            void markSubmissionReviewSecurityPassed(review);
          }}
        />
      ) : null}

      {showRegistryOverview ? (
        <ProviderSubmissionReviewQueue
          canMutateRegistry={canMutateRegistry}
          error={registry.providerSubmissionError}
          isSubmitting={submittingMutation}
          submissions={registry.providerSubmissions}
          onReview={(submission, decision) => {
            void reviewProviderSubmission(submission, decision);
          }}
        />
      ) : null}

      {showRegistryOverview ? (
        <McpServerSubmissionReviewQueue
          canMutateRegistry={canMutateRegistry}
          canViewSecurity={registry.session.adminAccess.canViewSecurity}
          error={registry.mcpServerSubmissionError}
          isSubmitting={submittingMutation}
          submissions={registry.mcpServerSubmissions}
          toolPreviewError={registry.toolPreviewEvidenceError}
          toolPreviewRunsBySubmissionId={registry.toolPreviewRunsByMcpSubmissionId}
          validationError={registry.validationEvidenceError}
          validationRunsBySubmissionId={registry.validationRunsByMcpSubmissionId}
          onImportToolPreview={(previewRun) => {
            void importMcpToolPreviewRun(previewRun);
          }}
          onReview={(submission, decision, validationOverrideReason) => {
            void reviewMcpServerSubmission(submission, decision, validationOverrideReason);
          }}
        />
      ) : null}

      {showMarketplaceListings ? (
        <MarketplaceListingReviewSection
          canMutateRegistry={canMutateRegistry}
          canMutateSecurityBadges={canMutateSecurityBadges}
          canViewSecurity={registry.session.adminAccess.canViewSecurity}
          detailError={registry.marketplaceListingDetailError}
          detailsById={registry.marketplaceListingDetailsById}
          badgesByListingId={registry.marketplaceBadgesByListingId}
          error={registry.marketplaceListingError}
          isSubmitting={submittingMutation}
          listings={registry.marketplaceListings}
          onPublish={(listing) => {
            void publishMarketplaceListing(listing);
          }}
          onReview={(listing, decision) => {
            void reviewMarketplaceListing(listing, decision);
          }}
          onGrantBadge={(listing, badge) => {
            void grantMarketplaceBadge(listing, badge);
          }}
          onRevokeBadge={(listing, badge) => {
            void revokeMarketplaceBadge(listing, badge);
          }}
          onUnpublish={(listing) => {
            void unpublishMarketplaceListing(listing);
          }}
        />
      ) : null}

      {showOrganizationPolicy ? (
        <OrganizationMarketplacePolicySection
          canMutatePolicy={
            registry.session.adminAccess.canMutateOrganizationMarketplacePolicy === true
          }
          canReadPolicy={registry.session.adminAccess.canReadOrganizationMarketplacePolicy === true}
          currentPolicy={organizationPolicy}
          draft={organizationPolicyDraft}
          error={registry.organizationPolicyTemplateError ?? organizationPolicyError}
          isSubmitting={submittingMutation}
          organizationId={organizationPolicyOrganizationId}
          policyMatchesInput={organizationPolicyMatchesInput}
          templates={registry.organizationPolicyTemplates}
          onApplyTemplate={(template) => {
            void applyOrganizationPolicyTemplate(template);
          }}
          onOrganizationIdChange={setOrganizationPolicyOrganizationId}
          onPolicyDraftChange={setOrganizationPolicyDraft}
          onSavePolicy={() => {
            void saveCurrentOrganizationPolicy();
          }}
          onSubmitOrganizationId={(event) => {
            void loadOrganizationPolicyForCurrentInput(event);
          }}
        />
      ) : null}

      {showCommercialReadiness ? (
        <CommercialReadinessSection
          canGenerateReports={registry.session.adminAccess.canGenerateCommercialReports === true}
          canMutateCommercial={registry.session.adminAccess.canMutateCommercial === true}
          canReadCommercial={registry.session.adminAccess.canReadCommercial === true}
          error={registry.commercialProfileError}
          isSubmitting={submittingMutation}
          profileForm={commercialProfileForm}
          profiles={registry.commercialProfiles}
          report={commercialReport}
          reportForm={commercialReportForm}
          summary={registry.summary}
          onProfileFormChange={setCommercialProfileForm}
          onReportFormChange={setCommercialReportForm}
          onSaveProfile={(event) => {
            void saveCommercialProfile(event);
          }}
          onGenerateReport={(event) => {
            void generateCommercialReport(event);
          }}
        />
      ) : null}

      {showRegistryOverview || activeSection === 'operations' ? (
        <OperationsSummarySection
          error={registry.operationsError}
          summary={registry.operationsSummary}
        />
      ) : null}

      {showRegistryOverview || activeSection === 'audit' ? (
        <AuditEventsSection
          canViewSecurity={registry.session.adminAccess.canViewSecurity}
          error={registry.auditError}
          events={registry.auditEvents}
        />
      ) : null}

      {showRegistryManagement && registry.providers.length === 0 ? (
        <p className="muted">No providers are registered in this environment.</p>
      ) : null}

      {showRegistryManagement && registry.providers.length > 0 ? (
        <div className="connector-groups" id="providers">
          <div className="provider-search-section">
            <input
              type="text"
              placeholder="Search providers..."
              value={providerSearchQuery}
              onChange={(e) => setProviderSearchQuery(e.currentTarget.value)}
              className="provider-search-input"
              aria-label="Search providers by name"
            />
          </div>
          {registry.providers
            .filter((provider) =>
              provider.providerDisplayName
                .toLowerCase()
                .includes(providerSearchQuery.toLowerCase()) ||
              provider.providerSlug.toLowerCase().includes(providerSearchQuery.toLowerCase()),
            )
            .map((provider) => (
            <section className="connector-section" key={provider.providerSlug}>
              <header className="section-head">
                <div>
                  <h3>{provider.providerDisplayName}</h3>
                  <p>{provider.description ?? 'No provider description available.'}</p>
                </div>
                <div className="connector-actions">
                  <StatusControl
                    canMutateRegistry={canMutateRegistry}
                    disabled={submittingMutation}
                    isSubmitting={statusMutationKey === `provider:${provider.providerSlug}`}
                    label="Status"
                    status={provider.status}
                    onChange={(status) => {
                      void changeProviderStatus(provider, status);
                    }}
                  />
                  {canMutateRegistry ? (
                    <>
                      <button
                        className="auth-secondary-action"
                        type="button"
                        onClick={() => {
                          setProviderForm(providerEditForm(provider));
                          setMcpServerForm(null);
                          setMcpEndpointForm(null);
                          setMcpToolForm(null);
                          setMutationError(null);
                          setMutationMessage(null);
                        }}
                      >
                        Edit provider
                      </button>
                      <button
                        className="auth-primary-action"
                        type="button"
                        onClick={() => {
                          setMcpServerForm(emptyMcpServerForm(provider.providerSlug));
                          setProviderForm(null);
                          setMcpEndpointForm(null);
                          setMcpToolForm(null);
                          setMutationError(null);
                          setMutationMessage(null);
                        }}
                      >
                        Add server
                      </button>
                    </>
                  ) : null}
                </div>
              </header>
              <div className="pc-card-top" aria-label={`${provider.providerDisplayName} counts`}>
                <button
                  className="pc-badge provider-mcp-count-badge"
                  type="button"
                  onClick={() =>
                    setSelectedProviderSlug(
                      selectedProviderSlug === provider.providerSlug ? null : provider.providerSlug,
                    )
                  }
                  title={`View MCPs for ${provider.providerDisplayName}`}
                >
                  {provider.mcpServerCount} MCP servers
                </button>
                <span className="pc-badge pc-badge-success">
                  {provider.activeMcpServerCount} active
                </span>
                <span className="pc-badge">{provider.toolCount} tools</span>
                <span className="pc-badge">
                  {provider.endpointEnvironmentCount} environments
                </span>
              </div>
              {showProviderRegistry ? null : (() => {
                const servers = (registry.mcpServersByProvider.get(provider.providerSlug) ?? [])
                  .filter(
                    (server) =>
                      selectedProviderSlug === null ||
                      selectedProviderSlug === provider.providerSlug,
                  );

                return (
                  <div
                    className="pc-mcp-accordion"
                    aria-label={`${provider.providerDisplayName} MCP servers`}
                  >
                    {servers.map((server) => {
                      const serverKey = getServerKey(server.providerSlug, server.mcpServerSlug);
                      const isActive = selectedMcpKey === serverKey;
                      const endpoints = registry.endpointsByServer.get(serverKey) ?? [];
                      const tools = registry.toolsByServer.get(serverKey) ?? [];
                      const loadErrors = registry.loadErrorsByServer.get(serverKey);
                      const selectedDiscoveryEnvironment =
                        discoveryEnvironmentByServer[serverKey] ??
                        endpoints[0]?.environment ??
                        'dev';

                      return (
                        <div key={server.mcpServerSlug} className="pc-mcp-accordion-item">
                          {/* Compact summary row — clicking toggles detail */}
                          <button
                            type="button"
                            className={`pc-mcp-chip${isActive ? ' pc-mcp-chip--active' : ''}`}
                            aria-expanded={isActive}
                            onClick={() => setSelectedMcpKey(isActive ? null : serverKey)}
                          >
                            <span className="pc-entity-icon pc-entity-icon--sm" aria-hidden="true">
                              {getInitials(server.mcpServerDisplayName)}
                            </span>
                            <span className="pc-mcp-chip-info">
                              <span className="pc-mcp-chip-name">
                                {server.mcpServerDisplayName}
                              </span>
                              <span className="pc-mcp-chip-slug">
                                {server.providerSlug} / {server.mcpServerSlug}
                              </span>
                            </span>
                            <span className="pc-mcp-chip-badges">
                              <span
                                className={
                                  server.status === 'active'
                                    ? 'pc-badge pc-badge-success'
                                    : 'pc-badge'
                                }
                              >
                                {server.status}
                              </span>
                              <span className="pc-badge">{server.endpointCount} endpoints</span>
                              <span className="pc-badge">{server.toolCount} tools</span>
                            </span>
                            <span className="pc-mcp-chip-chevron" aria-hidden="true">
                              {isActive ? '▲' : '▼'}
                            </span>
                          </button>

                          {/* Detail panel — renders inline below this chip only */}
                          {isActive ? (
                            <div className="pc-mcp-detail-panel" aria-label={`${server.mcpServerDisplayName} details`}>
                              {/* Panel header */}
                              <div className="pc-mcp-detail-header">
                                <div className="pc-card-top">
                                  <span className="pc-entity-icon" aria-hidden="true">
                                    {getInitials(server.mcpServerDisplayName)}
                                  </span>
                                  <div className="pc-card-copy">
                                    <h4 className="pc-entity-title">
                                      {server.mcpServerDisplayName}
                                    </h4>
                                    <p className="pc-card-description">
                                      {server.providerSlug} / {server.mcpServerSlug}
                                    </p>
                                  </div>
                                </div>
                                <div className="connector-actions">
                                  <StatusControl
                                    canMutateRegistry={canMutateRegistry}
                                    disabled={submittingMutation}
                                    isSubmitting={
                                      statusMutationKey ===
                                      `mcp-server:${server.providerSlug}:${server.mcpServerSlug}`
                                    }
                                    label={`Status: ${server.mcpServerDisplayName}`}
                                    status={server.status}
                                    onChange={(status) => {
                                      void changeMcpServerStatus(server, status);
                                    }}
                                  />
                                  {canMutateRegistry ? (
                                    <>
                                      {showEndpointRegistry ? (
                                        <button
                                          className="auth-primary-action"
                                          type="button"
                                          onClick={() => {
                                            setMcpEndpointForm(
                                              emptyMcpEndpointForm(
                                                server.providerSlug,
                                                server.mcpServerSlug,
                                              ),
                                            );
                                            setProviderForm(null);
                                            setMcpServerForm(null);
                                            setMcpToolForm(null);
                                            setMutationError(null);
                                            setMutationMessage(null);
                                          }}
                                        >
                                          New endpoint
                                        </button>
                                      ) : null}
                                      <button
                                        className="auth-secondary-action"
                                        type="button"
                                        onClick={() => {
                                          setMcpServerForm(mcpServerEditForm(server));
                                          setProviderForm(null);
                                          setMcpEndpointForm(null);
                                          setMcpToolForm(null);
                                          setMutationError(null);
                                          setMutationMessage(null);
                                        }}
                                      >
                                        Edit MCP server
                                      </button>
                                    </>
                                  ) : null}
                                </div>
                              </div>

                              {/* Description + metadata */}
                              <p className="pc-card-description">
                                {server.description ?? 'No MCP server description available.'}
                              </p>
                              <div
                                className="pc-card-top"
                                aria-label={`${server.mcpServerDisplayName} metadata`}
                              >
                                <span className="pc-badge">{server.authBoundary}</span>
                                {server.categorySlug === null ? null : (
                                  <span className="pc-badge">{server.categorySlug}</span>
                                )}
                                <span className="pc-badge pc-badge-success">
                                  {server.activeEndpointCount} active endpoint
                                </span>
                                <span className="pc-badge pc-badge-warning">
                                  {server.highRiskToolCount} high risk
                                </span>
                                <span className="pc-badge pc-badge-warning">
                                  {server.restrictedToolCount} restricted
                                </span>
                              </div>

                              {/* Environments */}
                              {showEndpointRegistry ? (
                                <div aria-label={`${server.mcpServerDisplayName} endpoints`}>
                                  <p className="eyebrow">Environments</p>
                                  {loadErrors?.endpoints === undefined ? null : (
                                    <p className="auth-error">{loadErrors.endpoints}</p>
                                  )}
                                  {loadErrors?.endpoints !== undefined ? null : endpoints.length ===
                                    0 ? (
                                    <p className="pc-card-description">
                                      No endpoint environments configured.
                                    </p>
                                  ) : (
                                    <div className="pc-mcp-endpoint-grid">
                                      {endpoints.map((endpoint) => (
                                        <div className="pc-stat-card" key={endpoint.environment}>
                                          <span>{endpoint.environment}</span>
                                          <strong>{endpoint.endpointHost}</strong>
                                          <span>{endpoint.endpointPath}</span>
                                          <span>{endpoint.transport}</span>
                                          <span>{endpoint.authType}</span>
                                          <span>
                                            {endpoint.hasAuthConfigRef
                                              ? 'auth config'
                                              : 'no auth config'}
                                          </span>
                                          <StatusControl
                                            canMutateRegistry={canMutateRegistry}
                                            disabled={submittingMutation}
                                            isSubmitting={
                                              statusMutationKey ===
                                              `endpoint:${endpoint.providerSlug}:${endpoint.mcpServerSlug}:${endpoint.environment}`
                                            }
                                            label={`Endpoint status for ${endpoint.environment}`}
                                            status={endpoint.status}
                                            onChange={(status) => {
                                              void changeMcpEndpointStatus(endpoint, status);
                                            }}
                                          />
                                          {canMutateRegistry ? (
                                            <button
                                              className="auth-secondary-action"
                                              type="button"
                                              onClick={() => {
                                                setMcpEndpointForm(
                                                  mcpEndpointEditForm(endpoint),
                                                );
                                                setProviderForm(null);
                                                setMcpServerForm(null);
                                                setMcpToolForm(null);
                                                setMutationError(null);
                                                setMutationMessage(null);
                                              }}
                                            >
                                              Edit endpoint
                                            </button>
                                          ) : null}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ) : null}

                              {/* Tools */}
                              {showToolRegistry ? (
                                <div aria-label={`${server.mcpServerDisplayName} tools`}>
                                  <div className="pc-card-top pc-card-top-between">
                                    <p className="eyebrow">Synced tools</p>
                                    {canMutateRegistry ? (
                                      <div className="connector-actions">
                                        <label>
                                          <span className="sr-only">Discovery environment</span>
                                          <select
                                            value={selectedDiscoveryEnvironment}
                                            onChange={(event) =>
                                              setDiscoveryEnvironmentByServer({
                                                ...discoveryEnvironmentByServer,
                                                [serverKey]: event.currentTarget.value,
                                              })
                                            }
                                          >
                                            {(endpoints.length === 0
                                              ? ['dev']
                                              : endpoints.map((endpoint) => endpoint.environment)
                                            ).map((environment) => (
                                              <option key={environment} value={environment}>
                                                {environment}
                                              </option>
                                            ))}
                                          </select>
                                        </label>
                                        <button
                                          className="auth-primary-action"
                                          disabled={submittingMutation}
                                          type="button"
                                          onClick={() => {
                                            void discoverTools(
                                              server.providerSlug,
                                              server.mcpServerSlug,
                                              selectedDiscoveryEnvironment,
                                            );
                                          }}
                                        >
                                          Sync tools
                                        </button>
                                      </div>
                                    ) : null}
                                  </div>
                                  {loadErrors?.tools === undefined ? null : (
                                    <p className="auth-error">{loadErrors.tools}</p>
                                  )}
                                  {loadErrors?.tools !== undefined ? null : tools.length === 0 ? (
                                    <p className="pc-card-description">
                                      No tools discovered for this server.
                                    </p>
                                  ) : (
                                    <div className="pc-mcp-tool-grid">
                                      {tools.map((tool) => (
                                        <div className="pc-stat-card" key={tool.id}>
                                          <span>{tool.name}</span>
                                          <strong>{tool.displayName}</strong>
                                          <span>{tool.wireName}</span>
                                          {tool.description === null ? null : (
                                            <span>{tool.description}</span>
                                          )}
                                          <span
                                            className={
                                              tool.riskLevel === 'high' ||
                                              tool.riskLevel === 'restricted'
                                                ? 'pc-badge pc-badge-warning'
                                                : tool.riskLevel === 'low'
                                                  ? 'pc-badge pc-badge-success'
                                                  : 'pc-badge'
                                            }
                                          >
                                            {formatStatus(tool.riskLevel)} risk
                                          </span>
                                          <span>{formatStatus(tool.defaultPermission)}</span>
                                          <span>{formatStatus(tool.defaultVisibility)}</span>
                                          <StatusControl
                                            canMutateRegistry={canMutateRegistry}
                                            disabled={submittingMutation}
                                            isSubmitting={
                                              statusMutationKey === `tool:${tool.id}`
                                            }
                                            label={`Tool status for ${tool.displayName}`}
                                            status={tool.status}
                                            onChange={(status) => {
                                              void changeMcpToolStatus(tool, status);
                                            }}
                                          />
                                          <span>
                                            {formatSchemaSummary(tool.inputSchema, 'input')}
                                          </span>
                                          <span>
                                            {formatSchemaSummary(tool.outputSchema, 'output')}
                                          </span>
                                          {tool.discoveredAt === null ? null : (
                                            <span>
                                              Discovered {formatDiscoveredAt(tool.discoveredAt)}
                                            </span>
                                          )}
                                          {canMutateRegistry ? (
                                            <button
                                              className="auth-secondary-action"
                                              type="button"
                                              onClick={() => {
                                                setMcpToolForm(mcpToolEditForm(tool));
                                                setProviderForm(null);
                                                setMcpServerForm(null);
                                                setMcpEndpointForm(null);
                                                setMutationError(null);
                                                setMutationMessage(null);
                                              }}
                                            >
                                              Edit tool
                                            </button>
                                          ) : null}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
          ))}
        </div>
      ) : null}
    </AdminShell>
  );
}

interface AdminSectionHeroProps {
  readonly body: string;
  readonly children?: ReactNode;
  readonly eyebrow: string;
  readonly heading: string;
  readonly id: string;
}

function AdminSectionHero({ body, children, eyebrow, heading, id }: AdminSectionHeroProps) {
  return (
    <header className="pc-hero-panel" id={id}>
      <p className="eyebrow">{eyebrow}</p>
      <h2>{heading}</h2>
      <p>{body}</p>
      {children}
    </header>
  );
}

function getAdminSectionHero(activeSection: AdminSection): {
  readonly body: string;
  readonly eyebrow: string;
  readonly heading: string;
} {
  switch (activeSection) {
    case 'providers':
      return {
        body: 'Manage provider companies, lifecycle status, and the MCP server boundaries owned by each provider.',
        eyebrow: 'Registry management',
        heading: 'Providers',
      };
    case 'mcp-servers':
      return {
        body: 'Manage MCP server metadata and environments without mixing in dashboard, operations, or audit views.',
        eyebrow: 'Registry management',
        heading: 'MCP servers',
      };
    case 'tool-policy':
      return {
        body: 'Review synced tools, risk levels, default permission policy, visibility, and lifecycle status.',
        eyebrow: 'Registry management',
        heading: 'Tool policy',
      };
    case 'organization-policy':
      return {
        body: 'Look up an organization, inspect marketplace policy templates, preview rule changes, and save only through existing organization-policy APIs.',
        eyebrow: 'Organizations',
        heading: 'Organizations and policies',
      };
    case 'marketplace':
      return {
        body: 'Review submitted marketplace listing copy, publish eligible listings, and unpublish live listings when needed.',
        eyebrow: 'Marketplace review',
        heading: 'Marketplace listings',
      };
    case 'commercial':
      return {
        body: 'Review commercial profile metadata and generate safe aggregate provider usage reports.',
        eyebrow: 'Commercial readiness',
        heading: 'Commercial readiness',
      };
    case 'operations':
      return {
        body: 'Review provider health and routing signals for the current environment.',
        eyebrow: 'Operations',
        heading: 'Operations',
      };
    case 'audit':
      return {
        body: 'Review masked security events without exposing raw secrets or provider credentials.',
        eyebrow: 'Security',
        heading: 'Audit',
      };
    case 'security':
      return {
        body: 'Review runtime kill switches and rate-limit policies for the current environment.',
        eyebrow: 'Security',
        heading: 'Runtime safety',
      };
    case 'registry':
      return {
        body: 'Review governance posture, pending approvals, connector coverage, operations health, and masked security signals from current admin APIs.',
        eyebrow: 'MCP Nexus governance',
        heading: 'Governance overview',
      };
  }
}

function emptyProviderForm(): ProviderFormState {
  return {
    mode: 'create',
    originalSlug: null,
    slug: '',
    displayName: '',
    description: '',
    status: 'draft',
  };
}

function providerEditForm(provider: AdminProviderSummary): ProviderFormState {
  return {
    mode: 'edit',
    originalSlug: provider.providerSlug,
    slug: provider.providerSlug,
    displayName: provider.providerDisplayName,
    description: provider.description ?? '',
    status: provider.status,
  };
}

function emptyMcpServerForm(providerSlug: string): McpServerFormState {
  return {
    mode: 'create',
    providerSlug,
    originalSlug: null,
    slug: '',
    displayName: '',
    description: '',
    categorySlug: '',
    authBoundary: 'provider',
    status: 'draft',
  };
}

function mcpServerEditForm(server: AdminMcpServerSummary): McpServerFormState {
  return {
    mode: 'edit',
    providerSlug: server.providerSlug,
    originalSlug: server.mcpServerSlug,
    slug: server.mcpServerSlug,
    displayName: server.mcpServerDisplayName,
    description: server.description ?? '',
    categorySlug: server.categorySlug ?? '',
    authBoundary: server.authBoundary,
    status: server.status,
  };
}

function emptyMcpEndpointForm(providerSlug: string, mcpServerSlug: string): McpEndpointFormState {
  return {
    mode: 'create',
    providerSlug,
    mcpServerSlug,
    originalEnvironment: null,
    environment: 'dev',
    endpointUrl: '',
    transport: 'streamable_http',
    authType: 'oauth2',
    authConfigRef: '',
    status: 'draft',
  };
}

function mcpEndpointEditForm(endpoint: AdminMcpEndpointSummary): McpEndpointFormState {
  return {
    mode: 'edit',
    providerSlug: endpoint.providerSlug,
    mcpServerSlug: endpoint.mcpServerSlug,
    originalEnvironment: endpoint.environment,
    environment: endpoint.environment,
    endpointUrl: '',
    transport: endpoint.transport,
    authType: endpoint.authType,
    authConfigRef: '',
    status: endpoint.status,
  };
}

function mcpToolEditForm(tool: AdminMcpToolSummary): McpToolFormState {
  return {
    toolId: tool.id,
    displayName: tool.displayName,
    description: tool.description ?? '',
    riskLevel: tool.riskLevel,
    defaultPermission: tool.defaultPermission,
    defaultVisibility: tool.defaultVisibility,
    status: tool.status,
  };
}

async function loadSafeAdminSection<T>(
  load: () => Promise<T>,
  error: string,
): Promise<
  { readonly data: T; readonly error: null } | { readonly data: null; readonly error: string }
> {
  try {
    return { data: await load(), error: null };
  } catch {
    return { data: null, error };
  }
}

function getServerKey(providerSlug: string, mcpServerSlug: string): string {
  return `${providerSlug}/${mcpServerSlug}`;
}

function getReviewResourceKey(
  resourceType: AdminSubmissionReviewResourceType,
  resourceId: string,
): string {
  return `${resourceType}:${resourceId}`;
}

function getSubmissionReviewDecisionMessage(
  decision: 'approve' | 'reject' | 'request_changes',
): string {
  if (decision === 'approve') return 'Approved by Pine admin.';
  if (decision === 'reject') return 'Rejected by Pine admin.';

  return 'Please address review feedback and resubmit.';
}

function getSubmissionReviewMutationMessage(
  decision: 'approve' | 'reject' | 'request_changes',
): string {
  if (decision === 'approve') return 'Submission review approved.';
  if (decision === 'reject') return 'Submission review rejected.';

  return 'Submission review returned for changes.';
}

function formatReviewResourceType(resourceType: AdminSubmissionReviewResourceType): string {
  return resourceType === 'provider_submission' ? 'Provider submission' : 'MCP server submission';
}

function formatSchemaSummary(schema: Record<string, unknown>, label: 'input' | 'output'): string {
  const propertyCount = isRecord(schema.properties) ? Object.keys(schema.properties).length : 0;
  if (propertyCount === 0) return `No ${label} schema fields`;

  return `${propertyCount} ${label} ${propertyCount === 1 ? 'field' : 'fields'}`;
}

function formatDiscoveredAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'unknown date';

  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function createPolicyOnlyAdminRegistry(
  session: AdminSessionResponse,
  organizationPolicyTemplates: readonly AdminOrganizationMarketplacePolicyTemplate[],
  organizationPolicyTemplateError: string | null,
): LoadedAdminRegistry {
  return {
    session,
    summary: createEmptyAdminRegistrySummary(),
    providers: [],
    mcpServersByProvider: new Map(),
    endpointsByServer: new Map(),
    toolsByServer: new Map(),
    loadErrorsByServer: new Map(),
    operationsSummary: null,
    operationsError: null,
    auditEvents: null,
    auditError: null,
    providerSubmissions: [],
    providerSubmissionError: null,
    mcpServerSubmissions: [],
    mcpServerSubmissionError: null,
    validationRunsByMcpSubmissionId: new Map(),
    validationEvidenceError: null,
    toolPreviewRunsByMcpSubmissionId: new Map(),
    toolPreviewEvidenceError: null,
    submissionReviews: [],
    submissionReviewError: null,
    submissionReviewDetailsByResource: new Map(),
    submissionReviewDetailError: null,
    marketplaceListings: [],
    marketplaceListingError: null,
    marketplaceListingDetailsById: new Map(),
    marketplaceBadgesByListingId: new Map(),
    marketplaceListingDetailError: null,
    organizationPolicyTemplates,
    organizationPolicyTemplateError,
    commercialProfiles: [],
    commercialProfileError: null,
  };
}

function createEmptyAdminRegistrySummary(): AdminRegistrySummary {
  return {
    environment: 'not_loaded',
    providerCount: 0,
    mcpServerCount: 0,
    endpointCount: 0,
    toolCount: 0,
    disabledObjectCount: 0,
  };
}

function getLoadedOrganizationId(
  currentPolicy: AdminOrganizationMarketplacePolicyResponse | null,
): string | null {
  return currentPolicy?.organization.id ?? null;
}

function doesLoadedOrganizationPolicyMatchInput(
  currentPolicy: AdminOrganizationMarketplacePolicyResponse | null,
  organizationIdInput: string,
): boolean {
  const loadedOrganizationId = getLoadedOrganizationId(currentPolicy);
  return loadedOrganizationId !== null && loadedOrganizationId === organizationIdInput.trim();
}

function toOrganizationPolicyUpdateInput(
  policy: AdminOrganizationMarketplacePolicy,
): AdminOrganizationMarketplacePolicyUpdateInput {
  return {
    defaultListingAvailability: policy.defaultListingAvailability,
    allowedCategorySlugs: policy.allowedCategorySlugs,
    blockedCategorySlugs: policy.blockedCategorySlugs,
    allowedProviderSlugs: policy.allowedProviderSlugs,
    blockedProviderSlugs: policy.blockedProviderSlugs,
    allowedMcpServerRefs: policy.allowedMcpServerRefs,
    blockedMcpServerRefs: policy.blockedMcpServerRefs,
    allowedRiskClasses: policy.allowedRiskClasses,
    blockedRiskClasses: policy.blockedRiskClasses,
    safeSummary: policy.safeSummary,
  };
}

function RegistryStat({
  label,
  value,
}: {
  readonly label: string;
  readonly value: number | string;
}) {
  return (
    <div className="pc-stat-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function OrganizationMarketplacePolicySection({
  canMutatePolicy,
  canReadPolicy,
  currentPolicy,
  draft,
  error,
  isSubmitting,
  organizationId,
  policyMatchesInput,
  templates,
  onApplyTemplate,
  onOrganizationIdChange,
  onPolicyDraftChange,
  onSavePolicy,
  onSubmitOrganizationId,
}: {
  readonly canMutatePolicy: boolean;
  readonly canReadPolicy: boolean;
  readonly currentPolicy: AdminOrganizationMarketplacePolicyResponse | null;
  readonly draft: AdminOrganizationMarketplacePolicyUpdateInput | null;
  readonly error: string | null;
  readonly isSubmitting: boolean;
  readonly organizationId: string;
  readonly policyMatchesInput: boolean;
  readonly templates: readonly AdminOrganizationMarketplacePolicyTemplate[];
  readonly onApplyTemplate: (template: AdminOrganizationMarketplacePolicyTemplate) => void;
  readonly onOrganizationIdChange: (organizationId: string) => void;
  readonly onPolicyDraftChange: (draft: AdminOrganizationMarketplacePolicyUpdateInput) => void;
  readonly onSavePolicy: () => void;
  readonly onSubmitOrganizationId: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const loadedPolicy = currentPolicy?.policy ?? null;
  const canEditLoadedPolicy =
    canMutatePolicy && policyMatchesInput && draft !== null && loadedPolicy !== null;

  return (
    <section
      className="connector-section"
      id="organization-policy-workspace"
      role="region"
      aria-label="Organization marketplace policy workspace"
    >
      <header className="section-head">
        <div>
          <p className="eyebrow">Policy controls</p>
          <h3>Organization marketplace policy</h3>
          <p>
            Load one organization policy, inspect its current marketplace rules, and apply only
            code-owned templates.
          </p>
        </div>
      </header>
      {!canReadPolicy ? (
        <McpNexusAccessStateCard
          details={[
            { label: 'Required access', value: 'Organization policy reader or operator role' },
            { label: 'Current surface', value: 'Marketplace policy controls' },
          ]}
          eyebrow="Policy controls"
          message="Your Pine Connect account cannot access that organization policy."
          statusLabel="Restricted"
          title="Organization policy access required"
        />
      ) : (
        <>
          {canMutatePolicy ? null : (
            <p className="pc-card-description">
              Read-only admins can inspect policies but cannot mutate organization rules.
            </p>
          )}
          {error === null ? null : <p className="auth-error">{error}</p>}
          <form className="pc-admin-form" onSubmit={onSubmitOrganizationId}>
            <div className="pc-admin-form-grid">
              <label>
                Organization ID
                <input
                  aria-label="Organization ID"
                  name="organizationId"
                  required
                  value={organizationId}
                  onChange={(event) => onOrganizationIdChange(event.currentTarget.value)}
                />
              </label>
            </div>
            <div className="connector-actions">
              <button className="auth-primary-action" disabled={isSubmitting} type="submit">
                Load organization policy
              </button>
            </div>
          </form>

          <div className="pc-connector-grid" aria-label="Organization policy templates">
            {templates.map((template) => (
              <article className="pc-connector-card pc-admin-card" key={template.key}>
                <div className="pc-card-copy">
                  <h4 className="pc-entity-title">{template.name}</h4>
                  <p className="pc-card-description">{template.summary}</p>
                </div>
                <div className="pc-card-top" aria-label={`${template.name} rules`}>
                  <span className="pc-badge">Default {template.defaultListingAvailability}</span>
                  {formatOptionalRuleList(
                    'Template allowed category',
                    template.allowedCategorySlugs,
                  )}
                  {formatOptionalRuleList(
                    'Template blocked category',
                    template.blockedCategorySlugs,
                  )}
                  {formatOptionalRuleList(
                    'Template allowed provider',
                    template.allowedProviderSlugs,
                  )}
                  {formatOptionalRuleList(
                    'Template blocked provider',
                    template.blockedProviderSlugs,
                  )}
                  {formatOptionalRuleList('Template allowed MCP', template.allowedMcpServerRefs)}
                  {formatOptionalRuleList('Template blocked MCP', template.blockedMcpServerRefs)}
                  {formatOptionalRuleList('Template allowed risk', template.allowedRiskClasses)}
                  {formatOptionalRuleList('Template blocked risk', template.blockedRiskClasses)}
                </div>
                <button
                  className="auth-secondary-action"
                  disabled={
                    !canMutatePolicy ||
                    !policyMatchesInput ||
                    currentPolicy === null ||
                    isSubmitting
                  }
                  type="button"
                  onClick={() => onApplyTemplate(template)}
                >
                  Apply {template.name} to organization
                </button>
              </article>
            ))}
          </div>

          {currentPolicy === null ? (
            <p className="pc-card-description">
              Load an organization policy to review current rules.
            </p>
          ) : (
            <article
              className="pc-card-section"
              aria-label={`Organization policy for ${currentPolicy.organization.displayName}`}
            >
              <div className="section-head">
                <div>
                  <p className="eyebrow">{currentPolicy.organization.slug}</p>
                  <h3>{currentPolicy.organization.displayName}</h3>
                  <p>{loadedPolicy?.safeSummary ?? 'No active organization policy summary.'}</p>
                </div>
              </div>
              {loadedPolicy === null ? (
                <p className="pc-card-description">
                  No active policy is stored for this organization.
                </p>
              ) : (
                <>
                  <div className="pc-card-top" aria-label="Current organization policy rules">
                    <span className="pc-badge pc-badge-success">Status {loadedPolicy.status}</span>
                    <span className="pc-badge">Environment {currentPolicy.environment}</span>
                    <span className="pc-badge">
                      Default {loadedPolicy.defaultListingAvailability}
                    </span>
                    {loadedPolicy.templateKey === null ? null : (
                      <span className="pc-badge">
                        Template {formatTemplateKey(loadedPolicy.templateKey)}
                      </span>
                    )}
                    {formatRuleList('Allowed category', loadedPolicy.allowedCategorySlugs)}
                    {formatRuleList('Blocked category', loadedPolicy.blockedCategorySlugs)}
                    {formatRuleList('Allowed provider', loadedPolicy.allowedProviderSlugs)}
                    {formatRuleList('Blocked provider', loadedPolicy.blockedProviderSlugs)}
                    {formatRuleList('Allowed MCP', loadedPolicy.allowedMcpServerRefs)}
                    {formatRuleList('Blocked MCP', loadedPolicy.blockedMcpServerRefs)}
                    {formatRuleList('Allowed risk', loadedPolicy.allowedRiskClasses)}
                    {formatRuleList('Blocked risk', loadedPolicy.blockedRiskClasses)}
                  </div>
                  {draft === null || !canMutatePolicy ? null : (
                    <fieldset
                      className="pc-admin-form-grid"
                      disabled={!canEditLoadedPolicy || isSubmitting}
                    >
                      <label>
                        Default listing availability
                        <select
                          aria-label="Default listing availability"
                          value={draft.defaultListingAvailability}
                          onChange={(event) =>
                            onPolicyDraftChange({
                              ...draft,
                              defaultListingAvailability:
                                event.currentTarget.value === 'block' ? 'block' : 'allow',
                            })
                          }
                        >
                          <option value="allow">Allow unless blocked</option>
                          <option value="block">Block unless allowed</option>
                        </select>
                      </label>
                      <label>
                        Policy summary
                        <textarea
                          aria-label="Policy summary"
                          value={draft.safeSummary ?? ''}
                          onChange={(event) =>
                            onPolicyDraftChange({
                              ...draft,
                              safeSummary: nullableText(event.currentTarget.value),
                            })
                          }
                        />
                      </label>
                      <OrganizationPolicyListField
                        label="Allowed category slugs"
                        values={draft.allowedCategorySlugs}
                        onChange={(values) =>
                          onPolicyDraftChange({ ...draft, allowedCategorySlugs: values })
                        }
                      />
                      <OrganizationPolicyListField
                        label="Blocked category slugs"
                        values={draft.blockedCategorySlugs}
                        onChange={(values) =>
                          onPolicyDraftChange({ ...draft, blockedCategorySlugs: values })
                        }
                      />
                      <OrganizationPolicyListField
                        label="Allowed provider slugs"
                        values={draft.allowedProviderSlugs}
                        onChange={(values) =>
                          onPolicyDraftChange({ ...draft, allowedProviderSlugs: values })
                        }
                      />
                      <OrganizationPolicyListField
                        label="Blocked provider slugs"
                        values={draft.blockedProviderSlugs}
                        onChange={(values) =>
                          onPolicyDraftChange({ ...draft, blockedProviderSlugs: values })
                        }
                      />
                      <OrganizationPolicyListField
                        label="Allowed MCP server refs"
                        values={draft.allowedMcpServerRefs}
                        onChange={(values) =>
                          onPolicyDraftChange({ ...draft, allowedMcpServerRefs: values })
                        }
                      />
                      <OrganizationPolicyListField
                        label="Blocked MCP server refs"
                        values={draft.blockedMcpServerRefs}
                        onChange={(values) =>
                          onPolicyDraftChange({ ...draft, blockedMcpServerRefs: values })
                        }
                      />
                      <OrganizationPolicyListField
                        label="Allowed risk classes"
                        values={draft.allowedRiskClasses}
                        onChange={(values) =>
                          onPolicyDraftChange({
                            ...draft,
                            allowedRiskClasses: parsePolicyRiskClassList(values),
                          })
                        }
                      />
                      <OrganizationPolicyListField
                        label="Blocked risk classes"
                        values={draft.blockedRiskClasses}
                        onChange={(values) =>
                          onPolicyDraftChange({
                            ...draft,
                            blockedRiskClasses: parsePolicyRiskClassList(values),
                          })
                        }
                      />
                    </fieldset>
                  )}
                  <div className="connector-actions">
                    <button
                      className="auth-primary-action"
                      disabled={!canEditLoadedPolicy || isSubmitting}
                      type="button"
                      onClick={onSavePolicy}
                    >
                      Save organization policy
                    </button>
                  </div>
                </>
              )}
            </article>
          )}
        </>
      )}
    </section>
  );
}

function formatOptionalRuleList(label: string, values: readonly string[] | undefined): ReactNode {
  if (values === undefined) return null;

  return formatRuleList(label, values);
}

function formatRuleList(label: string, values: readonly string[]): ReactNode {
  if (values.length === 0) return null;

  return (
    <span className="pc-badge">
      {label}: {values.map(formatTemplateKey).join(', ')}
    </span>
  );
}

function formatTemplateKey(value: string): string {
  return value.replaceAll('_', ' ');
}

function OrganizationPolicyListField({
  label,
  values,
  onChange,
}: {
  readonly label: string;
  readonly values: readonly string[] | undefined;
  readonly onChange: (values: readonly string[]) => void;
}) {
  return (
    <label>
      {label}
      <textarea
        aria-label={label}
        value={formatPolicyListInput(values)}
        onChange={(event) => onChange(parsePolicyListInput(event.currentTarget.value))}
      />
    </label>
  );
}

function formatPolicyListInput(values: readonly string[] | undefined): string {
  return (values ?? []).join('\n');
}

function parsePolicyListInput(value: string): readonly string[] {
  const seen = new Set<string>();
  return value
    .split(/[\n,]/u)
    .map((item) => item.trim())
    .filter((item) => {
      if (item.length === 0 || seen.has(item)) return false;
      seen.add(item);
      return true;
    });
}

function parsePolicyRiskClassList(
  values: readonly string[],
): NonNullable<AdminOrganizationMarketplacePolicyUpdateInput['allowedRiskClasses']> {
  return values.filter(isOrganizationPolicyRiskClass);
}

function isOrganizationPolicyRiskClass(
  value: string,
): value is NonNullable<
  AdminOrganizationMarketplacePolicyUpdateInput['allowedRiskClasses']
>[number] {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'restricted';
}

function SubmissionReviewWorkflowSection({
  canMutateRegistry,
  canViewSecurity,
  detailError,
  detailsByResource,
  error,
  isSubmitting,
  reviews,
  onAddComment,
  onDecision,
  onMarkSecurityPassed,
}: {
  readonly canMutateRegistry: boolean;
  readonly canViewSecurity: boolean;
  readonly detailError: string | null;
  readonly detailsByResource: ReadonlyMap<string, AdminSubmissionReviewDetail>;
  readonly error: string | null;
  readonly isSubmitting: boolean;
  readonly reviews: readonly AdminSubmissionReviewQueueItem[];
  readonly onAddComment: (
    review: AdminSubmissionReviewQueueItem,
    visibility: 'internal' | 'developer_visible',
  ) => void;
  readonly onDecision: (
    review: AdminSubmissionReviewQueueItem,
    decision: 'approve' | 'reject' | 'request_changes',
  ) => void;
  readonly onMarkSecurityPassed: (review: AdminSubmissionReviewQueueItem) => void;
}) {
  return (
    <section
      className="connector-section"
      id="submission-reviews"
      role="region"
      aria-label="Unified submission review queue"
    >
      <header className="section-head">
        <div>
          <p className="eyebrow">Review workflow</p>
          <h3>Submission review workflow</h3>
          <p>Review provider and MCP server submissions through one checklist-backed workflow.</p>
        </div>
      </header>
      {error === null ? null : <p className="auth-error">{error}</p>}
      {detailError === null ? null : <p className="auth-error">{detailError}</p>}
      {canMutateRegistry ? null : (
        <p className="pc-card-description">
          Read-only admins can review workflow status but cannot change decisions.
        </p>
      )}
      {reviews.length === 0 ? (
        <p className="pc-card-description">No submission reviews are waiting for review.</p>
      ) : (
        <div className="pc-connector-grid">
          {reviews.map((review) => {
            const detail = detailsByResource.get(
              getReviewResourceKey(review.resourceType, review.resourceId),
            );
            const checklist = detail?.checklist ?? null;
            const securityReviewRequired =
              review.securityReviewStatus === 'required' ||
              checklist?.securityReviewStatus === 'required' ||
              checklist?.riskReviewStatus === 'required' ||
              checklist?.productionGateStatus === 'required';
            const approveDisabled = isSubmitting || (securityReviewRequired && !canViewSecurity);

            return (
              <article
                className="pc-connector-card pc-admin-card"
                key={getReviewResourceKey(review.resourceType, review.resourceId)}
              >
                <div className="pc-card-top pc-card-top-between">
                  <div className="pc-card-copy">
                    <h4 className="pc-entity-title">{review.title}</h4>
                    <p className="pc-card-description">
                      {review.providerSlug} / {formatReviewResourceType(review.resourceType)}
                    </p>
                  </div>
                  <span className={getSubmissionWorkflowStatusClassName(review.status)}>
                    {formatStatus(review.status)}
                  </span>
                </div>
                <div className="pc-card-top" aria-label={`${review.title} review status`}>
                  <span className="pc-badge">Risk: {review.riskSummary}</span>
                  <span className="pc-badge">Validation: {review.validationStatus}</span>
                  <span className="pc-badge">
                    Tool preview: {detail?.toolPreviewSummary.status ?? review.toolPreviewStatus}
                  </span>
                  <span className="pc-badge">Security: {review.securityReviewStatus}</span>
                  <span className="pc-badge">
                    Last activity: {formatTimestamp(review.lastActivityAt)}
                  </span>
                </div>
                {checklist?.safeSummary === undefined || checklist.safeSummary === null ? null : (
                  <p className="pc-card-description">{checklist.safeSummary}</p>
                )}
                {checklist === null ? null : (
                  <div className="pc-card-top" aria-label={`${review.title} checklist gates`}>
                    <span className="pc-badge">
                      Security gate: {checklist.securityReviewStatus}
                    </span>
                    <span className="pc-badge">
                      Validation gate: {checklist.validationReviewStatus}
                    </span>
                    <span className="pc-badge">
                      Tool preview gate: {checklist.toolPreviewReviewStatus}
                    </span>
                    <span className="pc-badge">Risk gate: {checklist.riskReviewStatus}</span>
                    <span className="pc-badge">
                      Production gate: {checklist.productionGateStatus}
                    </span>
                  </div>
                )}
                {detail === undefined || detail.events.length === 0 ? (
                  <p className="pc-card-description">No review events recorded yet.</p>
                ) : (
                  <section className="pc-card-stack" aria-label={`${review.title} review events`}>
                    <p className="eyebrow">Review events</p>
                    {detail.events.map((event) => (
                      <div className="pc-inline-detail" key={event.id}>
                        <div className="pc-card-top pc-card-top-between">
                          <div className="pc-card-copy">
                            <strong>{event.eventType}</strong>
                            <span>{formatTimestamp(event.createdAt)}</span>
                          </div>
                          <span className="pc-badge">{event.visibility}</span>
                        </div>
                        {event.safeMessage === null ? null : <span>{event.safeMessage}</span>}
                        {event.safeReasonCode === null ? null : <span>{event.safeReasonCode}</span>}
                        {formatReviewMetadata(event.metadata).map((entry) => (
                          <span key={entry}>{entry}</span>
                        ))}
                      </div>
                    ))}
                  </section>
                )}
                {canMutateRegistry ? (
                  <div className="connector-actions">
                    <button
                      className="auth-primary-action"
                      disabled={approveDisabled}
                      type="button"
                      onClick={() => onDecision(review, 'approve')}
                    >
                      Approve {review.title} review
                    </button>
                    <button
                      className="auth-secondary-action"
                      disabled={isSubmitting}
                      type="button"
                      onClick={() => onDecision(review, 'request_changes')}
                    >
                      Request changes for {review.title} review
                    </button>
                    <button
                      className="auth-secondary-action"
                      disabled={isSubmitting}
                      type="button"
                      onClick={() => onDecision(review, 'reject')}
                    >
                      Reject {review.title} review
                    </button>
                    <button
                      className="auth-secondary-action"
                      disabled={isSubmitting}
                      type="button"
                      onClick={() => onAddComment(review, 'internal')}
                    >
                      Add internal comment for {review.title}
                    </button>
                    <button
                      className="auth-secondary-action"
                      disabled={isSubmitting}
                      type="button"
                      onClick={() => onAddComment(review, 'developer_visible')}
                    >
                      Add developer-visible comment for {review.title}
                    </button>
                    {securityReviewRequired && canViewSecurity ? (
                      <button
                        className="auth-secondary-action"
                        disabled={isSubmitting}
                        type="button"
                        onClick={() => onMarkSecurityPassed(review)}
                      >
                        Mark security passed for {review.title}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ProviderSubmissionReviewQueue({
  canMutateRegistry,
  error,
  isSubmitting,
  submissions,
  onReview,
}: {
  readonly canMutateRegistry: boolean;
  readonly error: string | null;
  readonly isSubmitting: boolean;
  readonly submissions: readonly AdminProviderSubmission[];
  readonly onReview: (
    submission: AdminProviderSubmission,
    decision: 'approve' | 'reject' | 'request_changes',
  ) => void;
}) {
  const reviewableSubmissions = submissions.filter((submission) =>
    ['submitted', 'changes_requested'].includes(submission.status),
  );

  return (
    <section
      className="connector-section"
      id="provider-submissions"
      role="region"
      aria-label="Provider submission review queue"
    >
      <header className="section-head">
        <div>
          <p className="eyebrow">Provider onboarding</p>
          <h3>Provider submissions</h3>
          <p>Review provider company profile drafts before registry metadata is updated.</p>
        </div>
      </header>
      {error === null ? null : <p className="auth-error">{error}</p>}
      {canMutateRegistry ? null : (
        <p className="pc-card-description">
          Read-only admins can review provider submissions but cannot apply decisions.
        </p>
      )}
      {reviewableSubmissions.length === 0 ? (
        <p className="pc-card-description">No provider submissions are waiting for review.</p>
      ) : (
        <div className="pc-connector-grid">
          {reviewableSubmissions.map((submission) => (
            <article className="pc-connector-card pc-admin-card" key={submission.id}>
              <div className="pc-card-top pc-card-top-between">
                <div className="pc-card-copy">
                  <h4 className="pc-entity-title">{submission.providerDisplayName}</h4>
                  <p className="pc-card-description">
                    {submission.providerSlug} submitted{' '}
                    {formatNullableTimestamp(submission.submittedAt)}
                  </p>
                </div>
                <span className={getSubmissionStatusClassName(submission.status)}>
                  {formatStatus(submission.status)}
                </span>
              </div>
              <p className="pc-card-description">
                {submission.description ?? 'No provider description supplied.'}
              </p>
              <div
                className="pc-card-top"
                aria-label={`${submission.providerDisplayName} submission details`}
              >
                <span className="pc-badge">{submission.supportEmail}</span>
                {submission.categorySlug === null ? null : (
                  <span className="pc-badge">{submission.categorySlug}</span>
                )}
                {submission.businessWebsiteUrl === null ? null : (
                  <span className="pc-badge">business website</span>
                )}
                {submission.documentationUrl === null ? null : (
                  <span className="pc-badge">documentation</span>
                )}
              </div>
              {submission.reviewComment === null ? null : (
                <p className="pc-card-description">Review note: {submission.reviewComment}</p>
              )}
              {canMutateRegistry ? (
                <div className="connector-actions">
                  <button
                    className="auth-primary-action"
                    disabled={isSubmitting}
                    type="button"
                    onClick={() => onReview(submission, 'approve')}
                  >
                    Approve submission
                  </button>
                  <button
                    className="auth-secondary-action"
                    disabled={isSubmitting}
                    type="button"
                    onClick={() => onReview(submission, 'request_changes')}
                  >
                    Request changes
                  </button>
                  <button
                    className="auth-secondary-action"
                    disabled={isSubmitting}
                    type="button"
                    onClick={() => onReview(submission, 'reject')}
                  >
                    Reject submission
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function McpServerSubmissionReviewQueue({
  canMutateRegistry,
  canViewSecurity,
  error,
  isSubmitting,
  submissions,
  toolPreviewError,
  toolPreviewRunsBySubmissionId,
  validationError,
  validationRunsBySubmissionId,
  onImportToolPreview,
  onReview,
}: {
  readonly canMutateRegistry: boolean;
  readonly canViewSecurity: boolean;
  readonly error: string | null;
  readonly isSubmitting: boolean;
  readonly submissions: readonly AdminMcpServerSubmission[];
  readonly toolPreviewError: string | null;
  readonly toolPreviewRunsBySubmissionId: ReadonlyMap<string, readonly AdminMcpToolPreviewRun[]>;
  readonly validationError: string | null;
  readonly validationRunsBySubmissionId: ReadonlyMap<
    string,
    readonly AdminMcpEndpointValidationRun[]
  >;
  readonly onImportToolPreview: (previewRun: AdminMcpToolPreviewRun) => void;
  readonly onReview: (
    submission: AdminMcpServerSubmission,
    decision: 'approve' | 'reject' | 'request_changes',
    validationOverrideReason?: string,
  ) => void;
}) {
  const [overrideReasons, setOverrideReasons] = useState<Record<string, string>>({});
  const reviewableSubmissions = submissions.filter((submission) =>
    ['submitted', 'changes_requested'].includes(submission.status),
  );

  return (
    <section
      className="connector-section"
      id="mcp-server-submissions"
      role="region"
      aria-label="MCP server submission review queue"
    >
      <header className="section-head">
        <div>
          <p className="eyebrow">MCP server onboarding</p>
          <h3>MCP server submissions</h3>
          <p>Review MCP server endpoint drafts before they are promoted into the registry.</p>
        </div>
      </header>
      {error === null ? null : <p className="auth-error">{error}</p>}
      {validationError === null ? null : <p className="auth-error">{validationError}</p>}
      {toolPreviewError === null ? null : <p className="auth-error">{toolPreviewError}</p>}
      {canMutateRegistry ? null : (
        <p className="pc-card-description">
          Read-only admins can review MCP server submissions but cannot apply decisions.
        </p>
      )}
      {reviewableSubmissions.length === 0 ? (
        <p className="pc-card-description">No MCP server submissions are waiting for review.</p>
      ) : (
        <div className="pc-connector-grid">
          {reviewableSubmissions.map((submission) => {
            const validationRuns = validationRunsBySubmissionId.get(submission.id) ?? [];
            const toolPreviewRuns = toolPreviewRunsBySubmissionId.get(submission.id) ?? [];
            const validationPassed = hasPassedValidationForEveryEndpoint(
              submission,
              validationRuns,
            );
            const overrideReason = overrideReasons[submission.id]?.trim() ?? '';
            const canOverrideValidation = canViewSecurity && !validationPassed;
            const approveDisabled =
              isSubmitting ||
              (!validationPassed && (!canOverrideValidation || overrideReason.length === 0));

            return (
              <article className="pc-connector-card pc-admin-card" key={submission.id}>
                <div className="pc-card-top pc-card-top-between">
                  <div className="pc-card-copy">
                    <h4 className="pc-entity-title">{submission.mcpServerDisplayName}</h4>
                    <p className="pc-card-description">
                      {submission.providerSlug} / {submission.mcpServerSlug} submitted{' '}
                      {formatNullableTimestamp(submission.submittedAt)}
                    </p>
                  </div>
                  <span className={getSubmissionStatusClassName(submission.status)}>
                    {formatStatus(submission.status)}
                  </span>
                </div>
                <p className="pc-card-description">
                  {submission.description ?? 'No MCP server description supplied.'}
                </p>
                <div
                  className="pc-card-top"
                  aria-label={`${submission.mcpServerDisplayName} submission details`}
                >
                  <span className="pc-badge">{submission.authBoundary}</span>
                  {submission.categorySlug === null ? null : (
                    <span className="pc-badge">{submission.categorySlug}</span>
                  )}
                  <span className="pc-badge">{submission.endpoints.length} endpoint drafts</span>
                </div>
                <div aria-label={`${submission.mcpServerDisplayName} endpoint drafts`}>
                  <p className="eyebrow">Endpoint drafts</p>
                  <div className="pc-card-top">
                    {submission.endpoints.map((endpoint) => (
                      <div className="pc-stat-card" key={endpoint.environment}>
                        <span>{endpoint.environment}</span>
                        <strong>{endpoint.endpointHost}</strong>
                        <span>{endpoint.endpointPath}</span>
                        <span>{endpoint.transport}</span>
                        <span>{endpoint.authType}</span>
                        <span>{submission.authBoundary}</span>
                        <span>
                          {endpoint.hasAuthConfigRef ? 'auth config masked' : 'no auth config'}
                        </span>
                        <span>
                          {endpoint.hasAuthMetadata ? 'auth metadata masked' : 'no auth metadata'}
                        </span>
                        <span>{endpoint.hasAuthSecret ? 'secret present' : 'no secret'}</span>
                        <span className={getStatusClassName(endpoint.status)}>
                          {formatStatus(endpoint.status)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <section
                  className="pc-card-stack"
                  aria-label={`${submission.mcpServerDisplayName} validation evidence`}
                >
                  <p className="eyebrow">Validation evidence</p>
                  {submission.endpoints.map((endpoint) => {
                    const latestRun = getLatestAdminValidationRun(validationRuns, endpoint.id);
                    return (
                      <div className="pc-inline-detail" key={endpoint.id}>
                        <strong>
                          {endpoint.environment} {endpoint.endpointHost}
                          {endpoint.endpointPath}
                        </strong>
                        {latestRun === undefined ? (
                          <span>No validation evidence has been recorded yet.</span>
                        ) : (
                          <>
                            <span className={getValidationStatusClassName(latestRun.status)}>
                              {latestRun.status}
                            </span>
                            <span>
                              {latestRun.safeFailureMessage ??
                                latestRun.safeSummary ??
                                'Validation evidence has no summary.'}
                            </span>
                            <span>
                              {latestRun.checks.length} validation check
                              {latestRun.checks.length === 1 ? '' : 's'}
                            </span>
                            {latestRun.checks.map((check) => (
                              <span className="pc-inline-detail" key={check.id}>
                                <strong>{check.checkType}</strong>
                                <span>{check.status}</span>
                                {check.safeMessage === null ? null : (
                                  <span>{check.safeMessage}</span>
                                )}
                              </span>
                            ))}
                          </>
                        )}
                      </div>
                    );
                  })}
                </section>
                <McpToolPreviewEvidenceSection
                  canImport={canMutateRegistry}
                  isSubmitting={isSubmitting}
                  previewRuns={toolPreviewRuns}
                  submissionDisplayName={submission.mcpServerDisplayName}
                  onImport={onImportToolPreview}
                />
                {validationPassed ? null : (
                  <p className="pc-card-description">Validation must pass before approval.</p>
                )}
                {canOverrideValidation ? (
                  <label className="pc-field">
                    <span>Validation override reason</span>
                    <textarea
                      value={overrideReasons[submission.id] ?? ''}
                      onChange={(event) =>
                        setOverrideReasons((current) => ({
                          ...current,
                          [submission.id]: event.currentTarget.value,
                        }))
                      }
                      rows={3}
                    />
                  </label>
                ) : null}
                {submission.reviewComment === null ? null : (
                  <p className="pc-card-description">Review note: {submission.reviewComment}</p>
                )}
                {canMutateRegistry ? (
                  <div className="connector-actions">
                    <button
                      className="auth-primary-action"
                      disabled={approveDisabled}
                      type="button"
                      onClick={() =>
                        onReview(
                          submission,
                          'approve',
                          canOverrideValidation ? overrideReason : undefined,
                        )
                      }
                    >
                      Approve MCP server submission
                    </button>
                    <button
                      className="auth-secondary-action"
                      disabled={isSubmitting}
                      type="button"
                      onClick={() => onReview(submission, 'request_changes')}
                    >
                      Request MCP server changes
                    </button>
                    <button
                      className="auth-secondary-action"
                      disabled={isSubmitting}
                      type="button"
                      onClick={() => onReview(submission, 'reject')}
                    >
                      Reject MCP server submission
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function McpToolPreviewEvidenceSection({
  canImport,
  isSubmitting,
  previewRuns,
  submissionDisplayName,
  onImport,
}: {
  readonly canImport: boolean;
  readonly isSubmitting: boolean;
  readonly previewRuns: readonly AdminMcpToolPreviewRun[];
  readonly submissionDisplayName: string;
  readonly onImport: (previewRun: AdminMcpToolPreviewRun) => void;
}) {
  return (
    <section
      className="pc-card-stack"
      role="region"
      aria-label={`${submissionDisplayName} tool preview evidence`}
    >
      <p className="eyebrow">Tool preview evidence</p>
      <p className="pc-card-description">
        Preview suggestions are advisory; import creates admin review records without enabling
        runtime tools.
      </p>
      {canImport ? null : (
        <p className="pc-card-description">
          Read-only admins can review preview evidence but cannot import it.
        </p>
      )}
      {previewRuns.length === 0 ? (
        <p className="pc-card-description">No MCP tool preview evidence has been recorded yet.</p>
      ) : (
        previewRuns.map((run) => (
          <div className="pc-inline-detail" key={run.id}>
            <div className="pc-card-top pc-card-top-between">
              <div className="pc-card-copy">
                <strong>
                  {run.environment} preview, {run.toolCount} tool
                  {run.toolCount === 1 ? '' : 's'}
                </strong>
                <span>{formatTimestamp(run.createdAt)}</span>
              </div>
              <span className={getPreviewStatusClassName(run)}>
                {run.importedAt === null ? formatStatus(run.status) : 'Imported into tool review'}
              </span>
            </div>
            {run.safeFailureMessage === null ? null : (
              <p className="pc-card-description">{run.safeFailureMessage}</p>
            )}
            {run.items.length === 0 ? (
              <p className="pc-card-description">No sanitized preview items were returned.</p>
            ) : (
              <div className="pc-card-top">
                {run.items.map((item) => (
                  <article className="pc-stat-card" key={item.id}>
                    <h4 className="pc-entity-title">{item.displayName}</h4>
                    <span>{item.nativeName}</span>
                    <span>{item.wireName}</span>
                    {item.description === null ? null : <span>{item.description}</span>}
                    <span className={getMaskingStatusClassName(item.maskingStatus)}>
                      {item.maskingStatus}
                    </span>
                    <span>{item.schemaFingerprint}</span>
                    <span>{formatSchemaSummary(item.inputSchema, 'input')}</span>
                    <span>{formatSchemaSummary(item.outputSchema, 'output')}</span>
                    {item.safeWarnings.map((warning) => (
                      <span key={warning}>{warning}</span>
                    ))}
                    {item.suggestion === null ? null : (
                      <div className="pc-inline-detail">
                        <strong>Advisory suggestion</strong>
                        {item.suggestion.suggestedDisplayName === null ? null : (
                          <span>{item.suggestion.suggestedDisplayName}</span>
                        )}
                        {item.suggestion.suggestedDescription === null ? null : (
                          <span>{item.suggestion.suggestedDescription}</span>
                        )}
                        {item.suggestion.suggestedCategorySlug === null ? null : (
                          <span>{item.suggestion.suggestedCategorySlug}</span>
                        )}
                        {item.suggestion.suggestedRiskLevel === null ? null : (
                          <span>
                            {formatStatus(item.suggestion.suggestedRiskLevel)} risk suggestion
                          </span>
                        )}
                        {item.suggestion.suggestedDefaultPermission === null ? null : (
                          <span>
                            {formatStatus(item.suggestion.suggestedDefaultPermission)} default
                            permission
                          </span>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
            {canImport && run.status === 'completed' && run.importedAt === null ? (
              <button
                className="auth-primary-action"
                disabled={isSubmitting}
                type="button"
                onClick={() => onImport(run)}
              >
                Import preview into tool review
              </button>
            ) : null}
          </div>
        ))
      )}
    </section>
  );
}

function MarketplaceListingReviewSection({
  canMutateRegistry,
  canMutateSecurityBadges,
  canViewSecurity,
  detailError,
  detailsById,
  badgesByListingId,
  error,
  isSubmitting,
  listings,
  onGrantBadge,
  onPublish,
  onReview,
  onRevokeBadge,
  onUnpublish,
}: {
  readonly canMutateRegistry: boolean;
  readonly canMutateSecurityBadges: boolean;
  readonly canViewSecurity: boolean;
  readonly detailError: string | null;
  readonly detailsById: ReadonlyMap<string, AdminMarketplaceListingDetailResponse>;
  readonly badgesByListingId: ReadonlyMap<string, AdminMarketplaceVerificationBadgeList>;
  readonly error: string | null;
  readonly isSubmitting: boolean;
  readonly listings: readonly AdminMarketplaceListing[];
  readonly onGrantBadge: (
    listing: AdminMarketplaceListing,
    badge: AdminMarketplaceVerificationBadgeCatalogEntry,
  ) => void;
  readonly onPublish: (listing: AdminMarketplaceListing) => void;
  readonly onReview: (
    listing: AdminMarketplaceListing,
    decision: 'approve' | 'request_changes' | 'reject',
  ) => void;
  readonly onRevokeBadge: (
    listing: AdminMarketplaceListing,
    badge: AdminMarketplaceVerificationBadge,
  ) => void;
  readonly onUnpublish: (listing: AdminMarketplaceListing) => void;
}) {
  const listingGroups = getMarketplaceListingReviewGroups(listings);

  return (
    <section
      className="connector-section"
      id="marketplace-listings"
      role="region"
      aria-label="Marketplace listing review queue"
    >
      <header className="section-head">
        <div>
          <p className="eyebrow">Marketplace review</p>
          <h3>Marketplace listing review queue</h3>
          <p>Review submitted listing copy and publish only eligible approved listings.</p>
        </div>
      </header>
      {error === null ? null : <p className="auth-error">{error}</p>}
      {detailError === null ? null : <p className="auth-error">{detailError}</p>}
      {canMutateRegistry ? null : (
        <p className="pc-card-description">
          Admins without registry mutation access can only publish eligible security-gated listings
          when they have security visibility.
        </p>
      )}
      {listings.length === 0 ? (
        <p className="pc-card-description">No marketplace listings are waiting for review.</p>
      ) : (
        <div className="pc-card-stack">
          {listingGroups.map((group) => (
            <section
              aria-label={`${group.label} marketplace listings`}
              className="pc-card-stack"
              key={group.label}
            >
              <h4>
                {group.label} ({group.listings.length})
              </h4>
              {group.listings.length === 0 ? (
                <p className="pc-card-description">No listings in this status group.</p>
              ) : (
                <div className="pc-connector-grid">
                  {group.listings.map((listing) => (
                    <MarketplaceListingReviewCard
                      canMutateRegistry={canMutateRegistry}
                      canMutateSecurityBadges={canMutateSecurityBadges}
                      canViewSecurity={canViewSecurity}
                      badges={badgesByListingId.get(listing.id) ?? { badges: [], catalog: [] }}
                      detail={detailsById.get(listing.id) ?? null}
                      isSubmitting={isSubmitting}
                      key={listing.id}
                      listing={listing}
                      onGrantBadge={onGrantBadge}
                      onPublish={onPublish}
                      onReview={onReview}
                      onRevokeBadge={onRevokeBadge}
                      onUnpublish={onUnpublish}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

function MarketplaceListingReviewCard({
  badges,
  canMutateRegistry,
  canMutateSecurityBadges,
  canViewSecurity,
  detail,
  isSubmitting,
  listing,
  onGrantBadge,
  onPublish,
  onReview,
  onRevokeBadge,
  onUnpublish,
}: {
  readonly badges: AdminMarketplaceVerificationBadgeList;
  readonly canMutateRegistry: boolean;
  readonly canMutateSecurityBadges: boolean;
  readonly canViewSecurity: boolean;
  readonly detail: AdminMarketplaceListingDetailResponse | null;
  readonly isSubmitting: boolean;
  readonly listing: AdminMarketplaceListing;
  readonly onGrantBadge: (
    listing: AdminMarketplaceListing,
    badge: AdminMarketplaceVerificationBadgeCatalogEntry,
  ) => void;
  readonly onPublish: (listing: AdminMarketplaceListing) => void;
  readonly onReview: (
    listing: AdminMarketplaceListing,
    decision: 'approve' | 'request_changes' | 'reject',
  ) => void;
  readonly onRevokeBadge: (
    listing: AdminMarketplaceListing,
    badge: AdminMarketplaceVerificationBadge,
  ) => void;
  readonly onUnpublish: (listing: AdminMarketplaceListing) => void;
}) {
  const detailListing = detail?.listing ?? listing;
  const eligibility = detail?.publishEligibility ?? null;
  const canRenderPublish = listing.status === 'approved' || listing.status === 'unpublished';
  const securityRequired =
    detailListing.securityReviewRequired || eligibility?.requiresSecurityAdmin === true;
  const canPublishMarketplaceListing = canMutateRegistry || (canViewSecurity && securityRequired);
  const canRenderPublishAction = canRenderPublish && canPublishMarketplaceListing;
  const publishDisabled = isSubmitting || eligibility?.eligible !== true;
  const safeLinks = [
    detailListing.documentationUrl,
    detailListing.supportUrl,
    detailListing.termsUrl,
    detailListing.privacyUrl,
  ].filter((value): value is string => value !== null);
  const assetRefs = [detailListing.logoAssetRef, ...detailListing.screenshotAssetRefs].filter(
    (value): value is string => value !== null,
  );

  return (
    <article className="pc-connector-card pc-admin-card">
      <div className="pc-card-top pc-card-top-between">
        <div className="pc-card-copy">
          <h4 className="pc-entity-title">{detailListing.title}</h4>
          <p className="pc-card-description">
            {detailListing.providerSlug} / {detailListing.mcpServerSlug}
          </p>
        </div>
        <span className={getMarketplaceListingStatusClassName(listing.status)}>
          {formatStatus(listing.status)}
        </span>
      </div>
      <p className="pc-card-description">{detailListing.shortDescription}</p>
      <p className="pc-card-description">{detailListing.longDescription}</p>
      <div className="pc-card-top" aria-label={`${detailListing.title} marketplace metadata`}>
        {detailListing.categorySlugs.map((category) => (
          <span className="pc-badge" key={category}>
            {category}
          </span>
        ))}
        {detailListing.targetEnvironments.map((environment) => (
          <span className="pc-badge" key={environment}>
            {environment}
          </span>
        ))}
        {securityRequired ? (
          <span className="pc-badge pc-badge-warning">Security admin required</span>
        ) : null}
        {eligibility === null ? null : (
          <span
            className={
              eligibility.eligible ? 'pc-badge pc-badge-success' : 'pc-badge pc-badge-warning'
            }
          >
            {eligibility.eligible ? 'Publish eligible' : 'Publish blocked'}
          </span>
        )}
      </div>
      {safeLinks.length === 0 ? null : (
        <div
          className="pc-card-top pc-admin-safe-value-list"
          aria-label={`${detailListing.title} safe listing URLs`}
        >
          {safeLinks.map((url) => (
            <a
              className="pc-admin-safe-value"
              href={url}
              key={url}
              rel="noreferrer"
              target="_blank"
            >
              {url}
            </a>
          ))}
        </div>
      )}
      {assetRefs.length === 0 ? null : (
        <div
          className="pc-card-top pc-admin-safe-value-list"
          aria-label={`${detailListing.title} safe listing assets`}
        >
          {assetRefs.map((assetRef) => (
            <span className="pc-admin-safe-value" key={assetRef}>
              {assetRef}
            </span>
          ))}
        </div>
      )}
      {eligibility === null || eligibility.reasons.length === 0 ? null : (
        <div className="pc-card-top" aria-label={`${detailListing.title} eligibility reasons`}>
          {eligibility.reasons.map((reason) => (
            <span className="pc-badge pc-badge-warning" key={reason}>
              {formatStatus(reason)}
            </span>
          ))}
        </div>
      )}
      {detailListing.reviewSummary === null ? null : (
        <p className="pc-card-description">{detailListing.reviewSummary}</p>
      )}
      {detailListing.changeRequestSummary === null ? null : (
        <p className="pc-card-description">{detailListing.changeRequestSummary}</p>
      )}
      <AdminMarketplaceBadgeControls
        badges={badges}
        canMutateSecurityBadges={canMutateSecurityBadges}
        canMutateStandardBadges={canMutateRegistry || canMutateSecurityBadges}
        isSubmitting={isSubmitting}
        listing={listing}
        onGrantBadge={onGrantBadge}
        onRevokeBadge={onRevokeBadge}
      />
      {canMutateRegistry || canRenderPublishAction ? (
        <div className="connector-actions">
          {listing.status === 'submitted' ? (
            <>
              <button
                className="auth-primary-action"
                disabled={isSubmitting}
                type="button"
                onClick={() => onReview(listing, 'approve')}
              >
                Approve {detailListing.title}
              </button>
              <button
                className="auth-secondary-action"
                disabled={isSubmitting}
                type="button"
                onClick={() => onReview(listing, 'request_changes')}
              >
                Request changes for {detailListing.title}
              </button>
              <button
                className="auth-secondary-action"
                disabled={isSubmitting}
                type="button"
                onClick={() => onReview(listing, 'reject')}
              >
                Reject {detailListing.title}
              </button>
            </>
          ) : null}
          {canRenderPublishAction ? (
            <button
              className="auth-primary-action"
              disabled={publishDisabled}
              type="button"
              onClick={() => onPublish(listing)}
            >
              Publish {detailListing.title}
            </button>
          ) : null}
          {listing.status === 'published' ? (
            <button
              className="auth-secondary-action"
              disabled={isSubmitting}
              type="button"
              onClick={() => onUnpublish(listing)}
            >
              Unpublish {detailListing.title}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function AdminMarketplaceBadgeControls({
  badges,
  canMutateSecurityBadges,
  canMutateStandardBadges,
  isSubmitting,
  listing,
  onGrantBadge,
  onRevokeBadge,
}: {
  readonly badges: AdminMarketplaceVerificationBadgeList;
  readonly canMutateSecurityBadges: boolean;
  readonly canMutateStandardBadges: boolean;
  readonly isSubmitting: boolean;
  readonly listing: AdminMarketplaceListing;
  readonly onGrantBadge: (
    listing: AdminMarketplaceListing,
    badge: AdminMarketplaceVerificationBadgeCatalogEntry,
  ) => void;
  readonly onRevokeBadge: (
    listing: AdminMarketplaceListing,
    badge: AdminMarketplaceVerificationBadge,
  ) => void;
}) {
  const activeBadges = badges.badges.filter((badge) => badge.status === 'active');
  const grantableCatalog = badges.catalog.filter((badge) =>
    isMarketplaceBadgeGrantableForListing(
      listing,
      badge,
      activeBadges,
      canMutateStandardBadges,
      canMutateSecurityBadges,
    ),
  );
  const revokableBadges = activeBadges.filter((badge) =>
    canRevokeMarketplaceBadge(
      badge,
      badges.catalog,
      canMutateStandardBadges,
      canMutateSecurityBadges,
    ),
  );

  if (badges.catalog.length === 0 && activeBadges.length === 0) {
    return null;
  }

  return (
    <div className="pc-card-stack" aria-label={`${listing.title} marketplace verification badges`}>
      <div className="pc-card-top">
        {activeBadges.length === 0 ? (
          <span className="pc-badge">No active badges</span>
        ) : (
          activeBadges.map((badge) => (
            <span className="pc-badge pc-badge-success" key={badge.id}>
              {badge.label} ({badge.environment})
            </span>
          ))
        )}
        {badges.catalog.some((badge) => badge.sensitivity === 'security_sensitive') ? (
          <span className="pc-badge pc-badge-warning">Security-sensitive</span>
        ) : null}
      </div>
      {grantableCatalog.length > 0 || revokableBadges.length > 0 ? (
        <div className="connector-actions">
          {grantableCatalog.map((badge) => (
            <button
              className="auth-secondary-action"
              disabled={isSubmitting}
              key={badge.key}
              type="button"
              onClick={() => onGrantBadge(listing, badge)}
            >
              Grant {badge.label} to {listing.title}
            </button>
          ))}
          {revokableBadges.map((badge) => (
            <button
              className="auth-secondary-action"
              disabled={isSubmitting}
              key={`${badge.id}:revoke`}
              type="button"
              onClick={() => onRevokeBadge(listing, badge)}
            >
              Revoke {badge.label} from {listing.title}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function selectMarketplaceBadgeGrantEnvironment(
  badge: AdminMarketplaceVerificationBadgeCatalogEntry,
  eligibleEnvironments: readonly AdminMarketplaceBadgeEnvironment[],
): AdminMarketplaceBadgeEnvironment | null {
  if (eligibleEnvironments.length === 1) {
    return eligibleEnvironments[0] ?? null;
  }

  const allowed = eligibleEnvironments.join(', ');
  const selected = window.prompt(`Environment for ${badge.label} (${allowed})`);
  if (selected === null) {
    return null;
  }

  const normalized = selected.trim().toLowerCase();
  return eligibleEnvironments.includes(normalized as AdminMarketplaceBadgeEnvironment)
    ? (normalized as AdminMarketplaceBadgeEnvironment)
    : null;
}

function isMarketplaceBadgeGrantableForListing(
  listing: AdminMarketplaceListing,
  badge: AdminMarketplaceVerificationBadgeCatalogEntry,
  activeBadges: readonly AdminMarketplaceVerificationBadge[],
  canMutateStandardBadges: boolean,
  canMutateSecurityBadges: boolean,
): boolean {
  if (badge.sensitivity === 'security_sensitive') {
    if (!canMutateSecurityBadges) {
      return false;
    }
  } else if (!canMutateStandardBadges) {
    return false;
  }

  const eligibleEnvironments = getEligibleMarketplaceBadgeGrantEnvironments(listing, badge);
  if (eligibleEnvironments.length === 0) {
    return false;
  }

  const activeEnvironments = new Set(
    activeBadges
      .filter((activeBadge) => activeBadge.badgeKey === badge.key)
      .map((activeBadge) => activeBadge.environment),
  );

  return eligibleEnvironments.some((environment) => !activeEnvironments.has(environment));
}

function canRevokeMarketplaceBadge(
  badge: AdminMarketplaceVerificationBadge,
  catalog: readonly AdminMarketplaceVerificationBadgeCatalogEntry[],
  canMutateStandardBadges: boolean,
  canMutateSecurityBadges: boolean,
): boolean {
  const catalogEntry = catalog.find((entry) => entry.key === badge.badgeKey);
  if (catalogEntry === undefined) {
    return false;
  }

  return catalogEntry.sensitivity === 'security_sensitive'
    ? canMutateSecurityBadges
    : canMutateStandardBadges;
}

function getEligibleMarketplaceBadgeGrantEnvironments(
  listing: AdminMarketplaceListing,
  badge: AdminMarketplaceVerificationBadgeCatalogEntry,
): readonly AdminMarketplaceBadgeEnvironment[] {
  const listingEnvironments = listing.targetEnvironments.filter(isAdminMarketplaceBadgeEnvironment);
  return badge.allowedEnvironments.filter(
    (environment) =>
      listingEnvironments.includes(environment) &&
      (badge.key !== 'production_ready' || environment === 'prod'),
  );
}

function isAdminMarketplaceBadgeEnvironment(
  value: string,
): value is AdminMarketplaceBadgeEnvironment {
  return value === 'local' || value === 'dev' || value === 'uat' || value === 'prod';
}

function OperationsSummarySection({
  error,
  summary,
}: {
  readonly error: string | null;
  readonly summary: AdminOperationsSummary | null;
}) {
  return (
    <section className="connector-section" id="operations">
      <header className="section-head">
        <div>
          <p className="eyebrow">Operations</p>
          <h3>Operations summary</h3>
          {summary === null ? null : (
            <p>
              {summary.environment} generated {formatTimestamp(summary.generatedAt)}
            </p>
          )}
        </div>
      </header>
      {error === null ? null : <p className="auth-error">{error}</p>}
      {summary === null ? null : (
        <>
          <section className="pc-stat-grid" aria-label="Operations totals">
            <RegistryStat label="Healthy providers" value={summary.totals.healthyProviderCount} />
            <RegistryStat label="Degraded providers" value={summary.totals.degradedProviderCount} />
            <RegistryStat
              label="Unavailable providers"
              value={summary.totals.unavailableProviderCount}
            />
            <RegistryStat label="MCP servers" value={summary.totals.mcpServerCount} />
            <RegistryStat label="Endpoints" value={summary.totals.endpointCount} />
            <RegistryStat label="Tools" value={summary.totals.toolCount} />
          </section>
          <div className="pc-connector-grid" role="region" aria-label="Provider operations summary">
            {summary.providers.map((provider) => (
              <article className="pc-connector-card pc-admin-card" key={provider.providerId}>
                <div className="pc-card-top pc-card-top-between">
                  <div className="pc-card-copy">
                    <h4 className="pc-entity-title">{provider.displayName}</h4>
                    <p className="pc-card-description">{provider.providerSlug}</p>
                  </div>
                  <span className={getOperationsStatusClassName(provider.status)}>
                    {provider.status}
                  </span>
                </div>
                <div className="pc-card-top" aria-label={`${provider.displayName} operations`}>
                  <span className="pc-badge">{provider.mcpServerCount} MCP servers</span>
                  <span className="pc-badge">{provider.endpointCount} endpoints</span>
                  <span className="pc-badge">{provider.toolCount} tools</span>
                  <span className="pc-badge pc-badge-warning">
                    {provider.recentDenyCount} recent denies
                  </span>
                  <span className="pc-badge pc-badge-warning">
                    {provider.recentErrorCount} recent errors
                  </span>
                </div>
                {provider.lastSignal === null ? (
                  <p className="pc-card-description">No recent deny or error signals.</p>
                ) : (
                  <div className="pc-stat-card">
                    <span>Last signal</span>
                    <strong>{provider.lastSignal.eventType}</strong>
                    <span>{provider.lastSignal.decision}</span>
                    <span>{provider.lastSignal.reason}</span>
                    <span>{formatTimestamp(provider.lastSignal.createdAt)}</span>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function AuditEventsSection({
  canViewSecurity,
  error,
  events,
}: {
  readonly canViewSecurity: boolean;
  readonly error: string | null;
  readonly events: readonly AdminMaskedAuditEvent[] | null;
}) {
  return (
    <section className="connector-section" id="audit">
      <header className="section-head">
        <div>
          <p className="eyebrow">Security</p>
          <h3>Audit events</h3>
        </div>
      </header>
      {!canViewSecurity ? (
        <p className="pc-card-description">Security audit access required</p>
      ) : error !== null ? (
        <p className="auth-error">{error}</p>
      ) : events === null || events.length === 0 ? (
        <p className="pc-card-description">No masked audit events returned.</p>
      ) : (
        <div className="pc-connector-grid" role="region" aria-label="Masked audit log">
          {events.map((event) => (
            <article className="pc-connector-card pc-admin-card" key={event.id}>
              <div className="pc-card-top pc-card-top-between">
                <div className="pc-card-copy">
                  <h4 className="pc-entity-title">{event.eventType}</h4>
                  <p className="pc-card-description">{formatTimestamp(event.createdAt)}</p>
                </div>
                <span className={getDecisionClassName(event.decision)}>{event.decision}</span>
              </div>
              <div className="pc-card-top" aria-label={`${event.eventType} audit details`}>
                <span className="pc-badge">{event.environment}</span>
                <span className="pc-badge">{event.targetType}</span>
                {event.actorUserId === null ? null : (
                  <span className="pc-badge">{event.actorUserId}</span>
                )}
                <span className="pc-badge">{event.requestId}</span>
              </div>
              <p className="pc-card-description">{event.reason}</p>
              <div className="pc-stat-card pc-metadata-card">
                <span>Metadata</span>
                <strong>{formatAuditMetadata(event.metadata)}</strong>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function CommercialReadinessSection({
  canGenerateReports,
  canMutateCommercial,
  canReadCommercial,
  error,
  isSubmitting,
  profileForm,
  profiles,
  report,
  reportForm,
  summary,
  onGenerateReport,
  onProfileFormChange,
  onReportFormChange,
  onSaveProfile,
}: {
  readonly canGenerateReports: boolean;
  readonly canMutateCommercial: boolean;
  readonly canReadCommercial: boolean;
  readonly error: string | null;
  readonly isSubmitting: boolean;
  readonly profileForm: CommercialProfileFormState | null;
  readonly profiles: readonly AdminCommercialProfile[];
  readonly report: AdminCommercialUsageReport | null;
  readonly reportForm: CommercialReportFormState | null;
  readonly summary: AdminRegistrySummary;
  readonly onGenerateReport: (event: FormEvent<HTMLFormElement>) => void;
  readonly onProfileFormChange: (form: CommercialProfileFormState) => void;
  readonly onReportFormChange: (form: CommercialReportFormState) => void;
  readonly onSaveProfile: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const defaultProfile = profiles[0] ?? null;
  const resolvedProfileForm =
    profileForm ?? createCommercialProfileForm(defaultProfile, summary.environment);
  const resolvedReportForm =
    reportForm ?? createCommercialReportForm(defaultProfile, summary.environment);

  if (!canReadCommercial) {
    return (
      <section
        aria-label="Commercial readiness workspace"
        className="connector-section"
        id="commercial-readiness"
      >
        <McpNexusAccessStateCard
          actions={[{ href: '/account', label: 'Switch account', variant: 'primary' }]}
          details={[
            { label: 'Required access', value: 'Commercial readiness role' },
            { label: 'Current surface', value: 'Commercial reporting' },
          ]}
          eyebrow="Commercial"
          message="Your Pine Connect account cannot access commercial readiness data."
          statusLabel="Restricted"
          title="Commercial access required"
        />
      </section>
    );
  }

  return (
    <section
      aria-label="Commercial readiness workspace"
      className="connector-section"
      id="commercial-readiness"
    >
      <header className="section-head">
        <div>
          <p className="eyebrow">Commercial</p>
          <h3>Commercial profiles</h3>
          <p>Review safe commercial profile metadata and aggregate usage reports.</p>
        </div>
        <span className="pc-badge">
          {canMutateCommercial ? 'Commercial operator' : 'Read-only commercial view'}
        </span>
      </header>

      {error === null ? null : <p className="auth-error">{error}</p>}

      {profiles.length === 0 ? (
        <p className="muted">No commercial profiles are configured for this environment.</p>
      ) : (
        <div className="pc-card-grid">
          {profiles.map((profile) => (
            <article className="pc-card" key={profile.id}>
              <div className="section-head">
                <div>
                  <p className="eyebrow">{profile.environment}</p>
                  <h4>{profile.planKey}</h4>
                </div>
                <span className={getStatusClassName(profile.commercialStatus)}>
                  {formatStatus(profile.commercialStatus)}
                </span>
              </div>
              <dl className="pc-meta-list">
                <div>
                  <dt>Billing account</dt>
                  <dd>{profile.billingAccountRef ?? 'not configured'}</dd>
                </div>
                <div>
                  <dt>Billing contact</dt>
                  <dd>{profile.billingContactRef ?? 'not configured'}</dd>
                </div>
                <div>
                  <dt>Effective from</dt>
                  <dd>{formatTimestamp(profile.effectiveFrom)}</dd>
                </div>
              </dl>
              {profile.safeNotes === null ? null : <p>{profile.safeNotes}</p>}
            </article>
          ))}
        </div>
      )}

      {canMutateCommercial ? (
        <form className="pc-admin-form" onSubmit={onSaveProfile}>
          <div className="section-head">
            <div>
              <p className="eyebrow">Profile</p>
              <h4>Commercial profile metadata</h4>
            </div>
          </div>
          <div className="pc-admin-form-grid">
            <label>
              Profile provider ID
              <input
                required
                value={resolvedProfileForm.providerId}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    providerId: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Profile environment
              <select
                value={resolvedProfileForm.environment}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    environment: event.currentTarget.value,
                  })
                }
              >
                <option value="local">local</option>
                <option value="dev">dev</option>
                <option value="uat">uat</option>
                <option value="prod">prod</option>
              </select>
            </label>
            <label>
              Plan key
              <select
                value={resolvedProfileForm.planKey}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    planKey: event.currentTarget.value as CommercialProfileFormState['planKey'],
                  })
                }
              >
                <option value="sandbox">Sandbox</option>
                <option value="pilot">Pilot</option>
                <option value="growth">Growth</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </label>
            <label>
              Commercial status
              <select
                value={resolvedProfileForm.commercialStatus}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    commercialStatus: event.currentTarget
                      .value as CommercialProfileFormState['commercialStatus'],
                  })
                }
              >
                <option value="not_configured">Not configured</option>
                <option value="evaluation">Evaluation</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="retired">Retired</option>
              </select>
            </label>
            <label>
              Billing account ref
              <input
                value={resolvedProfileForm.billingAccountRef}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    billingAccountRef: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Billing contact ref
              <input
                value={resolvedProfileForm.billingContactRef}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    billingContactRef: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Effective from
              <input
                required
                value={resolvedProfileForm.effectiveFrom}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    effectiveFrom: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Effective until
              <input
                value={resolvedProfileForm.effectiveUntil}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    effectiveUntil: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Safe notes
              <textarea
                value={resolvedProfileForm.safeNotes}
                onChange={(event) =>
                  onProfileFormChange({
                    ...resolvedProfileForm,
                    safeNotes: event.currentTarget.value,
                  })
                }
              />
            </label>
          </div>
          <div className="connector-actions">
            <button className="auth-primary-action" disabled={isSubmitting} type="submit">
              Save commercial profile
            </button>
          </div>
        </form>
      ) : null}

      {canGenerateReports ? (
        <form className="pc-admin-form" onSubmit={onGenerateReport}>
          <div className="section-head">
            <div>
              <p className="eyebrow">Usage reporting</p>
              <h4>Generate aggregate report</h4>
            </div>
          </div>
          <div className="pc-admin-form-grid">
            <label>
              Report provider ID
              <input
                required
                value={resolvedReportForm.providerId}
                onChange={(event) =>
                  onReportFormChange({
                    ...resolvedReportForm,
                    providerId: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Report environment
              <select
                value={resolvedReportForm.environment}
                onChange={(event) =>
                  onReportFormChange({
                    ...resolvedReportForm,
                    environment: event.currentTarget.value,
                  })
                }
              >
                <option value="local">local</option>
                <option value="dev">dev</option>
                <option value="uat">uat</option>
                <option value="prod">prod</option>
              </select>
            </label>
            <label>
              Report period start
              <input
                required
                value={resolvedReportForm.periodStart}
                onChange={(event) =>
                  onReportFormChange({
                    ...resolvedReportForm,
                    periodStart: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Report period end
              <input
                required
                value={resolvedReportForm.periodEnd}
                onChange={(event) =>
                  onReportFormChange({
                    ...resolvedReportForm,
                    periodEnd: event.currentTarget.value,
                  })
                }
              />
            </label>
            <label>
              Report bucket
              <select
                value={resolvedReportForm.bucket}
                onChange={(event) =>
                  onReportFormChange({
                    ...resolvedReportForm,
                    bucket: event.currentTarget.value as CommercialReportFormState['bucket'],
                  })
                }
              >
                <option value="day">day</option>
                <option value="hour">hour</option>
              </select>
            </label>
          </div>
          <div className="connector-actions">
            <button className="auth-primary-action" disabled={isSubmitting} type="submit">
              Generate usage report
            </button>
          </div>
        </form>
      ) : null}

      {report === null ? null : <CommercialUsageReportPreview report={report} />}
    </section>
  );
}

function CommercialUsageReportPreview({ report }: { readonly report: AdminCommercialUsageReport }) {
  const artifact = report.artifact;

  return (
    <section aria-label="Usage report preview" className="pc-card-section">
      <div className="section-head">
        <div>
          <p className="eyebrow">Safe aggregate artifact</p>
          <h3>Usage report preview</h3>
          <p>{artifact.provider?.displayName ?? 'Provider'}</p>
          {artifact.provider?.slug === undefined ? null : (
            <span className="pc-badge">{artifact.provider.slug}</span>
          )}
        </div>
      </div>
      <div className="connector-actions" aria-label="Usage report safety flags">
        <span className="pc-badge">
          User-level data: {artifact.containsUserLevelData ? 'Yes' : 'No'}
        </span>
        <span className="pc-badge">
          Raw payloads: {artifact.containsRawPayloads ? 'Yes' : 'No'}
        </span>
        <span className="pc-badge">Secrets: {artifact.containsSecrets ? 'Yes' : 'No'}</span>
        <span className="pc-badge">
          Payment credentials: {artifact.containsPaymentCredentials ? 'Yes' : 'No'}
        </span>
      </div>
      <div className="connector-actions" aria-label="Usage report aggregates">
        <span className="pc-badge">Tool calls: {artifact.totals.toolCallCount}</span>
        <span className="pc-badge">Allowed: {artifact.totals.allowedCount ?? 0}</span>
        <span className="pc-badge">Denied: {artifact.totals.deniedCount ?? 0}</span>
        <span className="pc-badge">
          Bucket: {artifact.window === undefined ? 'not available' : artifact.window.bucket}
        </span>
        <span className="pc-badge">
          Retention:{' '}
          {artifact.window === undefined
            ? 'not available'
            : `${artifact.window.retentionDays} days`}
        </span>
      </div>
      {artifact.denialReasons === undefined || artifact.denialReasons.length === 0 ? null : (
        <div className="connector-actions" aria-label="Denied reason aggregates">
          {artifact.denialReasons.map((reason) => (
            <span className="pc-badge" key={reason.category}>
              {reason.category}: {reason.count}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function createCommercialProfileForm(
  profile: AdminCommercialProfile | null,
  environment: string,
): CommercialProfileFormState {
  return {
    providerId: profile?.providerId ?? '',
    environment: profile?.environment ?? environment,
    planKey: profile?.planKey ?? 'sandbox',
    commercialStatus: profile?.commercialStatus ?? 'not_configured',
    billingAccountRef: profile?.billingAccountRef ?? '',
    billingContactRef: profile?.billingContactRef ?? '',
    effectiveFrom: profile?.effectiveFrom ?? new Date().toISOString(),
    effectiveUntil: profile?.effectiveUntil ?? '',
    safeNotes: profile?.safeNotes ?? '',
  };
}

function createCommercialReportForm(
  profile: AdminCommercialProfile | null,
  environment: string,
): CommercialReportFormState {
  return {
    providerId: profile?.providerId ?? '',
    environment: profile?.environment ?? environment,
    periodStart: '',
    periodEnd: '',
    bucket: 'day',
  };
}

function StatusControl({
  canMutateRegistry,
  disabled,
  isSubmitting,
  label,
  status,
  onChange,
}: {
  readonly canMutateRegistry: boolean;
  readonly disabled: boolean;
  readonly isSubmitting: boolean;
  readonly label: string;
  readonly status: string;
  readonly onChange: (status: string) => void;
}) {
  if (!canMutateRegistry) {
    return <span className={getStatusClassName(status)}>{formatStatus(status)}</span>;
  }

  return (
    <label className="connector-actions">
      <span className="sr-only">{label}</span>
      <select
        aria-busy={isSubmitting}
        aria-label={label}
        className="auth-secondary-action"
        disabled={disabled}
        value={status}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        {registryStatusOptions.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      {isSubmitting ? <span className="pc-badge">Updating</span> : null}
    </label>
  );
}

function getStatusClassName(status: string): string {
  return status === 'active' ? 'pc-badge pc-badge-success' : 'pc-badge pc-badge-warning';
}

function getOperationsStatusClassName(
  status: AdminOperationsSummary['providers'][number]['status'],
): string {
  if (status === 'healthy') return 'pc-badge pc-badge-success';
  if (status === 'degraded') return 'pc-badge pc-badge-warning';

  return 'pc-badge auth-error';
}

function getDecisionClassName(decision: string): string {
  return decision === 'allow' ? 'pc-badge pc-badge-success' : 'pc-badge pc-badge-warning';
}

function getSubmissionStatusClassName(
  status: AdminProviderSubmission['status'] | AdminMcpServerSubmission['status'],
): string {
  if (status === 'submitted') return 'pc-badge pc-badge-warning';
  if (status === 'approved') return 'pc-badge pc-badge-success';

  return 'pc-badge';
}

function getSubmissionWorkflowStatusClassName(status: string): string {
  if (status === 'submitted' || status === 'changes_requested') {
    return 'pc-badge pc-badge-warning';
  }

  if (status === 'approved') return 'pc-badge pc-badge-success';

  return 'pc-badge';
}

function getMarketplaceListingReviewGroups(listings: readonly AdminMarketplaceListing[]): readonly {
  readonly label: string;
  readonly listings: readonly AdminMarketplaceListing[];
}[] {
  return marketplaceListingStatusOrder
    .map((status) => ({
      label: formatMarketplaceListingStatusLabel(status),
      listings: listings.filter((listing) => listing.status === status),
    }))
    .filter((group) => group.listings.length > 0);
}

function formatMarketplaceListingStatusLabel(status: AdminMarketplaceListing['status']): string {
  const formattedStatus = formatStatus(status);
  return `${formattedStatus[0]?.toUpperCase() ?? ''}${formattedStatus.slice(1)}`;
}

function getMarketplaceListingStatusClassName(status: AdminMarketplaceListing['status']): string {
  if (status === 'approved' || status === 'published') return 'pc-badge pc-badge-success';
  if (status === 'submitted' || status === 'changes_requested' || status === 'unpublished') {
    return 'pc-badge pc-badge-warning';
  }

  return 'pc-badge';
}

function getValidationStatusClassName(status: AdminMcpEndpointValidationRun['status']): string {
  if (status === 'passed') return 'pc-badge pc-badge-success';
  if (status === 'failed' || status === 'blocked') return 'pc-badge pc-badge-warning';

  return 'pc-badge';
}

function getPreviewStatusClassName(run: AdminMcpToolPreviewRun): string {
  if (run.importedAt !== null || run.status === 'completed') return 'pc-badge pc-badge-success';
  if (run.status === 'failed' || run.status === 'blocked') return 'pc-badge pc-badge-warning';

  return 'pc-badge';
}

function getMaskingStatusClassName(
  status: AdminMcpToolPreviewRun['items'][number]['maskingStatus'],
): string {
  if (status === 'clean') return 'pc-badge pc-badge-success';
  return 'pc-badge pc-badge-warning';
}

function hasPassedValidationForEveryEndpoint(
  submission: AdminMcpServerSubmission,
  validationRuns: readonly AdminMcpEndpointValidationRun[],
): boolean {
  return (
    submission.endpoints.length > 0 &&
    submission.endpoints.every(
      (endpoint) => getLatestAdminValidationRun(validationRuns, endpoint.id)?.status === 'passed',
    )
  );
}

function getLatestAdminValidationRun(
  validationRuns: readonly AdminMcpEndpointValidationRun[],
  endpointSubmissionId: string,
): AdminMcpEndpointValidationRun | undefined {
  return validationRuns
    .filter((run) => run.endpointSubmissionId === endpointSubmissionId)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
}

function formatStatus(status: string): string {
  return status.replaceAll('_', ' ');
}

function formatNullableTimestamp(value: string | null): string {
  return value === null ? 'not submitted' : formatTimestamp(value);
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'unknown date';

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(date);
}

function formatAuditMetadata(metadata: Record<string, unknown>): string {
  const text = JSON.stringify(metadata);
  return text === undefined || text === '{}' ? 'No metadata' : text;
}

function formatReviewMetadata(metadata: Record<string, unknown>): readonly string[] {
  return Object.entries(metadata).map(([key, value]) => `${key}: ${formatMetadataValue(value)}`);
}

function formatMetadataValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(formatMetadataValue).join(', ');

  const text = JSON.stringify(value);
  return text === undefined ? 'unknown' : text;
}

const registryStatusOptions = ['draft', 'active', 'disabled', 'archived'] as const;
const marketplaceListingStatusOrder: readonly AdminMarketplaceListing['status'][] = [
  'submitted',
  'approved',
  'unpublished',
  'published',
  'draft',
  'changes_requested',
  'rejected',
];

function getInitials(displayName: string): string {
  return displayName
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
