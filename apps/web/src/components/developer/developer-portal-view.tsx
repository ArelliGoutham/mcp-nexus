'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DeveloperApiError,
  getDeveloperApiErrorMessage,
  getDeveloperSession,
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
  return (
    <>
      <header className="workspace-header">
        <p className="eyebrow">Developer portal</p>
        <h2>Submissions</h2>
        <p>Provider submission forms arrive in Slice 37.</p>
      </header>
      <DeveloperSubmissionStatus providerCount={session.memberships.length} />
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

function DeveloperSubmissionStatus({ providerCount = 0 }: { readonly providerCount?: number }) {
  return (
    <section className="pc-connector-card" aria-label="Submission status overview">
      <div className="section-head">
        <div>
          <h3>Submission status overview</h3>
          <p>{providerCount} provider membership(s) ready for future submissions.</p>
        </div>
      </div>
      <section className="pc-stat-grid">
        <MetricCard label="Draft submissions" value="0" />
        <MetricCard label="Submitted for review" value="0" />
        <MetricCard label="Validation runs" value="0" />
        <MetricCard label="Approved changes" value="0" />
      </section>
    </section>
  );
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
