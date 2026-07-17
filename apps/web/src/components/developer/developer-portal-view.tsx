'use client';

import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  createMcpServerSubmissionDraft,
  createDeveloperMarketplaceListingDraft,
  createProviderSubmissionDraft,
  DeveloperApiError,
  getDeveloperApiErrorMessage,
  getDeveloperSession,
  getProviderAnalyticsReport,
  getProviderAnalyticsSummary,
  listDeveloperMarketplaceListingBadges,
  listDeveloperMarketplaceListings,
  listDeveloperReviewFeedback,
  listMcpEndpointValidationRuns,
  listMcpToolPreviewRuns,
  listMcpServerSubmissions,
  listProviderSubmissions,
  requestMcpEndpointValidationRun,
  requestMcpToolPreviewRun,
  submitDeveloperMarketplaceListingDraft,
  submitMcpServerSubmissionDraft,
  submitProviderSubmissionDraft,
  updateDeveloperMarketplaceListingDraft,
  updateMcpToolPreviewSuggestion,
  updateMcpServerSubmissionDraft,
  updateProviderSubmissionDraft,
  type CreateDeveloperMarketplaceListingDraftInput,
  type DeveloperMarketplaceListing,
  type DeveloperMarketplaceBadge,
  type DeveloperMarketplaceListingDraftInput,
  type McpEndpointSubmission,
  type McpEndpointValidationRun,
  type McpServerSubmission,
  type McpServerSubmissionDraftInput,
  type McpToolPreviewRun,
  type McpToolPreviewSuggestedDefaultPermission,
  type McpToolPreviewSuggestedRiskLevel,
  type ProviderSubmission,
  type ProviderSubmissionDraftInput,
  type DeveloperSessionResponse,
  type DeveloperReviewFeedbackDetail,
  type ProviderAnalyticsReport,
  type ProviderAnalyticsSummary,
} from '../../lib/developer-api-client.js';
import {
  getConnectorApiErrorMessage,
  logoutKeycloakSession,
  logoutSession,
} from '../../lib/connector-api-client.js';
import { McpNexusAccessStateCard } from '../mcp-nexus/access-state-card.js';
import { DeveloperShell, type DeveloperSection } from './developer-shell.js';

interface DeveloperPortalViewProps {
  readonly activeSection?: DeveloperSection;
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly session: DeveloperSessionResponse }
  | {
      readonly status: 'sign-in' | 'denied' | 'unavailable';
      readonly message: string;
      readonly reason?: string;
    };

type ValidationRunsBySubmissionId = Record<string, readonly McpEndpointValidationRun[]>;
type ToolPreviewRunsBySubmissionId = Record<string, readonly McpToolPreviewRun[]>;
type ReviewFeedbackByResourceKey = Record<string, DeveloperReviewFeedbackDetail>;
type MarketplaceBadgesByListingId = Record<string, readonly DeveloperMarketplaceBadge[]>;

type ProviderAnalyticsLoadState =
  | { readonly status: 'empty' }
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly summary: ProviderAnalyticsSummary }
  | { readonly status: 'error'; readonly message: string };

type ProviderAnalyticsReportState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly report: ProviderAnalyticsReport }
  | { readonly status: 'error'; readonly message: string };

const onboardingChecklist = [
  'Provider profile',
  'MCP server submission',
  'Endpoint validation',
  'Tool discovery review',
  'MCP Nexus review',
] as const;

/** Developer onboarding portal view backed by the developer session API. */
export function DeveloperPortalView({ activeSection = 'overview' }: DeveloperPortalViewProps) {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    void getDeveloperSession()
      .then((session) => {
        if (!cancelled) setLoadState({ status: 'ready', session });
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadState(toLoadErrorState(error));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loadState.status === 'loading') {
    return (
      <DeveloperShell activeSection={activeSection}>
        <p className="muted">Loading developer portal</p>
      </DeveloperShell>
    );
  }

  if (loadState.status === 'sign-in') {
    return (
      <DeveloperShell activeSection={activeSection}>
        <McpNexusAccessStateCard
          actions={[
            {
              href: '/auth/mcp-nexus',
              label: 'Sign in to developer portal',
              variant: 'primary',
            },
          ]}
          description={loadState.message}
          eyebrow="Developer portal"
          keycloakCredentialNote
          title="Developer sign-in required"
          tone="sign-in"
        />
      </DeveloperShell>
    );
  }

  if (loadState.status === 'denied') {
    const nextStep =
      loadState.reason === 'active_provider_membership_required'
        ? 'Ask a MCP Nexus admin to activate your provider membership before continuing.'
        : 'Sign in with a provider developer account or ask an admin to grant developer access.';

    return (
      <DeveloperShell activeSection={activeSection}>
        <McpNexusAccessStateCard
          actions={[
            { href: '/account', label: 'Switch account', variant: 'primary' },
            { href: '/connectors', label: 'Open customer portal' },
          ]}
          details={[
            {
              label: 'Required access',
              value: 'Provider developer role and active provider membership',
            },
            { label: 'What to do next', value: nextStep },
          ]}
          eyebrow="Developer portal"
          message={loadState.message}
          title="Developer access denied"
        />
      </DeveloperShell>
    );
  }

  if (loadState.status === 'unavailable') {
    return (
      <DeveloperShell activeSection={activeSection}>
        <header className="workspace-header">
          <p className="eyebrow">Developer portal</p>
          <h2>Developer portal unavailable</h2>
          <p>{loadState.message}</p>
        </header>
      </DeveloperShell>
    );
  }

  if (loadState.status === 'ready') {
    return (
      <DeveloperShell activeSection={activeSection} currentUser={loadState.session.user}>
        <DeveloperPortalContent activeSection={activeSection} session={loadState.session} />
      </DeveloperShell>
    );
  }

  return null;
}

function DeveloperPortalContent({
  activeSection,
  session,
}: {
  readonly activeSection: DeveloperSection;
  readonly session: DeveloperSessionResponse;
}) {
  if (activeSection === 'providers') return <DeveloperProvidersSection session={session} />;
  if (activeSection === 'submissions') return <DeveloperSubmissionsSection session={session} />;
  if (activeSection === 'validation') return <DeveloperValidationSection session={session} />;
  if (activeSection === 'analytics') return <DeveloperAnalyticsSection session={session} />;
  if (activeSection === 'marketplace') return <DeveloperMarketplaceSection session={session} />;
  if (activeSection === 'account') return <DeveloperAccountSection session={session} />;

  return <DeveloperOverviewSection session={session} />;
}

function DeveloperOverviewSection({ session }: { readonly session: DeveloperSessionResponse }) {
  const [selectedMembershipId, setSelectedMembershipId] = useState<string | null>(
    session.memberships[0]?.id ?? null,
  );
  const selectedMembership = useMemo(
    () => session.memberships.find((membership) => membership.id === selectedMembershipId),
    [selectedMembershipId, session.memberships],
  );

  return (
    <>
      <header className="pc-hero-panel">
        <p className="eyebrow">Developer portal</p>
        <h2>Build and validate provider MCP integrations</h2>
        <p>
          Use this workspace to prepare provider metadata, MCP server submissions, endpoint
          validation, and review handoff for MCP Nexus approval.
        </p>
        <div className="connector-actions">
          <a className="auth-primary-action" href="/developer/submissions">
            View submissions
          </a>
          <a className="auth-secondary-action" href="/developer/validation">
            Validation readiness
          </a>
        </div>
      </header>

      <section className="pc-card-section" aria-label="Active provider membership">
        <div className="section-head">
          <div>
            <h3>Active provider membership</h3>
            <p>Switch between providers you are currently authorized to prepare for onboarding.</p>
          </div>
        </div>
        <div className="connector-actions">
          {session.memberships.map((membership) => (
            <button
              className={
                membership.id === selectedMembershipId
                  ? 'auth-primary-action'
                  : 'auth-secondary-action'
              }
              key={membership.id}
              onClick={() => setSelectedMembershipId(membership.id)}
              type="button"
            >
              {membership.providerDisplayName}
            </button>
          ))}
        </div>
        <p className="pc-card-description">
          Selected provider: {selectedMembership?.providerDisplayName ?? 'None'}
        </p>
      </section>

      <section className="pc-connector-grid">
        <DeveloperChecklist />
        <DeveloperSubmissionStatus />
      </section>
    </>
  );
}

function DeveloperProvidersSection({ session }: { readonly session: DeveloperSessionResponse }) {
  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Provider memberships</h2>
        <p>These provider memberships are active for your MCP Nexus developer account.</p>
      </header>
      <section className="pc-connector-grid" aria-label="Provider memberships">
        {session.memberships.map((membership) => (
          <article className="pc-connector-card" key={membership.id}>
            <span className="pc-card-top pc-card-top-between">
              <span className="pc-card-copy">
                <span className="eyebrow">{membership.providerSlug}</span>
                <h3>{membership.providerDisplayName}</h3>
                <span className="pc-card-description">{membership.userEmail}</span>
              </span>
              <span className="pc-badge pc-badge-success">{membership.status}</span>
            </span>
            <span
              className="pc-card-top"
              aria-label={`${membership.providerDisplayName} membership`}
            >
              <span className="pc-badge">{membership.membershipRole}</span>
            </span>
          </article>
        ))}
      </section>
    </>
  );
}

