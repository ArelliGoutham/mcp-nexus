'use client';

import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  createProviderSubmissionDraft,
  DeveloperApiError,
  getDeveloperApiErrorMessage,
  getDeveloperSession,
  listProviderSubmissions,
  submitProviderSubmissionDraft,
  updateProviderSubmissionDraft,
  type ProviderSubmission,
  type ProviderSubmissionDraftInput,
  type DeveloperSessionResponse,
} from '../../lib/developer-api-client.js';
import {
  getConnectorApiErrorMessage,
  logoutKeycloakSession,
  logoutSession,
} from '../../lib/connector-api-client.js';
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

const onboardingChecklist = [
  'Provider profile',
  'MCP server submission',
  'Endpoint validation',
  'Tool discovery review',
  'Pine review',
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
        <header className="workspace-header">
          <p className="eyebrow">Developer portal</p>
          <h2>Developer sign-in required</h2>
          <p>{loadState.message}</p>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">
          Sign in to developer portal
        </a>
      </DeveloperShell>
    );
  }

  if (loadState.status === 'denied') {
    return (
      <DeveloperShell activeSection={activeSection}>
        <header className="workspace-header">
          <p className="eyebrow">Developer portal</p>
          <h2>Developer access denied</h2>
          <p>{loadState.message}</p>
          {loadState.reason === 'active_provider_membership_required' ? (
            <p className="muted">
              Ask a Pine Connect admin to activate your provider membership before continuing.
            </p>
          ) : null}
        </header>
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
          validation, and review handoff for Pine Connect approval.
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
            <p>
              Switch between providers you are currently authorized to prepare for onboarding.
            </p>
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
        <p>These provider memberships are active for your Pine Connect developer account.</p>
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
            <span className="pc-card-top" aria-label={`${membership.providerDisplayName} membership`}>
              <span className="pc-badge">{membership.membershipRole}</span>
            </span>
          </article>
        ))}
      </section>
    </>
  );
}

function DeveloperSubmissionsSection({ session }: { readonly session: DeveloperSessionResponse }) {
  const [submissionState, setSubmissionState] = useState<
    | { readonly status: 'loading' }
    | { readonly status: 'ready'; readonly submissions: readonly ProviderSubmission[] }
    | { readonly status: 'error'; readonly message: string }
  >({ status: 'loading' });
  const [formState, setFormState] = useState<ProviderSubmissionFormState | null>(null);
  const [mutationMessage, setMutationMessage] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  async function loadSubmissions(): Promise<void> {
    try {
      const result = await listProviderSubmissions();
      setSubmissionState({ status: 'ready', submissions: result.submissions });
    } catch (error) {
      setSubmissionState({ status: 'error', message: getDeveloperApiErrorMessage(error) });
    }
  }

  useEffect(() => {
    let cancelled = false;

    void listProviderSubmissions()
      .then((result) => {
        if (!cancelled) setSubmissionState({ status: 'ready', submissions: result.submissions });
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
      setMutationMessage('Provider submission sent for Pine review.');
      await loadSubmissions();
    } catch (error) {
      setMutationError(getDeveloperApiErrorMessage(error));
    } finally {
      setSubmittingId(null);
    }
  }

  const submissions = submissionState.status === 'ready' ? submissionState.submissions : [];
  const activeMemberships = session.memberships.filter((membership) => membership.status === 'active');

  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Provider submissions</h2>
        <p>
          Draft provider profile changes and send them to Pine review. Approved submissions update
          the controlled registry through admin policy.
        </p>
      </header>
      <div className="connector-actions">
        <button
          className="auth-primary-action"
          onClick={() => {
            setFormState(emptyProviderSubmissionForm(activeMemberships[0]?.providerId ?? ''));
            setMutationError(null);
            setMutationMessage(null);
          }}
          type="button"
        >
          New provider submission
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
          {submissions.map((submission) => (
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
                {submission.reviewComment === null ? null : (
                  <span className="pc-badge pc-badge-warning">Pine feedback available</span>
                )}
              </span>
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
                    {submittingId === submission.id ? 'Submitting' : 'Submit for Pine review'}
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      ) : null}
    </>
  );
}

function DeveloperValidationSection({ session }: { readonly session: DeveloperSessionResponse }) {
  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Validation</h2>
        <p>Validation jobs arrive in Slice 39.</p>
      </header>
      <section className="pc-stat-grid" aria-label="Validation readiness">
        <MetricCard label="Owned providers" value={String(session.memberships.length)} />
        <MetricCard label="Reachability checks" value="0" />
        <MetricCard label="Tool discovery runs" value="0" />
        <MetricCard label="Blocked issues" value="0" />
      </section>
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
      window.location.assign('/auth/pine-connect');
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
  const submittedCount = submissions.filter((submission) => submission.status === 'submitted').length;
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
          <h3>{formState.mode === 'create' ? 'Create provider submission' : 'Edit provider submission'}</h3>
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
                    : membership?.providerDisplayName ?? '',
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
            onChange={(event) =>
              onChange({ ...formState, description: event.currentTarget.value })
            }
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

function parseBusinessMetadata(
  value: string,
): { readonly status: 'valid'; readonly value: Record<string, unknown> } | {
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

function nullableTrimmedText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function isEditableSubmission(submission: ProviderSubmission): boolean {
  return submission.status === 'draft' || submission.status === 'changes_requested';
}

function formatSubmissionStatus(status: ProviderSubmission['status']): string {
  return status.replaceAll('_', ' ');
}

function getSubmissionBadgeClassName(status: ProviderSubmission['status']): string {
  if (status === 'approved') return 'pc-badge pc-badge-success';
  if (status === 'rejected' || status === 'changes_requested') return 'pc-badge pc-badge-warning';
  return 'pc-badge';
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