function DeveloperAnalyticsSection({ session }: { readonly session: DeveloperSessionResponse }) {
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(
    session.memberships[0]?.providerId ?? null,
  );
  const [analyticsState, setAnalyticsState] = useState<ProviderAnalyticsLoadState>(
    selectedProviderId === null ? { status: 'empty' } : { status: 'loading' },
  );
  const [reportState, setReportState] = useState<ProviderAnalyticsReportState>({
    status: 'idle',
  });
  const selectedProviderIdRef = useRef(selectedProviderId);

  const selectedMembership = useMemo(
    () => session.memberships.find((membership) => membership.providerId === selectedProviderId),
    [selectedProviderId, session.memberships],
  );

  useEffect(() => {
    selectedProviderIdRef.current = selectedProviderId;
  }, [selectedProviderId]);

  useEffect(() => {
    if (selectedProviderId === null) {
      setAnalyticsState({ status: 'empty' });
      setReportState({ status: 'idle' });
      return;
    }

    let cancelled = false;
    setAnalyticsState({ status: 'loading' });
    setReportState({ status: 'idle' });

    void getProviderAnalyticsSummary(selectedProviderId)
      .then((summary) => {
        if (!cancelled) setAnalyticsState({ status: 'ready', summary });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setAnalyticsState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProviderId]);

  async function loadReportSummary(): Promise<void> {
    if (selectedProviderId === null) return;

    const providerId = selectedProviderId;
    setReportState({ status: 'loading' });

    try {
      const report = await getProviderAnalyticsReport(providerId);
      if (selectedProviderIdRef.current !== providerId) return;
      setReportState({ status: 'ready', report });
    } catch (error) {
      if (selectedProviderIdRef.current !== providerId) return;
      setReportState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
    }
  }

  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Provider analytics</h2>
        <p>
          Review aggregate provider activity, denial trends, validation health, and privacy-safe
          report summaries for active provider memberships.
        </p>
      </header>

      {session.memberships.length === 0 ? (
        <section className="pc-card-section" aria-label="Provider analytics empty state">
          <h3>No active provider memberships</h3>
          <p className="pc-card-description">
            Ask a MCP Nexus admin to activate a provider membership before analytics can be
            loaded.
          </p>
        </section>
      ) : (
        <section className="pc-card-section" aria-label="Provider analytics controls">
          <div className="section-head">
            <div>
              <h3>Provider scope</h3>
              <p>Analytics stay scoped to the provider selected below.</p>
            </div>
          </div>
          <div className="connector-actions" aria-label="Provider analytics filters">
            {session.memberships.map((membership) => (
              <button
                className={
                  membership.providerId === selectedProviderId
                    ? 'auth-primary-action'
                    : 'auth-secondary-action'
                }
                key={membership.id}
                onClick={() => setSelectedProviderId(membership.providerId)}
                type="button"
              >
                {membership.providerDisplayName}
              </button>
            ))}
          </div>
          <p className="pc-card-description">
            Selected provider: {selectedMembership?.providerDisplayName ?? 'None'}
          </p>
        </section>
      )}

      {analyticsState.status === 'loading' ? (
        <p className="muted">Loading provider analytics</p>
      ) : null}

      {analyticsState.status === 'error' ? (
        <section className="pc-card-section" role="alert" aria-label="Provider analytics error">
          <h3>Analytics unavailable</h3>
          <p>{analyticsState.message}</p>
        </section>
      ) : null}

      {analyticsState.status === 'ready' ? (
        <ProviderAnalyticsDashboard
          onLoadReport={() => {
            void loadReportSummary();
          }}
          reportState={reportState}
          summary={analyticsState.summary}
        />
      ) : null}
    </>
  );
}

function ProviderAnalyticsDashboard({
  onLoadReport,
  reportState,
  summary,
}: {
  readonly onLoadReport: () => void;
  readonly reportState: ProviderAnalyticsReportState;
  readonly summary: ProviderAnalyticsSummary;
}) {
  const privacySuppressed = hasProviderAnalyticsSuppression(summary);
  const latestBuckets = summary.buckets.slice(-6).reverse();

  return (
    <>
      <section className="pc-card-section" aria-label="Provider analytics summary">
        <div className="section-head">
          <div>
            <p className="eyebrow">{summary.provider.slug}</p>
            <h3>{summary.provider.displayName}</h3>
            <p>
              {summary.environment} analytics from {formatAnalyticsDate(summary.window.from)} to{' '}
              {formatAnalyticsDate(summary.window.to)} by {summary.window.bucket}.
            </p>
          </div>
          <span className="pc-badge">{summary.window.retentionDays} day retention</span>
        </div>

        {privacySuppressed ? (
          <p className="muted">
            Some low-count analytics are suppressed for privacy. Suppressed rows never expose raw
            users, prompts, endpoints, payloads, request IDs, or provider secrets.
          </p>
        ) : null}

        <section className="pc-stat-grid" aria-label="Provider analytics totals">
          <MetricCard label="Tool calls" value={formatCount(summary.totals.toolCallCount)} />
          <MetricCard label="Allowed calls" value={formatCount(summary.totals.allowedCount)} />
          <MetricCard label="Denied calls" value={formatCount(summary.totals.deniedCount)} />
          <MetricCard label="Errors" value={formatCount(summary.totals.errorCount)} />
          <MetricCard
            label="Confirmations"
            value={formatCount(summary.totals.confirmationRequiredCount)}
          />
          <MetricCard
            label="Reconnects"
            value={formatCount(summary.totals.reconnectRequiredCount)}
          />
          <MetricCard label="Listing views" value={formatCount(summary.totals.listingViewCount)} />
          <MetricCard
            label="Connect starts"
            value={formatCount(summary.totals.connectStartCount)}
          />
        </section>

        <div className="connector-actions">
          <button
            className="auth-primary-action"
            disabled={reportState.status === 'loading'}
            onClick={onLoadReport}
            type="button"
          >
            {reportState.status === 'loading' ? 'Loading report summary' : 'Load report summary'}
          </button>
        </div>
        <ProviderAnalyticsReportStatus reportState={reportState} />
      </section>

      <section className="pc-connector-grid" aria-label="Provider analytics breakdowns">
        <article className="pc-connector-card" aria-label="Denial categories">
          <span className="pc-card-top pc-card-top-between">
            <span className="pc-card-copy">
              <span className="eyebrow">Denials</span>
              <h3>Denial categories</h3>
            </span>
          </span>
          {summary.denialReasons.length > 0 ? (
            <section className="pc-card-stack">
              {summary.denialReasons.map((reason) => (
                <span className="pc-card-top pc-card-top-between" key={reason.category}>
                  <span>{formatAnalyticsLabel(reason.category)}</span>
                  <span className={reason.suppressed ? 'pc-badge' : 'pc-badge pc-badge-warning'}>
                    {reason.suppressed ? 'suppressed' : formatCount(reason.count)}
                  </span>
                </span>
              ))}
            </section>
          ) : (
            <p className="pc-card-description">No provider denials in this window.</p>
          )}
        </article>

        <article className="pc-connector-card" aria-label="Latency bands">
          <span className="pc-card-top pc-card-top-between">
            <span className="pc-card-copy">
              <span className="eyebrow">Performance</span>
              <h3>Latency bands</h3>
            </span>
          </span>
          <section className="pc-card-stack">
            <span className="pc-card-top pc-card-top-between">
              <span>Under 250 ms</span>
              <strong>{formatCount(summary.latencyBands.under250Ms)}</strong>
            </span>
            <span className="pc-card-top pc-card-top-between">
              <span>Under 1 second</span>
              <strong>{formatCount(summary.latencyBands.under1000Ms)}</strong>
            </span>
            <span className="pc-card-top pc-card-top-between">
              <span>Under 5 seconds</span>
              <strong>{formatCount(summary.latencyBands.under5000Ms)}</strong>
            </span>
            <span className="pc-card-top pc-card-top-between">
              <span>Over 5 seconds</span>
              <strong>{formatCount(summary.latencyBands.over5000Ms)}</strong>
            </span>
          </section>
        </article>

        <article className="pc-connector-card" aria-label="Validation health">
          <span className="pc-card-top pc-card-top-between">
            <span className="pc-card-copy">
              <span className="eyebrow">Validation</span>
              <h3>Validation health</h3>
            </span>
            <span className="pc-badge pc-badge-success">
              {formatAnalyticsLabel(summary.validationHealth.latestStatus)}
            </span>
          </span>
          <section className="pc-stat-grid" aria-label="Validation health totals">
            <MetricCard label="Passed" value={formatCount(summary.validationHealth.passedCount)} />
            <MetricCard label="Failed" value={formatCount(summary.validationHealth.failedCount)} />
          </section>
          <p className="pc-card-description">
            Last run: {formatNullableAnalyticsDate(summary.validationHealth.lastRunAt)}
          </p>
        </article>
      </section>

      <section className="pc-card-section" aria-label="Provider analytics trends">
        <div className="section-head">
          <div>
            <h3>Trend buckets</h3>
            <p>
              Recent aggregate rows only. Raw users, payloads, prompts, and endpoints are omitted.
            </p>
          </div>
        </div>
        {latestBuckets.length > 0 ? (
          <section className="pc-card-stack">
            {latestBuckets.map((bucket) => (
              <article className="pc-connector-card" key={`${bucket.start}-${bucket.end}`}>
                <span className="pc-card-top pc-card-top-between">
                  <span className="pc-card-copy">
                    <strong>{formatAnalyticsDate(bucket.start)}</strong>
                    <span className="pc-card-description">
                      {formatAnalyticsDate(bucket.start)} to {formatAnalyticsDate(bucket.end)}
                    </span>
                  </span>
                  {bucket.suppressed ? <span className="pc-badge">suppressed</span> : null}
                </span>
                <section className="pc-stat-grid" aria-label={`${bucket.start} analytics bucket`}>
                  <MetricCard label="Calls" value={formatCount(bucket.toolCallCount)} />
                  <MetricCard label="Allowed" value={formatCount(bucket.allowedCount)} />
                  <MetricCard label="Denied" value={formatCount(bucket.deniedCount)} />
                  <MetricCard label="Errors" value={formatCount(bucket.errorCount)} />
                </section>
              </article>
            ))}
          </section>
        ) : (
          <p className="pc-card-description">No analytics buckets available yet.</p>
        )}
      </section>
    </>
  );
}

function DeveloperSubmissionsSection({ session }: { readonly session: DeveloperSessionResponse }) {
  const [submissionState, setSubmissionState] = useState<
    | { readonly status: 'loading' }
    | {
        readonly status: 'ready';
        readonly providerSubmissions: readonly ProviderSubmission[];
        readonly mcpServerSubmissions: readonly McpServerSubmission[];
        readonly validationRunsBySubmissionId: ValidationRunsBySubmissionId;
        readonly reviewFeedbackByResource: ReviewFeedbackByResourceKey;
      }
    | { readonly status: 'error'; readonly message: string }
  >({ status: 'loading' });
  const [formState, setFormState] = useState<ProviderSubmissionFormState | null>(null);
  const [mcpFormState, setMcpFormState] = useState<McpServerSubmissionFormState | null>(null);
  const [mutationMessage, setMutationMessage] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  async function loadSubmissions(): Promise<void> {
    try {
      const [providerResult, mcpServerResult, reviewFeedbackResult] = await Promise.all([
        listProviderSubmissions(),
        listMcpServerSubmissions(),
        listDeveloperReviewFeedback(),
      ]);
      const validationRunsBySubmissionId = await loadValidationRunsBySubmissionId(
        mcpServerResult.submissions,
      );
      setSubmissionState({
        status: 'ready',
        providerSubmissions: providerResult.submissions,
        mcpServerSubmissions: mcpServerResult.submissions,
        validationRunsBySubmissionId,
        reviewFeedbackByResource: toReviewFeedbackByResource(reviewFeedbackResult.reviews),
      });
    } catch (error) {
      setSubmissionState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
    }
  }

  useEffect(() => {
    let cancelled = false;

    void Promise.all([
      listProviderSubmissions(),
      listMcpServerSubmissions(),
      listDeveloperReviewFeedback(),
    ])
      .then(async ([providerResult, mcpServerResult, reviewFeedbackResult]) => {
        const validationRunsBySubmissionId = await loadValidationRunsBySubmissionId(
          mcpServerResult.submissions,
        );
        if (!cancelled) {
          setSubmissionState({
            status: 'ready',
            providerSubmissions: providerResult.submissions,
            mcpServerSubmissions: mcpServerResult.submissions,
            validationRunsBySubmissionId,
            reviewFeedbackByResource: toReviewFeedbackByResource(reviewFeedbackResult.reviews),
          });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSubmissionState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formState === null) return;

    setSubmittingId(formState.mode === 'edit' ? formState.submissionId : 'new');
    setMutationError(null);
    setMutationMessage(null);

    const inputResult = toProviderSubmissionInput(formState);
    if (inputResult.status === 'invalid') {
      setSubmittingId(null);
      setMutationError(inputResult.message);
      return;
    }

    try {
      if (formState.mode === 'create') {
        await createProviderSubmissionDraft({
          providerId: formState.providerId,
          ...inputResult.input,
        });
        setMutationMessage('Provider submission draft saved.');
      } else if (formState.submissionId !== null) {
        await updateProviderSubmissionDraft(formState.submissionId, inputResult.input);
        setMutationMessage('Provider submission draft updated.');
      }

      setFormState(null);
      await loadSubmissions();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setSubmittingId(null);
    }
  }

  async function submitForReview(submissionId: string) {
    setSubmittingId(submissionId);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await submitProviderSubmissionDraft(submissionId);
      setMutationMessage('Provider submission sent for MCP Nexus review.');
      await loadSubmissions();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setSubmittingId(null);
    }
  }

  async function submitMcpForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mcpFormState === null) return;

    setSubmittingId(mcpFormState.mode === 'edit' ? mcpFormState.submissionId : 'new-mcp');
    setMutationError(null);
    setMutationMessage(null);

    const inputResult = toMcpServerSubmissionInput(mcpFormState);
    if (inputResult.status === 'invalid') {
      setSubmittingId(null);
      setMutationError(inputResult.message);
      return;
    }

    try {
      if (mcpFormState.mode === 'create') {
        await createMcpServerSubmissionDraft({
          providerId: mcpFormState.providerId,
          ...inputResult.input,
        });
        setMutationMessage('MCP server submission draft saved.');
      } else if (mcpFormState.submissionId !== null) {
        await updateMcpServerSubmissionDraft(mcpFormState.submissionId, inputResult.input);
        setMutationMessage('MCP server submission draft updated.');
      }

      setMcpFormState(null);
      await loadSubmissions();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setSubmittingId(null);
    }
  }

  async function submitMcpForReview(submissionId: string) {
    setSubmittingId(submissionId);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await submitMcpServerSubmissionDraft(submissionId);
      setMutationMessage('MCP server submission sent for MCP Nexus review.');
      await loadSubmissions();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setSubmittingId(null);
    }
  }

  async function runEndpointValidation(submissionId: string, endpointSubmissionId: string) {
    setSubmittingId(`validation:${endpointSubmissionId}`);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await requestMcpEndpointValidationRun(submissionId, endpointSubmissionId);
      setMutationMessage('Endpoint validation queued.');
      await loadSubmissions();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setSubmittingId(null);
    }
  }

  const submissions = submissionState.status === 'ready' ? submissionState.providerSubmissions : [];
  const mcpServerSubmissions =
    submissionState.status === 'ready' ? submissionState.mcpServerSubmissions : [];
  const validationRunsBySubmissionId =
    submissionState.status === 'ready' ? submissionState.validationRunsBySubmissionId : {};
  const reviewFeedbackByResource =
    submissionState.status === 'ready' ? submissionState.reviewFeedbackByResource : {};
  const activeMemberships = session.memberships.filter(
    (membership) => membership.status === 'active',
  );

  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Provider submissions</h2>
        <p>
          Draft provider profile changes and send them to MCP Nexus review. Approved submissions update
          the controlled registry through admin policy.
        </p>
      </header>
      <div className="connector-actions">
        <button
          className="auth-primary-action"
          onClick={() => {
            setFormState(emptyProviderSubmissionForm(activeMemberships[0]?.providerId ?? ''));
            setMcpFormState(null);
            setMutationError(null);
            setMutationMessage(null);
          }}
          type="button"
        >
          New provider submission
        </button>
        <button
          className="auth-secondary-action"
          onClick={() => {
            const membership = activeMemberships[0];
            setMcpFormState(emptyMcpServerSubmissionForm(membership));
            setFormState(null);
            setMutationError(null);
            setMutationMessage(null);
          }}
          type="button"
        >
          New MCP server submission
        </button>
      </div>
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
      {formState === null ? null : (
        <ProviderSubmissionForm
          formState={formState}
          memberships={activeMemberships}
          submitting={submittingId !== null}
          onCancel={() => setFormState(null)}
          onChange={setFormState}
          onSubmit={(event) => {
            void submitForm(event);
          }}
        />
      )}
      {mcpFormState === null ? null : (
        <McpServerSubmissionForm
          formState={mcpFormState}
          memberships={activeMemberships}
          submitting={submittingId !== null}
          onCancel={() => setMcpFormState(null)}
          onChange={setMcpFormState}
          onSubmit={(event) => {
            void submitMcpForm(event);
          }}
        />
      )}
      <DeveloperSubmissionStatus submissions={submissions} />
      {submissionState.status === 'loading' ? <p className="muted">Loading submissions</p> : null}
      {submissionState.status === 'error' ? (
        <p className="auth-error" role="alert">
          {submissionState.message}
        </p>
      ) : null}
      {submissionState.status === 'ready' && submissions.length === 0 ? (
        <p className="muted">No provider submissions have been created yet.</p>
      ) : null}
      {submissionState.status === 'ready' && submissions.length > 0 ? (
        <section className="pc-connector-grid" aria-label="Provider submissions">
          {submissions.map((submission) => {
            const reviewFeedback =
              reviewFeedbackByResource[getReviewFeedbackKey('provider_submission', submission.id)];
            return (
              <article
                aria-label={`${submission.providerDisplayName} provider submission`}
                className="pc-connector-card"
                key={submission.id}
              >
                <span className="pc-card-top pc-card-top-between">
                  <span className="pc-card-copy">
                    <span className="eyebrow">{submission.providerSlug}</span>
                    <h3>{submission.providerDisplayName}</h3>
                    <span className="pc-card-description">
                      {submission.description ?? 'No profile description yet.'}
                    </span>
                  </span>
                  <span className={getSubmissionBadgeClassName(submission.status)}>
                    {formatSubmissionStatus(submission.status)}
                  </span>
                </span>
                <span className="pc-card-description">{submission.supportEmail}</span>
                <span className="pc-card-top">
                  {submission.categorySlug === null ? null : (
                    <span className="pc-badge">{submission.categorySlug}</span>
                  )}
                  {submission.reviewComment === null && reviewFeedback === undefined ? null : (
                    <span className="pc-badge pc-badge-warning">MCP Nexus feedback available</span>
                  )}
                </span>
                <DeveloperReviewFeedbackPanel reviewFeedback={reviewFeedback} />
                <div className="connector-actions">
                  {isEditableSubmission(submission) ? (
                    <button
                      className="auth-secondary-action"
                      onClick={() => {
                        setFormState(editProviderSubmissionForm(submission));
                        setMutationError(null);
                        setMutationMessage(null);
                      }}
                      type="button"
                    >
                      Edit submission
                    </button>
                  ) : null}
                  {isEditableSubmission(submission) ? (
                    <button
                      className="auth-primary-action"
                      disabled={submittingId !== null}
                      onClick={() => {
                        void submitForReview(submission.id);
                      }}
                      type="button"
                    >
                      {submittingId === submission.id ? 'Submitting' : 'Submit for MCP Nexus review'}
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </section>
      ) : null}
      {submissionState.status === 'ready' ? (
        <section aria-label="MCP server submissions" className="pc-card-section">
          <div className="section-head">
            <div>
              <h3>MCP server submissions</h3>
              <p>Submit MCP server metadata and endpoint drafts for MCP Nexus review.</p>
            </div>
          </div>
          {mcpServerSubmissions.length === 0 ? (
            <p className="muted">No MCP server submissions have been created yet.</p>
          ) : (
            <section className="pc-connector-grid" aria-label="MCP server submission cards">
              {mcpServerSubmissions.map((submission) => (
                <McpServerSubmissionCard
                  key={submission.id}
                  reviewFeedback={
                    reviewFeedbackByResource[
                      getReviewFeedbackKey('mcp_server_submission', submission.id)
                    ]
                  }
                  submission={submission}
                  submitting={submittingId !== null}
                  validationRuns={validationRunsBySubmissionId[submission.id] ?? []}
                  onEdit={() => {
                    setMcpFormState(editMcpServerSubmissionForm(submission));
                    setFormState(null);
                    setMutationError(null);
                    setMutationMessage(null);
                  }}
                  onSubmit={() => {
                    void submitMcpForReview(submission.id);
                  }}
                  onRunValidation={(endpointSubmissionId) => {
                    void runEndpointValidation(submission.id, endpointSubmissionId);
                  }}
                />
              ))}
            </section>
          )}
        </section>
      ) : null}
    </>
  );
}

function DeveloperMarketplaceSection({ session }: { readonly session: DeveloperSessionResponse }) {
  const [state, setState] = useState<
    | { readonly status: 'loading' }
    | {
        readonly status: 'ready';
        readonly listings: readonly DeveloperMarketplaceListing[];
        readonly mcpServerSubmissions: readonly McpServerSubmission[];
        readonly badgesByListingId: MarketplaceBadgesByListingId;
      }
    | { readonly status: 'error'; readonly message: string }
  >({ status: 'loading' });
  const [formState, setFormState] = useState<MarketplaceListingFormState | null>(null);
  const [mutationMessage, setMutationMessage] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  async function loadMarketplaceListings() {
    try {
      const [listingResult, mcpServerResult] = await Promise.all([
        listDeveloperMarketplaceListings(),
        listMcpServerSubmissions(),
      ]);
      const badgesByListingId = await loadDeveloperMarketplaceBadgesByListingId(
        listingResult.listings,
      );
      setState({
        status: 'ready',
        listings: listingResult.listings,
        mcpServerSubmissions: mcpServerResult.submissions,
        badgesByListingId,
      });
    } catch (error) {
      setState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
    }
  }

  useEffect(() => {
    let cancelled = false;

    void Promise.all([listDeveloperMarketplaceListings(), listMcpServerSubmissions()])
      .then(async ([listingResult, mcpServerResult]) => {
        const badgesByListingId = await loadDeveloperMarketplaceBadgesByListingId(
          listingResult.listings,
        );
        if (!cancelled) {
          setState({
            status: 'ready',
            listings: listingResult.listings,
            mcpServerSubmissions: mcpServerResult.submissions,
            badgesByListingId,
          });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function submitMarketplaceForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formState === null) return;

    const input = toMarketplaceListingInput(formState);
    if (input.status === 'invalid') {
      setMutationError(input.message);
      return;
    }

    setSubmittingId(formState.mode === 'edit' ? formState.listingId : 'new-marketplace-listing');
    setMutationMessage(null);
    setMutationError(null);

    try {
      if (
        formState.mode === 'create' &&
        !isValidMarketplaceServerSelection(
          formState,
          state.status === 'ready' ? state.mcpServerSubmissions : [],
        )
      ) {
        setMutationError('Provider and MCP server must match.');
        return;
      }

      if (formState.mode === 'create') {
        await createDeveloperMarketplaceListingDraft({
          providerId: formState.providerId,
          mcpServerId: formState.mcpServerId,
          ...input.input,
        });
        setMutationMessage('Marketplace listing draft saved.');
      } else {
        await updateDeveloperMarketplaceListingDraft(formState.listingId, input.input);
        setMutationMessage('Marketplace listing draft updated.');
      }
      setFormState(null);
      await loadMarketplaceListings();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setSubmittingId(null);
    }
  }

  async function submitMarketplaceListing(listing: DeveloperMarketplaceListing) {
    setSubmittingId(listing.id);
    setMutationMessage(null);
    setMutationError(null);

    try {
      await submitDeveloperMarketplaceListingDraft(listing.id);
      setMutationMessage('Marketplace listing submitted for MCP Nexus review.');
      await loadMarketplaceListings();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setSubmittingId(null);
    }
  }

  const listings = state.status === 'ready' ? state.listings : [];
  const badgesByListingId = state.status === 'ready' ? state.badgesByListingId : {};
  const activeMemberships = session.memberships.filter(
    (membership) => membership.status === 'active',
  );
  const mcpServerSubmissions = state.status === 'ready' ? state.mcpServerSubmissions : [];

  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Marketplace listings</h2>
        <p>
          Prepare safe marketplace copy for provider-owned MCP servers and submit drafts for MCP Nexus
          review.
        </p>
      </header>
      <div className="connector-actions">
        <button
          className="auth-primary-action"
          type="button"
          onClick={() => {
            const membership = activeMemberships[0];
            setFormState(
              emptyMarketplaceListingForm(
                membership,
                getMarketplaceServerOptions(mcpServerSubmissions, membership?.providerId ?? '')[0],
              ),
            );
            setMutationError(null);
            setMutationMessage(null);
          }}
        >
          New marketplace listing
        </button>
      </div>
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
      {formState === null ? null : (
        <MarketplaceListingForm
          formState={formState}
          memberships={activeMemberships}
          mcpServerSubmissions={mcpServerSubmissions}
          submitting={submittingId !== null}
          onCancel={() => setFormState(null)}
          onChange={setFormState}
          onSubmit={(event) => {
            void submitMarketplaceForm(event);
          }}
        />
      )}
      {state.status === 'loading' ? <p className="muted">Loading marketplace listings</p> : null}
      {state.status === 'error' ? (
        <p className="auth-error" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.status === 'ready' && listings.length === 0 ? (
        <p className="muted">No marketplace listings have been created yet.</p>
      ) : null}
      {listings.length === 0 ? null : (
        <section className="pc-connector-grid" aria-label="Marketplace listing drafts">
          {listings.map((listing) => (
            <article className="pc-connector-card" key={listing.id}>
              <span className="pc-card-top pc-card-top-between">
                <span className="pc-card-copy">
                  <span className="eyebrow">{listing.slug}</span>
                  <h3>{listing.title}</h3>
                  <span className="pc-card-description">
                    {listing.providerSlug} / {listing.mcpServerSlug}
                  </span>
                </span>
                <span className={getMarketplaceListingBadgeClassName(listing.status)}>
                  {formatDisplayStatus(listing.status)}
                </span>
              </span>
              <p className="pc-card-description">{listing.shortDescription}</p>
              <div className="pc-card-top" aria-label={`${listing.title} listing metadata`}>
                {listing.categorySlugs.map((category) => (
                  <span className="pc-badge" key={category}>
                    {category}
                  </span>
                ))}
                {listing.targetEnvironments.map((environment) => (
                  <span className="pc-badge" key={environment}>
                    {environment}
                  </span>
                ))}
                {listing.securityReviewRequired ? (
                  <span className="pc-badge pc-badge-warning">Security review required</span>
                ) : null}
              </div>
              <DeveloperMarketplaceBadgeStatus
                badges={badgesByListingId[listing.id] ?? []}
                listingTitle={listing.title}
              />
              {listing.changeRequestSummary === null ? null : (
                <p className="pc-card-description">{listing.changeRequestSummary}</p>
              )}
              {listing.reviewSummary === null ? null : (
                <p className="pc-card-description">{listing.reviewSummary}</p>
              )}
              <div className="connector-actions">
                {isEditableMarketplaceListing(listing) ? (
                  <button
                    className="auth-secondary-action"
                    type="button"
                    onClick={() => {
                      setFormState(editMarketplaceListingForm(listing));
                      setMutationError(null);
                      setMutationMessage(null);
                    }}
                  >
                    Edit listing
                  </button>
                ) : null}
                {isSubmittableMarketplaceListing(listing) ? (
                  <button
                    className="auth-primary-action"
                    disabled={submittingId !== null}
                    type="button"
                    onClick={() => {
                      void submitMarketplaceListing(listing);
                    }}
                  >
                    {submittingId === listing.id
                      ? 'Submitting'
                      : `Submit ${listing.title} for review`}
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      )}
    </>
  );
}

async function loadDeveloperMarketplaceBadgesByListingId(
  listings: readonly DeveloperMarketplaceListing[],
): Promise<MarketplaceBadgesByListingId> {
  const entries = await Promise.all(
    listings.map(async (listing) => {
      try {
        const response = await listDeveloperMarketplaceListingBadges(listing.id);
        return [listing.id, response.badges] as const;
      } catch {
        return [listing.id, []] as const;
      }
    }),
  );

  return Object.fromEntries(entries);
}

function DeveloperMarketplaceBadgeStatus({
  badges,
  listingTitle,
}: {
  readonly badges: readonly DeveloperMarketplaceBadge[];
  readonly listingTitle: string;
}) {
  if (badges.length === 0) {
    return null;
  }

  const activeCount = badges.filter((badge) => badge.status === 'active').length;

  return (
    <div className="pc-card-stack" aria-label={`${listingTitle} verification badge status`}>
      <div className="pc-card-top">
        <span className="pc-badge pc-badge-accent">
          {activeCount} active {activeCount === 1 ? 'badge' : 'badges'}
        </span>
        {badges.map((badge) => (
          <span
            className={
              badge.status === 'active' ? 'pc-badge pc-badge-success' : 'pc-badge pc-badge-warning'
            }
            key={`${badge.badgeKey}:${badge.environment}`}
          >
            {formatDeveloperBadgeLabel(badge)}
          </span>
        ))}
      </div>
      {badges
        .filter((badge) => badge.status !== 'active')
        .map((badge) => (
          <p
            className="pc-card-description"
            key={`${badge.badgeKey}:${badge.environment}:guidance`}
          >
            {badge.guidance}
          </p>
        ))}
    </div>
  );
}

function formatDeveloperBadgeLabel(badge: DeveloperMarketplaceBadge): string {
  const status = badge.status === 'active' ? '' : ` ${badge.status}`;
  return `${badge.label}${status} (${badge.environmentLabel})`;
}

function DeveloperValidationSection({ session }: { readonly session: DeveloperSessionResponse }) {
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [state, setState] = useState<
    | { readonly status: 'loading' }
    | {
        readonly status: 'ready';
        readonly submissions: readonly McpServerSubmission[];
        readonly validationRunsBySubmissionId: ValidationRunsBySubmissionId;
        readonly toolPreviewRunsBySubmissionId: ToolPreviewRunsBySubmissionId;
      }
    | { readonly status: 'error'; readonly message: string }
  >({ status: 'loading' });
  const [mutationMessage, setMutationMessage] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [runningEndpointId, setRunningEndpointId] = useState<string | null>(null);
  const [runningPreviewEndpointId, setRunningPreviewEndpointId] = useState<string | null>(null);

  async function loadValidation(): Promise<void> {
    try {
      const submissionResult = await listMcpServerSubmissions();
      const [validationRunsBySubmissionId, toolPreviewRunsBySubmissionId] = await Promise.all([
        loadValidationRunsBySubmissionId(submissionResult.submissions),
        loadToolPreviewRunsBySubmissionId(submissionResult.submissions),
      ]);
      setState({
        status: 'ready',
        submissions: submissionResult.submissions,
        validationRunsBySubmissionId,
        toolPreviewRunsBySubmissionId,
      });
    } catch (error) {
      setState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
    }
  }

  useEffect(() => {
    let cancelled = false;

    void listMcpServerSubmissions()
      .then(async (submissionResult) => {
        const [validationRunsBySubmissionId, toolPreviewRunsBySubmissionId] = await Promise.all([
          loadValidationRunsBySubmissionId(submissionResult.submissions),
          loadToolPreviewRunsBySubmissionId(submissionResult.submissions),
        ]);
        if (!cancelled) {
          setState({
            status: 'ready',
            submissions: submissionResult.submissions,
            validationRunsBySubmissionId,
            toolPreviewRunsBySubmissionId,
          });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function runValidation(submission: McpServerSubmission, endpoint: McpEndpointSubmission) {
    setRunningEndpointId(endpoint.id);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await requestMcpEndpointValidationRun(submission.id, endpoint.id);
      setMutationMessage(`Validation queued for ${submission.mcpServerDisplayName}.`);
      await loadValidation();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setRunningEndpointId(null);
    }
  }

  async function runToolPreview(submission: McpServerSubmission, endpoint: McpEndpointSubmission) {
    setRunningPreviewEndpointId(endpoint.id);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await requestMcpToolPreviewRun(submission.id, endpoint.id);
      setMutationMessage(`Tool preview requested for ${submission.mcpServerDisplayName}.`);
      await loadValidation();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setRunningPreviewEndpointId(null);
    }
  }

  async function saveToolPreviewSuggestion(
    event: FormEvent<HTMLFormElement>,
    previewItemId: string,
  ) {
    event.preventDefault();
    setMutationError(null);
    setMutationMessage(null);

    const formData = new FormData(event.currentTarget);

    try {
      await updateMcpToolPreviewSuggestion(previewItemId, {
        suggestedDisplayName: toNullableFormString(formData.get('suggestedDisplayName')),
        suggestedDescription: toNullableFormString(formData.get('suggestedDescription')),
        suggestedCategorySlug: toNullableFormString(formData.get('suggestedCategorySlug')),
        suggestedRiskLevel: toSuggestedRiskLevel(formData.get('suggestedRiskLevel')),
        suggestedDefaultPermission: toSuggestedDefaultPermission(
          formData.get('suggestedDefaultPermission'),
        ),
        developerNotes: toNullableFormString(formData.get('developerNotes')),
      });
      setMutationMessage('Tool preview suggestion saved.');
      await loadValidation();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    }
  }

  const activeMemberships = session.memberships.filter(
    (membership) => membership.status === 'active',
  );
  const submissions =
    state.status === 'ready'
      ? state.submissions.filter((submission) =>
          selectedProviderId === null ? true : submission.providerId === selectedProviderId,
        )
      : [];
  const validationRuns =
    state.status === 'ready' ? Object.values(state.validationRunsBySubmissionId).flat() : [];
  const failedOrBlockedCount = validationRuns.filter(
    (run) => run.status === 'failed' || run.status === 'blocked',
  ).length;
  const activeRunCount = validationRuns.filter(
    (run) => run.status === 'queued' || run.status === 'running',
  ).length;

  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Validation</h2>
        <p>
          Request endpoint validation for owned MCP server submissions and review sanitized evidence
          before MCP Nexus review.
        </p>
      </header>
      <div className="connector-actions" aria-label="Provider validation filters">
        <button
          className={selectedProviderId === null ? 'auth-primary-action' : 'auth-secondary-action'}
          onClick={() => setSelectedProviderId(null)}
          type="button"
        >
          All providers
        </button>
        {activeMemberships.map((membership) => (
          <button
            className={
              selectedProviderId === membership.providerId
                ? 'auth-primary-action'
                : 'auth-secondary-action'
            }
            key={membership.id}
            onClick={() => setSelectedProviderId(membership.providerId)}
            type="button"
          >
            {membership.providerDisplayName}
          </button>
        ))}
      </div>
      <section className="pc-stat-grid" aria-label="Validation readiness">
        <MetricCard label="Owned providers" value={String(session.memberships.length)} />
        <MetricCard label="Validation runs" value={String(validationRuns.length)} />
        <MetricCard label="Queued or running" value={String(activeRunCount)} />
        <MetricCard label="Failed or blocked" value={String(failedOrBlockedCount)} />
      </section>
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
      {state.status === 'loading' ? <p className="muted">Loading validation runs</p> : null}
      {state.status === 'error' ? (
        <p className="auth-error" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.status === 'ready' && submissions.length === 0 ? (
        <p className="muted">No MCP server submissions are available for this provider filter.</p>
      ) : null}
      {state.status === 'ready' && submissions.length > 0 ? (
        <section className="pc-connector-grid" aria-label="Endpoint validation runs">
          {submissions.flatMap((submission) =>
            submission.endpoints.map((endpoint) => {
              const latestRun = getLatestValidationRun(
                state.validationRunsBySubmissionId[submission.id] ?? [],
                endpoint.id,
              );
              const previewRuns = (state.toolPreviewRunsBySubmissionId[submission.id] ?? []).filter(
                (previewRun) => previewRun.endpointSubmissionId === endpoint.id,
              );
              return (
                <article
                  className="pc-connector-card"
                  key={`${submission.id}:${endpoint.id}`}
                  aria-label={`${submission.mcpServerDisplayName} endpoint validation`}
                >
                  <span className="pc-card-top pc-card-top-between">
                    <span className="pc-card-copy">
                      <span className="eyebrow">{submission.providerSlug}</span>
                      <h3>{submission.mcpServerDisplayName}</h3>
                      <span className="pc-card-description">
                        {endpoint.environment} / {endpoint.transport} / {endpoint.authType}
                      </span>
                    </span>
                    <span className={getValidationBadgeClassName(latestRun?.status ?? 'queued')}>
                      {latestRun?.status ?? 'not run'}
                    </span>
                  </span>
                  <span className="pc-card-top">
                    <span className="pc-badge">{endpoint.endpointHost}</span>
                    <span className="pc-badge">{endpoint.endpointPath}</span>
                  </span>
                  <p className="pc-card-description">
                    {latestRun?.safeFailureMessage ??
                      latestRun?.safeSummary ??
                      'No validation evidence has been recorded yet.'}
                  </p>
                  <div className="connector-actions">
                    {isValidatableEndpoint(submission, endpoint) ? (
                      <button
                        className="auth-primary-action"
                        disabled={runningEndpointId !== null}
                        onClick={() => {
                          void runValidation(submission, endpoint);
                        }}
                        type="button"
                      >
                        {runningEndpointId === endpoint.id
                          ? 'Queueing validation'
                          : 'Run validation'}
                      </button>
                    ) : null}
                    {latestRun?.status === 'passed' ? (
                      <button
                        className="auth-secondary-action"
                        disabled={runningPreviewEndpointId !== null}
                        onClick={() => {
                          void runToolPreview(submission, endpoint);
                        }}
                        type="button"
                      >
                        {runningPreviewEndpointId === endpoint.id
                          ? 'Requesting preview'
                          : 'Request tool preview'}
                      </button>
                    ) : null}
                  </div>
                  {latestRun === undefined ? null : (
                    <section
                      className="pc-card-stack"
                      aria-label={`${submission.mcpServerDisplayName} validation checks`}
                    >
                      {latestRun.checks.map((check) => (
                        <span className="pc-inline-detail" key={check.id}>
                          <strong>{check.checkType}</strong>
                          <span>{check.status}</span>
                          {check.safeMessage === null ? null : <span>{check.safeMessage}</span>}
                        </span>
                      ))}
                    </section>
                  )}
                  {previewRuns.length === 0 ? null : (
                    <section
                      className="pc-card-stack"
                      aria-label={`${submission.mcpServerDisplayName} tool preview`}
                    >
                      {previewRuns.map((previewRun) => (
                        <section className="pc-card-stack" key={previewRun.id}>
                          <span className="pc-inline-detail">
                            <strong>Tool preview</strong>
                            <span>{previewRun.status}</span>
                            <span>{previewRun.toolCount} tool(s)</span>
                          </span>
                          {previewRun.safeFailureMessage === null ? null : (
                            <p className="pc-card-description">{previewRun.safeFailureMessage}</p>
                          )}
                          {previewRun.items.map((item) => (
                            <section
                              className="pc-card-stack"
                              key={item.id}
                              aria-label={`${item.displayName} preview item`}
                            >
                              <span className="pc-card-top pc-card-top-between">
                                <span className="pc-card-copy">
                                  <span className="eyebrow">{item.nativeName}</span>
                                  <strong>{item.displayName}</strong>
                                  <span className="pc-card-description">{item.wireName}</span>
                                </span>
                                <span className="pc-badge">{item.maskingStatus}</span>
                              </span>
                              {item.description === null ? null : (
                                <p className="pc-card-description">{item.description}</p>
                              )}
                              <span className="pc-card-top">
                                <span className="pc-badge">{item.schemaFingerprint}</span>
                                {item.safeWarnings.map((warning) => (
                                  <span className="pc-badge" key={warning}>
                                    {warning}
                                  </span>
                                ))}
                              </span>
                              <pre className="pc-code-block">{safeJson(item.inputSchema)}</pre>
                              <form
                                className="pc-card-stack"
                                onSubmit={(event) => {
                                  void saveToolPreviewSuggestion(event, item.id);
                                }}
                              >
                                <label className="auth-form-field">
                                  <span>Suggested display name</span>
                                  <input
                                    name="suggestedDisplayName"
                                    defaultValue={item.suggestion?.suggestedDisplayName ?? ''}
                                  />
                                </label>
                                <label className="auth-form-field">
                                  <span>Suggested description</span>
                                  <input
                                    name="suggestedDescription"
                                    defaultValue={item.suggestion?.suggestedDescription ?? ''}
                                  />
                                </label>
                                <label className="auth-form-field">
                                  <span>Suggested category</span>
                                  <input
                                    name="suggestedCategorySlug"
                                    defaultValue={item.suggestion?.suggestedCategorySlug ?? ''}
                                  />
                                </label>
                                <label className="auth-form-field">
                                  <span>Suggested risk</span>
                                  <select
                                    name="suggestedRiskLevel"
                                    defaultValue={item.suggestion?.suggestedRiskLevel ?? ''}
                                  >
                                    <option value="">No suggestion</option>
                                    <option value="low">low</option>
                                    <option value="medium">medium</option>
                                    <option value="high">high</option>
                                    <option value="restricted">restricted</option>
                                    <option value="unknown">unknown</option>
                                  </select>
                                </label>
                                <label className="auth-form-field">
                                  <span>Suggested default permission</span>
                                  <select
                                    name="suggestedDefaultPermission"
                                    defaultValue={item.suggestion?.suggestedDefaultPermission ?? ''}
                                  >
                                    <option value="">No suggestion</option>
                                    <option value="deny">deny</option>
                                    <option value="allow_after_connection">
                                      allow_after_connection
                                    </option>
                                  </select>
                                </label>
                                <label className="auth-form-field">
                                  <span>Developer notes</span>
                                  <textarea
                                    name="developerNotes"
                                    defaultValue={item.suggestion?.developerNotes ?? ''}
                                  />
                                </label>
                                <button className="auth-secondary-action" type="submit">
                                  Save suggestion
                                </button>
                              </form>
                            </section>
                          ))}
                        </section>
                      ))}
                    </section>
                  )}
                </article>
              );
            }),
          )}
        </section>
      ) : null}
    </>
  );
}

function DeveloperAccountSection({ session }: { readonly session: DeveloperSessionResponse }) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isResettingLoginSession, setIsResettingLoginSession] = useState(false);

  async function handleLogout(): Promise<void> {
    setIsLoggingOut(true);
    setErrorMessage(null);

    try {
      await logoutSession();
      window.location.assign('/auth/mcp-nexus');
    } catch (error) {
      setIsLoggingOut(false);
      setErrorMessage(getConnectorApiErrorMessage(error));
    }
  }

  async function handleResetLoginSession(): Promise<void> {
    setIsResettingLoginSession(true);
    setErrorMessage(null);

    try {
      const result = await logoutKeycloakSession();
      window.location.assign(result.keycloakLogoutUrl);
    } catch (error) {
      setIsResettingLoginSession(false);
      setErrorMessage(getConnectorApiErrorMessage(error));
    }
  }

  const displayName = session.user.displayName ?? session.user.email ?? 'Developer user';
  const email = session.user.email ?? 'Email unavailable';

  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Developer account</h2>
      </header>
      <section className="pc-account-panel" aria-label="Developer account details">
        <div className="pc-account-identity">
          <span className="pc-entity-icon" aria-hidden="true">
            {getInitials(displayName)}
          </span>
          <div>
            <strong>{displayName}</strong>
            <span>{email}</span>
          </div>
        </div>
        <section className="pc-account-roles" aria-label="Developer roles">
          <span>Roles</span>
          <div className="connector-actions">
            {session.user.roles.map((role) => (
              <span className="pc-badge" key={role}>
                {role}
              </span>
            ))}
          </div>
        </section>
        <section className="pc-account-roles" aria-label="Developer providers">
          <span>Providers</span>
          <div className="connector-actions">
            {session.memberships.map((membership) => (
              <span className="pc-badge pc-badge-success" key={membership.id}>
                {membership.providerDisplayName}
              </span>
            ))}
          </div>
        </section>
        {errorMessage === null ? null : <p className="auth-error">{errorMessage}</p>}
        <button
          className="auth-secondary-action"
          disabled={isLoggingOut}
          onClick={() => void handleLogout()}
          type="button"
        >
          {isLoggingOut ? 'Signing out' : 'Sign out'}
        </button>
        <button
          className="auth-secondary-action"
          disabled={isResettingLoginSession}
          onClick={() => void handleResetLoginSession()}
          type="button"
        >
          {isResettingLoginSession ? 'Resetting login session' : 'Reset login session'}
        </button>
      </section>
    </>
  );
}

function DeveloperChecklist() {
  return (
    <section className="pc-connector-card">
      <div className="section-head">
        <div>
          <h3>Onboarding checklist</h3>
          <p>Progress markers for upcoming submission and validation slices.</p>
        </div>
      </div>
      <ul className="pc-checklist" aria-label="Onboarding checklist">
        {onboardingChecklist.map((item) => (
          <li key={item}>
            <span className="pc-badge">Pending</span>
            <strong>{item}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DeveloperSubmissionStatus({
  providerCount = 0,
  submissions = [],
}: {
  readonly providerCount?: number;
  readonly submissions?: readonly ProviderSubmission[];
}) {
  const draftCount = submissions.filter((submission) => submission.status === 'draft').length;
  const submittedCount = submissions.filter(
    (submission) => submission.status === 'submitted',
  ).length;
  const changesRequestedCount = submissions.filter(
    (submission) => submission.status === 'changes_requested',
  ).length;
  const approvedCount = submissions.filter((submission) => submission.status === 'approved').length;

  return (
    <section className="pc-connector-card" aria-label="Submission status overview">
      <div className="section-head">
        <div>
          <h3>Submission status overview</h3>
          <p>
            {submissions.length > 0
              ? `${submissions.length} provider submission(s) in this workspace.`
              : `${providerCount} provider membership(s) ready for future submissions.`}
          </p>
        </div>
      </div>
      <section className="pc-stat-grid">
        <MetricCard label="Draft submissions" value={String(draftCount)} />
        <MetricCard label="Submitted for review" value={String(submittedCount)} />
        <MetricCard label="Changes requested" value={String(changesRequestedCount)} />
        <MetricCard label="Approved changes" value={String(approvedCount)} />
      </section>
    </section>
  );
}

interface ProviderSubmissionFormState {
  readonly mode: 'create' | 'edit';
  readonly submissionId: string | null;
  readonly providerId: string;
  readonly providerDisplayName: string;
  readonly description: string;
  readonly supportEmail: string;
  readonly supportUrl: string;
  readonly businessWebsiteUrl: string;
  readonly documentationUrl: string;
  readonly categorySlug: string;
  readonly businessMetadataJson: string;
}

interface MarketplaceListingFormState {
  readonly mode: 'create' | 'edit';
  readonly listingId: string;
  readonly providerId: string;
  readonly mcpServerId: string;
  readonly title: string;
  readonly slug: string;
  readonly shortDescription: string;
  readonly longDescription: string;
  readonly categorySlugs: string;
  readonly tags: string;
  readonly targetEnvironments: string;
  readonly documentationUrl: string;
  readonly supportUrl: string;
  readonly termsUrl: string;
  readonly privacyUrl: string;
  readonly logoAssetRef: string;
  readonly screenshotAssetRefs: string;
  readonly securityReviewRequired: boolean;
}

function MarketplaceListingForm({
  formState,
  memberships,
  mcpServerSubmissions,
  submitting,
  onCancel,
  onChange,
  onSubmit,
}: {
  readonly formState: MarketplaceListingFormState;
  readonly memberships: readonly DeveloperSessionResponse['memberships'][number][];
  readonly mcpServerSubmissions: readonly McpServerSubmission[];
  readonly submitting: boolean;
  readonly onCancel: () => void;
  readonly onChange: (state: MarketplaceListingFormState) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const serverOptions = getMarketplaceServerOptions(mcpServerSubmissions, formState.providerId);

  return (
    <form className="pc-admin-form" onSubmit={onSubmit}>
      <div className="section-head">
        <div>
          <p className="eyebrow">Marketplace listing</p>
          <h3>{formState.mode === 'create' ? 'Create listing draft' : 'Edit listing draft'}</h3>
        </div>
      </div>
      <div className="pc-admin-form-grid">
        <label>
          Provider
          <select
            disabled={formState.mode === 'edit'}
            value={formState.providerId}
            onChange={(event) => {
              const providerId = event.currentTarget.value;
              onChange({
                ...formState,
                providerId,
                mcpServerId:
                  getMarketplaceServerOptions(mcpServerSubmissions, providerId)[0]?.mcpServerId ??
                  '',
              });
            }}
          >
            {memberships.map((membership) => (
              <option key={membership.id} value={membership.providerId}>
                {membership.providerDisplayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          MCP server
          <select
            disabled={formState.mode === 'edit'}
            value={formState.mcpServerId}
            onChange={(event) => onChange({ ...formState, mcpServerId: event.currentTarget.value })}
          >
            {serverOptions.length === 0 ? (
              <option value="">No MCP server submissions available for this provider</option>
            ) : null}
            {serverOptions.map((submission) => (
              <option key={submission.id} value={submission.mcpServerId}>
                {submission.providerSlug} / {submission.mcpServerDisplayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Title
          <input
            required
            value={formState.title}
            onChange={(event) => onChange({ ...formState, title: event.currentTarget.value })}
          />
        </label>
        <label>
          Slug
          <input
            required
            value={formState.slug}
            onChange={(event) => onChange({ ...formState, slug: event.currentTarget.value })}
          />
        </label>
        <label>
          Short description
          <textarea
            required
            value={formState.shortDescription}
            onChange={(event) =>
              onChange({ ...formState, shortDescription: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Long description
          <textarea
            required
            value={formState.longDescription}
            onChange={(event) =>
              onChange({ ...formState, longDescription: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Categories
          <input
            required
            value={formState.categorySlugs}
            onChange={(event) =>
              onChange({ ...formState, categorySlugs: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Tags
          <input
            value={formState.tags}
            onChange={(event) => onChange({ ...formState, tags: event.currentTarget.value })}
          />
        </label>
        <label>
          Target environments
          <input
            required
            value={formState.targetEnvironments}
            onChange={(event) =>
              onChange({ ...formState, targetEnvironments: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Documentation URL
          <input
            value={formState.documentationUrl}
            onChange={(event) =>
              onChange({ ...formState, documentationUrl: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Support URL
          <input
            value={formState.supportUrl}
            onChange={(event) => onChange({ ...formState, supportUrl: event.currentTarget.value })}
          />
        </label>
        <label>
          Terms URL
          <input
            value={formState.termsUrl}
            onChange={(event) => onChange({ ...formState, termsUrl: event.currentTarget.value })}
          />
        </label>
        <label>
          Privacy URL
          <input
            value={formState.privacyUrl}
            onChange={(event) => onChange({ ...formState, privacyUrl: event.currentTarget.value })}
          />
        </label>
        <label>
          Logo asset ref
          <input
            value={formState.logoAssetRef}
            onChange={(event) =>
              onChange({ ...formState, logoAssetRef: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Screenshot asset refs
          <input
            value={formState.screenshotAssetRefs}
            onChange={(event) =>
              onChange({ ...formState, screenshotAssetRefs: event.currentTarget.value })
            }
          />
        </label>
        <label>
          <input
            checked={formState.securityReviewRequired}
            type="checkbox"
            onChange={(event) =>
              onChange({ ...formState, securityReviewRequired: event.currentTarget.checked })
            }
          />
          Security review required
        </label>
      </div>
      <div className="connector-actions">
        <button className="auth-primary-action" disabled={submitting} type="submit">
          {formState.mode === 'create' ? 'Save listing draft' : 'Update listing draft'}
        </button>
        <button className="auth-secondary-action" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function ProviderSubmissionForm({
  formState,
  memberships,
  submitting,
  onCancel,
  onChange,
  onSubmit,
}: {
  readonly formState: ProviderSubmissionFormState;
  readonly memberships: readonly DeveloperSessionResponse['memberships'][number][];
  readonly submitting: boolean;
  readonly onCancel: () => void;
  readonly onChange: (state: ProviderSubmissionFormState) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="pc-admin-form" onSubmit={onSubmit}>
      <div className="section-head">
        <div>
          <p className="eyebrow">Provider profile</p>
          <h3>
            {formState.mode === 'create'
              ? 'Create provider submission'
              : 'Edit provider submission'}
          </h3>
        </div>
      </div>
      <div className="pc-admin-form-grid">
        <label>
          Provider
          <select
            disabled={formState.mode === 'edit'}
            value={formState.providerId}
            onChange={(event) => {
              const membership = memberships.find(
                (candidate) => candidate.providerId === event.currentTarget.value,
              );
              onChange({
                ...formState,
                providerId: event.currentTarget.value,
                providerDisplayName:
                  formState.providerDisplayName.trim().length > 0
                    ? formState.providerDisplayName
                    : (membership?.providerDisplayName ?? ''),
              });
            }}
          >
            {memberships.map((membership) => (
              <option key={membership.id} value={membership.providerId}>
                {membership.providerDisplayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          Provider display name
          <input
            required
            value={formState.providerDisplayName}
            onChange={(event) =>
              onChange({ ...formState, providerDisplayName: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Description
          <textarea
            value={formState.description}
            onChange={(event) => onChange({ ...formState, description: event.currentTarget.value })}
          />
        </label>
        <label>
          Support email
          <input
            required
            type="email"
            value={formState.supportEmail}
            onChange={(event) =>
              onChange({ ...formState, supportEmail: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Support URL
          <input
            value={formState.supportUrl}
            onChange={(event) => onChange({ ...formState, supportUrl: event.currentTarget.value })}
          />
        </label>
        <label>
          Business website URL
          <input
            value={formState.businessWebsiteUrl}
            onChange={(event) =>
              onChange({ ...formState, businessWebsiteUrl: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Documentation URL
          <input
            value={formState.documentationUrl}
            onChange={(event) =>
              onChange({ ...formState, documentationUrl: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Category slug
          <input
            value={formState.categorySlug}
            onChange={(event) =>
              onChange({ ...formState, categorySlug: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Business metadata JSON
          <textarea
            value={formState.businessMetadataJson}
            onChange={(event) =>
              onChange({ ...formState, businessMetadataJson: event.currentTarget.value })
            }
          />
        </label>
      </div>
      <div className="connector-actions">
        <button className="auth-primary-action" disabled={submitting} type="submit">
          {formState.mode === 'create' ? 'Save draft' : 'Save changes'}
        </button>
        <button className="auth-secondary-action" onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    </form>
  );
}

function DeveloperReviewFeedbackPanel({
  reviewFeedback,
}: {
  readonly reviewFeedback: DeveloperReviewFeedbackDetail | undefined;
}) {
  if (reviewFeedback === undefined) return null;

  const developerVisibleEvents = reviewFeedback.events.filter(
    (event) => event.visibility === 'developer_visible',
  );

  return (
    <section
      className="pc-inline-detail"
      aria-label={`${reviewFeedback.item.title} MCP Nexus review feedback`}
    >
      <strong>Latest MCP Nexus feedback</strong>
      <span>Review status: {formatSubmissionStatus(reviewFeedback.item.status)}</span>
      <span>Validation: {reviewFeedback.validationSummary.status}</span>
      <span>Tool preview: {reviewFeedback.toolPreviewSummary.status}</span>
      {reviewFeedback.checklist === null ? null : (
        <>
          <span>Security: {reviewFeedback.checklist.securityReviewStatus}</span>
          <span>Production gate: {reviewFeedback.checklist.productionGateStatus}</span>
          {reviewFeedback.checklist.safeSummary === null ? null : (
            <span>{reviewFeedback.checklist.safeSummary}</span>
          )}
        </>
      )}
      {developerVisibleEvents.map((event) =>
        event.safeMessage === null ? null : <span key={event.id}>{event.safeMessage}</span>,
      )}
    </section>
  );
}

function McpServerSubmissionCard({
  reviewFeedback,
  submission,
  submitting,
  validationRuns,
  onEdit,
  onSubmit,
  onRunValidation,
}: {
  readonly reviewFeedback: DeveloperReviewFeedbackDetail | undefined;
  readonly submission: McpServerSubmission;
  readonly submitting: boolean;
  readonly validationRuns: readonly McpEndpointValidationRun[];
  readonly onEdit: () => void;
  readonly onSubmit: () => void;
  readonly onRunValidation: (endpointSubmissionId: string) => void;
}) {
  return (
    <article
      aria-label={`${submission.mcpServerDisplayName} MCP server submission`}
      className="pc-connector-card"
    >
      <span className="pc-card-top pc-card-top-between">
        <span className="pc-card-copy">
          <span className="eyebrow">{submission.providerSlug}</span>
          <h3>{submission.mcpServerDisplayName}</h3>
          <span className="pc-card-description">
            {submission.description ?? 'No MCP description yet.'}
          </span>
        </span>
        <span className={getSubmissionBadgeClassName(submission.status)}>
          {formatSubmissionStatus(submission.status)}
        </span>
      </span>
      <span className="pc-card-top">
        <span className="pc-badge">{submission.mcpServerSlug}</span>
        <span className="pc-badge">{submission.authBoundary}</span>
        {submission.categorySlug === null ? null : (
          <span className="pc-badge">{submission.categorySlug}</span>
        )}
      </span>
      <section
        className="pc-card-stack"
        aria-label={`${submission.mcpServerDisplayName} endpoints`}
      >
        {submission.endpoints.map((endpoint) => {
          const latestRun = getLatestValidationRun(validationRuns, endpoint.id);
          return (
            <div className="pc-inline-detail" key={endpoint.id}>
              <strong>{endpoint.environment}</strong>
              <span>{endpoint.endpointHost}</span>
              <span>{endpoint.endpointPath}</span>
              <span>{endpoint.transport}</span>
              <span>{endpoint.authType}</span>
              {latestRun === undefined ? null : (
                <span className={getValidationBadgeClassName(latestRun.status)}>
                  Validation: {latestRun.status}
                </span>
              )}
              {endpoint.hasAuthConfigRef ? (
                <span className="pc-badge">auth config masked</span>
              ) : null}
              {endpoint.hasAuthMetadata ? (
                <span className="pc-badge">auth metadata masked</span>
              ) : null}
              {endpoint.hasAuthSecret ? (
                <span className="pc-badge pc-badge-warning">secret present</span>
              ) : null}
              {isValidatableEndpoint(submission, endpoint) ? (
                <button
                  className="auth-secondary-action"
                  disabled={submitting}
                  onClick={() => onRunValidation(endpoint.id)}
                  type="button"
                >
                  Run endpoint validation
                </button>
              ) : null}
            </div>
          );
        })}
      </section>
      {submission.reviewComment === null ? null : (
        <span className="pc-badge pc-badge-warning">MCP Nexus feedback available</span>
      )}
      <DeveloperReviewFeedbackPanel reviewFeedback={reviewFeedback} />
      <div className="connector-actions">
        {isEditableMcpSubmission(submission) ? (
          <button className="auth-secondary-action" onClick={onEdit} type="button">
            Edit MCP submission
          </button>
        ) : null}
        {isEditableMcpSubmission(submission) ? (
          <button
            className="auth-primary-action"
            disabled={submitting}
            onClick={onSubmit}
            type="button"
          >
            {submitting ? 'Submitting MCP' : 'Submit MCP for MCP Nexus review'}
          </button>
        ) : null}
      </div>
    </article>
  );
}

interface McpServerSubmissionFormState {
  readonly mode: 'create' | 'edit';
  readonly submissionId: string | null;
  readonly providerId: string;
  readonly mcpServerSlug: string;
  readonly mcpServerDisplayName: string;
  readonly description: string;
  readonly categorySlug: string;
  readonly authBoundary: 'provider' | 'mcp_server';
  readonly endpointEnvironment: 'local' | 'dev' | 'uat' | 'prod';
  readonly endpointUrl: string;
  readonly endpointTransport: 'streamable_http' | 'sse';
  readonly endpointAuthType: 'none' | 'oauth2';
  readonly endpointAuthConfigRef: string;
  readonly endpointAuthMetadataJson: string;
  readonly endpointAuthSecret: string;
  readonly endpointStatus: 'draft' | 'active' | 'disabled' | 'archived';
}

function McpServerSubmissionForm({
  formState,
  memberships,
  submitting,
  onCancel,
  onChange,
  onSubmit,
}: {
  readonly formState: McpServerSubmissionFormState;
  readonly memberships: readonly DeveloperSessionResponse['memberships'][number][];
  readonly submitting: boolean;
  readonly onCancel: () => void;
  readonly onChange: (state: McpServerSubmissionFormState) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="pc-admin-form" onSubmit={onSubmit}>
      <div className="section-head">
        <div>
          <p className="eyebrow">MCP server</p>
          <h3>
            {formState.mode === 'create'
              ? 'Create MCP server submission'
              : 'Edit MCP server submission'}
          </h3>
          {formState.mode === 'edit' ? (
            <p>Endpoint URL is write-only. Re-enter it before saving endpoint changes.</p>
          ) : null}
        </div>
      </div>
      <div className="pc-admin-form-grid">
        <label>
          Provider
          <select
            disabled={formState.mode === 'edit'}
            value={formState.providerId}
            onChange={(event) => onChange({ ...formState, providerId: event.currentTarget.value })}
          >
            {memberships.map((membership) => (
              <option key={membership.id} value={membership.providerId}>
                {membership.providerDisplayName}
              </option>
            ))}
          </select>
        </label>
        <label>
          MCP server slug
          <input
            required
            value={formState.mcpServerSlug}
            onChange={(event) =>
              onChange({ ...formState, mcpServerSlug: event.currentTarget.value })
            }
          />
        </label>
        <label>
          MCP server display name
          <input
            required
            value={formState.mcpServerDisplayName}
            onChange={(event) =>
              onChange({ ...formState, mcpServerDisplayName: event.currentTarget.value })
            }
          />
        </label>
        <label>
          MCP description
          <textarea
            value={formState.description}
            onChange={(event) => onChange({ ...formState, description: event.currentTarget.value })}
          />
        </label>
        <label>
          MCP category slug
          <input
            value={formState.categorySlug}
            onChange={(event) =>
              onChange({ ...formState, categorySlug: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Auth boundary
          <select
            value={formState.authBoundary}
            onChange={(event) =>
              onChange({
                ...formState,
                authBoundary:
                  event.currentTarget.value === 'mcp_server' ? 'mcp_server' : 'provider',
              })
            }
          >
            <option value="provider">Provider</option>
            <option value="mcp_server">MCP server</option>
          </select>
        </label>
        <label>
          Endpoint environment
          <select
            value={formState.endpointEnvironment}
            onChange={(event) =>
              onChange({
                ...formState,
                endpointEnvironment: toEndpointEnvironment(event.currentTarget.value),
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
            required
            value={formState.endpointUrl}
            onChange={(event) => onChange({ ...formState, endpointUrl: event.currentTarget.value })}
          />
        </label>
        <label>
          Endpoint transport
          <select
            value={formState.endpointTransport}
            onChange={(event) =>
              onChange({
                ...formState,
                endpointTransport: event.currentTarget.value === 'sse' ? 'sse' : 'streamable_http',
              })
            }
          >
            <option value="streamable_http">streamable_http</option>
            <option value="sse">sse</option>
          </select>
        </label>
        <label>
          Endpoint auth type
          <select
            value={formState.endpointAuthType}
            onChange={(event) =>
              onChange({
                ...formState,
                endpointAuthType: event.currentTarget.value === 'oauth2' ? 'oauth2' : 'none',
              })
            }
          >
            <option value="none">none</option>
            <option value="oauth2">oauth2</option>
          </select>
        </label>
        <label>
          Endpoint auth config ref
          <input
            value={formState.endpointAuthConfigRef}
            onChange={(event) =>
              onChange({ ...formState, endpointAuthConfigRef: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Endpoint auth metadata JSON
          <textarea
            value={formState.endpointAuthMetadataJson}
            onChange={(event) =>
              onChange({ ...formState, endpointAuthMetadataJson: event.currentTarget.value })
            }
          />
        </label>
        <label>
          Endpoint auth secret
          <input
            type="password"
            value={formState.endpointAuthSecret}
            onChange={(event) =>
              onChange({ ...formState, endpointAuthSecret: event.currentTarget.value })
            }
          />
        </label>
      </div>
      <div className="connector-actions">
        <button className="auth-primary-action" disabled={submitting} type="submit">
          {formState.mode === 'create' ? 'Save MCP draft' : 'Save MCP changes'}
        </button>
        <button className="auth-secondary-action" onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    </form>
  );
}

function emptyProviderSubmissionForm(providerId: string): ProviderSubmissionFormState {
  return {
    mode: 'create',
    submissionId: null,
    providerId,
    providerDisplayName: '',
    description: '',
    supportEmail: '',
    supportUrl: '',
    businessWebsiteUrl: '',
    documentationUrl: '',
    categorySlug: '',
    businessMetadataJson: '{}',
  };
}

function getMarketplaceServerOptions(
  submissions: readonly McpServerSubmission[],
  providerId: string,
): readonly (McpServerSubmission & { readonly mcpServerId: string })[] {
  return submissions.filter(
    (submission): submission is McpServerSubmission & { readonly mcpServerId: string } =>
      submission.providerId === providerId && submission.mcpServerId !== null,
  );
}

function isValidMarketplaceServerSelection(
  formState: MarketplaceListingFormState,
  submissions: readonly McpServerSubmission[],
): boolean {
  return getMarketplaceServerOptions(submissions, formState.providerId).some(
    (submission) => submission.mcpServerId === formState.mcpServerId,
  );
}

function emptyMarketplaceListingForm(
  membership: DeveloperSessionResponse['memberships'][number] | undefined,
  mcpServerSubmission: (McpServerSubmission & { readonly mcpServerId: string }) | undefined,
): MarketplaceListingFormState {
  return {
    mode: 'create',
    listingId: '',
    providerId: membership?.providerId ?? '',
    mcpServerId: mcpServerSubmission?.mcpServerId ?? '',
    title: mcpServerSubmission?.mcpServerDisplayName ?? '',
    slug: mcpServerSubmission?.mcpServerSlug ?? '',
    shortDescription: mcpServerSubmission?.description ?? '',
    longDescription: mcpServerSubmission?.description ?? '',
    categorySlugs: mcpServerSubmission?.categorySlug ?? '',
    tags: '',
    targetEnvironments: 'local',
    documentationUrl: '',
    supportUrl: '',
    termsUrl: '',
    privacyUrl: '',
    logoAssetRef: '',
    screenshotAssetRefs: '',
    securityReviewRequired: false,
  };
}

function editMarketplaceListingForm(
  listing: DeveloperMarketplaceListing,
): MarketplaceListingFormState {
  return {
    mode: 'edit',
    listingId: listing.id,
    providerId: listing.providerId,
    mcpServerId: listing.mcpServerId,
    title: listing.title,
    slug: listing.slug,
    shortDescription: listing.shortDescription,
    longDescription: listing.longDescription,
    categorySlugs: listing.categorySlugs.join(', '),
    tags: listing.tags.join(', '),
    targetEnvironments: listing.targetEnvironments.join(', '),
    documentationUrl: listing.documentationUrl ?? '',
    supportUrl: listing.supportUrl ?? '',
    termsUrl: listing.termsUrl ?? '',
    privacyUrl: listing.privacyUrl ?? '',
    logoAssetRef: listing.logoAssetRef ?? '',
    screenshotAssetRefs: listing.screenshotAssetRefs.join(', '),
    securityReviewRequired: listing.securityReviewRequired,
  };
}

function emptyMcpServerSubmissionForm(
  membership: DeveloperSessionResponse['memberships'][number] | undefined,
): McpServerSubmissionFormState {
  return {
    mode: 'create',
    submissionId: null,
    providerId: membership?.providerId ?? '',
    mcpServerSlug: '',
    mcpServerDisplayName: '',
    description: '',
    categorySlug: '',
    authBoundary: 'provider',
    endpointEnvironment: 'uat',
    endpointUrl: '',
    endpointTransport: 'streamable_http',
    endpointAuthType: 'oauth2',
    endpointAuthConfigRef:
      membership === undefined ? '' : `provider-auth-config:${membership.providerSlug}`,
    endpointAuthMetadataJson: '{}',
    endpointAuthSecret: '',
    endpointStatus: 'draft',
  };
}

function editMcpServerSubmissionForm(
  submission: McpServerSubmission,
): McpServerSubmissionFormState {
  const endpoint = submission.endpoints[0];
  return {
    mode: 'edit',
    submissionId: submission.id,
    providerId: submission.providerId,
    mcpServerSlug: submission.mcpServerSlug,
    mcpServerDisplayName: submission.mcpServerDisplayName,
    description: submission.description ?? '',
    categorySlug: submission.categorySlug ?? '',
    authBoundary: submission.authBoundary,
    endpointEnvironment: endpoint?.environment ?? 'uat',
    endpointUrl: '',
    endpointTransport: endpoint?.transport ?? 'streamable_http',
    endpointAuthType: endpoint?.authType ?? 'oauth2',
    endpointAuthConfigRef: '',
    endpointAuthMetadataJson: '{}',
    endpointAuthSecret: '',
    endpointStatus: endpoint?.status ?? 'draft',
  };
}

function editProviderSubmissionForm(submission: ProviderSubmission): ProviderSubmissionFormState {
  return {
    mode: 'edit',
    submissionId: submission.id,
    providerId: submission.providerId,
    providerDisplayName: submission.providerDisplayName,
    description: submission.description ?? '',
    supportEmail: submission.supportEmail,
    supportUrl: submission.supportUrl ?? '',
    businessWebsiteUrl: submission.businessWebsiteUrl ?? '',
    documentationUrl: submission.documentationUrl ?? '',
    categorySlug: submission.categorySlug ?? '',
    businessMetadataJson: JSON.stringify(submission.businessMetadata, null, 2),
  };
}

function toProviderSubmissionInput(
  formState: ProviderSubmissionFormState,
):
  | { readonly status: 'valid'; readonly input: ProviderSubmissionDraftInput }
  | { readonly status: 'invalid'; readonly message: string } {
  const metadata = parseBusinessMetadata(formState.businessMetadataJson);
  if (metadata.status === 'invalid') {
    return metadata;
  }

  return {
    status: 'valid',
    input: {
      providerDisplayName: formState.providerDisplayName.trim(),
      description: nullableTrimmedText(formState.description),
      supportEmail: formState.supportEmail.trim(),
      supportUrl: nullableTrimmedText(formState.supportUrl),
      businessWebsiteUrl: nullableTrimmedText(formState.businessWebsiteUrl),
      documentationUrl: nullableTrimmedText(formState.documentationUrl),
      categorySlug: nullableTrimmedText(formState.categorySlug),
      businessMetadata: metadata.value,
    },
  };
}

function toMarketplaceListingInput(formState: MarketplaceListingFormState):
  | {
      readonly status: 'valid';
      readonly input:
        | CreateDeveloperMarketplaceListingDraftInput
        | DeveloperMarketplaceListingDraftInput;
    }
  | { readonly status: 'invalid'; readonly message: string } {
  const categorySlugs = commaSeparatedValues(formState.categorySlugs);
  const targetEnvironments = commaSeparatedValues(formState.targetEnvironments);
  if (
    formState.title.trim().length === 0 ||
    formState.slug.trim().length === 0 ||
    formState.shortDescription.trim().length === 0 ||
    formState.longDescription.trim().length === 0 ||
    categorySlugs.length === 0 ||
    targetEnvironments.length === 0
  ) {
    return {
      status: 'invalid',
      message: 'Marketplace listing title, copy, category, and environment are required.',
    };
  }

  const draftInput: DeveloperMarketplaceListingDraftInput = {
    title: formState.title.trim(),
    slug: formState.slug.trim(),
    shortDescription: formState.shortDescription.trim(),
    longDescription: formState.longDescription.trim(),
    categorySlugs,
    tags: commaSeparatedValues(formState.tags),
    targetEnvironments,
    documentationUrl: nullableTrimmedText(formState.documentationUrl),
    supportUrl: nullableTrimmedText(formState.supportUrl),
    termsUrl: nullableTrimmedText(formState.termsUrl),
    privacyUrl: nullableTrimmedText(formState.privacyUrl),
    logoAssetRef: nullableTrimmedText(formState.logoAssetRef),
    screenshotAssetRefs: commaSeparatedValues(formState.screenshotAssetRefs),
    securityReviewRequired: formState.securityReviewRequired,
  };

  if (formState.mode === 'edit') {
    return { status: 'valid', input: draftInput };
  }

  if (formState.providerId.trim().length === 0 || formState.mcpServerId.trim().length === 0) {
    return { status: 'invalid', message: 'Provider and MCP server are required.' };
  }

  return {
    status: 'valid',
    input: {
      providerId: formState.providerId,
      mcpServerId: formState.mcpServerId,
      ...draftInput,
    },
  };
}

function toMcpServerSubmissionInput(
  formState: McpServerSubmissionFormState,
):
  | { readonly status: 'valid'; readonly input: McpServerSubmissionDraftInput }
  | { readonly status: 'invalid'; readonly message: string } {
  const authMetadata = parseAuthMetadata(formState.endpointAuthMetadataJson);
  if (authMetadata.status === 'invalid') {
    return authMetadata;
  }

  return {
    status: 'valid',
    input: {
      mcpServerSlug: formState.mcpServerSlug.trim(),
      mcpServerDisplayName: formState.mcpServerDisplayName.trim(),
      description: nullableTrimmedText(formState.description),
      categorySlug: nullableTrimmedText(formState.categorySlug),
      authBoundary: formState.authBoundary,
      endpoints: [
        {
          environment: formState.endpointEnvironment,
          endpointUrl: formState.endpointUrl.trim(),
          transport: formState.endpointTransport,
          authType: formState.endpointAuthType,
          authConfigRef:
            formState.endpointAuthType === 'none'
              ? null
              : nullableTrimmedText(formState.endpointAuthConfigRef),
          authMetadata: authMetadata.value,
          authSecret: nullableTrimmedText(formState.endpointAuthSecret),
          status: formState.endpointStatus,
        },
      ],
    },
  };
}

function parseBusinessMetadata(value: string):
  | { readonly status: 'valid'; readonly value: Record<string, unknown> }
  | {
      readonly status: 'invalid';
      readonly message: string;
    } {
  try {
    const parsed: unknown = JSON.parse(value.trim().length === 0 ? '{}' : value);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return { status: 'valid', value: parsed as Record<string, unknown> };
    }
  } catch {
    // Fall through to the safe user-facing validation message below.
  }

  return {
    status: 'invalid',
    message: 'Business metadata must be a JSON object.',
  };
}

function parseAuthMetadata(value: string):
  | { readonly status: 'valid'; readonly value: Record<string, unknown> }
  | {
      readonly status: 'invalid';
      readonly message: string;
    } {
  try {
    const parsed: unknown = JSON.parse(value.trim().length === 0 ? '{}' : value);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return { status: 'valid', value: parsed as Record<string, unknown> };
    }
  } catch {
    // Fall through to the safe user-facing validation message below.
  }

  return {
    status: 'invalid',
    message: 'Endpoint auth metadata must be a JSON object.',
  };
}

function nullableTrimmedText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function commaSeparatedValues(value: string): readonly string[] {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function isEditableSubmission(submission: ProviderSubmission): boolean {
  return submission.status === 'draft' || submission.status === 'changes_requested';
}

function isEditableMarketplaceListing(listing: DeveloperMarketplaceListing): boolean {
  return (
    listing.status === 'draft' ||
    listing.status === 'changes_requested' ||
    listing.status === 'rejected' ||
    listing.status === 'unpublished'
  );
}

function isSubmittableMarketplaceListing(listing: DeveloperMarketplaceListing): boolean {
  return (
    listing.status === 'draft' ||
    listing.status === 'changes_requested' ||
    listing.status === 'rejected'
  );
}

function isEditableMcpSubmission(submission: McpServerSubmission): boolean {
  return submission.status === 'draft' || submission.status === 'changes_requested';
}

function isValidatableEndpoint(
  submission: McpServerSubmission,
  endpoint: McpEndpointSubmission,
): boolean {
  const submissionAllowsValidation =
    submission.status === 'draft' ||
    submission.status === 'changes_requested' ||
    submission.status === 'submitted';
  const endpointAllowsValidation = endpoint.status === 'draft' || endpoint.status === 'active';
  return submissionAllowsValidation && endpointAllowsValidation;
}

async function loadValidationRunsBySubmissionId(
  submissions: readonly McpServerSubmission[],
): Promise<ValidationRunsBySubmissionId> {
  const entries = await Promise.all(
    submissions.map(async (submission) => {
      const result = await listMcpEndpointValidationRuns(submission.id);
      return [submission.id, result.validationRuns] as const;
    }),
  );

  return Object.fromEntries(entries);
}

async function loadToolPreviewRunsBySubmissionId(
  submissions: readonly McpServerSubmission[],
): Promise<ToolPreviewRunsBySubmissionId> {
  const entries = await Promise.all(
    submissions.map(async (submission) => {
      const result = await listMcpToolPreviewRuns(submission.id);
      return [submission.id, result.previewRuns] as const;
    }),
  );
  return Object.fromEntries(entries);
}

function toReviewFeedbackByResource(
  reviews: readonly DeveloperReviewFeedbackDetail[],
): ReviewFeedbackByResourceKey {
  return Object.fromEntries(
    reviews.map((review) => [
      getReviewFeedbackKey(review.item.resourceType, review.item.resourceId),
      review,
    ]),
  );
}

function getReviewFeedbackKey(
  resourceType: DeveloperReviewFeedbackDetail['item']['resourceType'],
  resourceId: string,
): string {
  return `${resourceType}:${resourceId}`;
}

function getLatestValidationRun(
  runs: readonly McpEndpointValidationRun[],
  endpointSubmissionId: string,
): McpEndpointValidationRun | undefined {
  return runs
    .filter((run) => run.endpointSubmissionId === endpointSubmissionId)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
}

function formatSubmissionStatus(status: string): string {
  return status.replaceAll('_', ' ');
}

function formatDisplayStatus(status: string): string {
  const formatted = status.replaceAll('_', ' ');
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function getSubmissionBadgeClassName(status: ProviderSubmission['status']): string {
  if (status === 'approved') return 'pc-badge pc-badge-success';
  if (status === 'rejected' || status === 'changes_requested') return 'pc-badge pc-badge-warning';
  return 'pc-badge';
}

function getMarketplaceListingBadgeClassName(
  status: DeveloperMarketplaceListing['status'],
): string {
  if (status === 'approved' || status === 'published') return 'pc-badge pc-badge-success';
  if (status === 'rejected' || status === 'changes_requested' || status === 'unpublished') {
    return 'pc-badge pc-badge-warning';
  }
  return 'pc-badge';
}

function getValidationBadgeClassName(
  status: McpEndpointValidationRun['status'] | 'not run',
): string {
  if (status === 'passed') return 'pc-badge pc-badge-success';
  if (status === 'failed' || status === 'blocked') return 'pc-badge pc-badge-warning';
  return 'pc-badge';
}

function safeJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function toNullableFormString(value: FormDataEntryValue | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function toSuggestedRiskLevel(
  value: FormDataEntryValue | null,
): McpToolPreviewSuggestedRiskLevel | null {
  if (
    value === 'low' ||
    value === 'medium' ||
    value === 'high' ||
    value === 'restricted' ||
    value === 'unknown'
  ) {
    return value;
  }

  return null;
}

function toSuggestedDefaultPermission(
  value: FormDataEntryValue | null,
): McpToolPreviewSuggestedDefaultPermission | null {
  if (value === 'deny' || value === 'allow_after_connection') {
    return value;
  }

  return null;
}

function toEndpointEnvironment(value: string): McpServerSubmissionFormState['endpointEnvironment'] {
  if (value === 'local' || value === 'dev' || value === 'prod') return value;
  return 'uat';
}

function ProviderAnalyticsReportStatus({
  reportState,
}: {
  readonly reportState: ProviderAnalyticsReportState;
}) {
  if (reportState.status === 'idle') return null;

  if (reportState.status === 'loading') {
    return <p className="muted">Loading provider analytics report summary</p>;
  }

  if (reportState.status === 'error') {
    return (
      <p className="form-error" role="alert">
        {reportState.message}
      </p>
    );
  }

  return (
    <section className="pc-card-stack" aria-label="Provider analytics report summary">
      <span className="pc-card-top pc-card-top-between">
        <span>Report type</span>
        <strong>{formatAnalyticsLabel(reportState.report.report.kind)}</strong>
      </span>
      <span className="pc-card-top pc-card-top-between">
        <span>Format</span>
        <strong>{reportState.report.report.format}</strong>
      </span>
      <span className="pc-card-top pc-card-top-between">
        <span>Generated by</span>
        <strong>{formatAnalyticsLabel(reportState.report.report.generatedBy)}</strong>
      </span>
      <span className="pc-card-top pc-card-top-between">
        <span>Contains user-level data</span>
        <strong>{reportState.report.report.containsUserLevelData ? 'yes' : 'no'}</strong>
      </span>
      <span className="pc-card-top pc-card-top-between">
        <span>Contains raw payloads</span>
        <strong>{reportState.report.report.containsRawPayloads ? 'yes' : 'no'}</strong>
      </span>
      <span className="pc-card-top pc-card-top-between">
        <span>Contains secrets</span>
        <strong>{reportState.report.report.containsSecrets ? 'yes' : 'no'}</strong>
      </span>
    </section>
  );
}

function hasProviderAnalyticsSuppression(summary: ProviderAnalyticsSummary): boolean {
  return (
    summary.privacy.suppressed ||
    summary.totals.suppressed === true ||
    summary.latencyBands.suppressed === true ||
    summary.validationHealth.suppressed ||
    summary.denialReasons.some((reason) => reason.suppressed) ||
    summary.buckets.some((bucket) => bucket.suppressed)
  );
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

function formatAnalyticsLabel(value: string): string {
  return value
    .split('_')
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatAnalyticsDate(value: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(new Date(value));
}

function formatNullableAnalyticsDate(value: string | null): string {
  return value === null ? 'Not run yet' : formatAnalyticsDate(value);
}

function MetricCard({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="pc-stat-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function toLoadErrorState(error: unknown): LoadState {
  const message = getDeveloperApiErrorMessage(error);

  if (error instanceof DeveloperApiError && error.statusCode === 401) {
    return { status: 'sign-in', message };
  }

  if (error instanceof DeveloperApiError && error.statusCode === 403) {
    return {
      status: 'denied',
      message,
      ...(error.reason === undefined ? {} : { reason: error.reason }),
    };
  }

  return { status: 'unavailable', message };
}

function getInitials(label: string): string {
  return label
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
