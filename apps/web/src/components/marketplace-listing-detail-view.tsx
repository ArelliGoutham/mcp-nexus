'use client';

import { useEffect, useState } from 'react';
import { getSession, type SessionResponse } from '../lib/connector-api-client.js';
import {
  getMarketplaceApiErrorMessage,
  getMarketplaceListingDetail,
  type MarketplaceListingDetail,
  type MarketplaceListingDetailResponse,
} from '../lib/marketplace-api-client.js';
import { McpNexusAccessStateCard } from './mcp-nexus/access-state-card.js';
import { UserPortalShell } from './user-portal-shell.js';

export function MarketplaceListingDetailView(props: {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
}) {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [detail, setDetail] = useState<LoadedMarketplaceListingDetail | null>(null);
  const [errorState, setErrorState] = useState<MarketplaceListingDetailError | null>(null);
  const routeDetail =
    detail !== null && matchesListingRoute(detail, props) ? detail.response : null;
  const errorMessage =
    errorState !== null && matchesListingRoute(errorState, props) ? errorState.message : null;

  useEffect(() => {
    let cancelled = false;
    setDetail(null);
    setErrorState(null);

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (nextSession.authenticated) {
          void getMarketplaceListingDetail(props.providerSlug, props.mcpServerSlug)
            .then((nextDetail) => {
              if (!cancelled) {
                if (!matchesListingRoute(nextDetail.listing, props)) {
                  setErrorState({
                    providerSlug: props.providerSlug,
                    mcpServerSlug: props.mcpServerSlug,
                    message: 'Pine Connect could not find that marketplace listing.',
                  });
                  return;
                }

                setDetail({
                  providerSlug: nextDetail.listing.providerSlug,
                  mcpServerSlug: nextDetail.listing.mcpServerSlug,
                  response: nextDetail,
                });
              }
            })
            .catch((error: unknown) => {
              if (!cancelled) {
                setErrorState({
                  providerSlug: props.providerSlug,
                  mcpServerSlug: props.mcpServerSlug,
                  message: getMarketplaceApiErrorMessage(error),
                });
              }
            });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setErrorState({
            providerSlug: props.providerSlug,
            mcpServerSlug: props.mcpServerSlug,
            message: getMarketplaceApiErrorMessage(error),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [props.providerSlug, props.mcpServerSlug]);

  if (errorMessage !== null) {
    if (isMarketplaceAccessDeniedMessage(errorMessage)) {
      return (
        <UserPortalShell activeSection="marketplace" currentUser={session?.user}>
          <McpNexusAccessStateCard
            actions={[
              { href: '/account', label: 'Switch account', variant: 'primary' },
              { href: '/marketplace', label: 'Marketplace' },
            ]}
            details={[
              { label: 'Required access', value: 'Marketplace access for this organization' },
              { label: 'Current surface', value: 'Marketplace listing detail' },
            ]}
            eyebrow="Marketplace"
            message={errorMessage}
            title="Marketplace access denied"
          />
        </UserPortalShell>
      );
    }

    return (
      <UserPortalShell activeSection="marketplace" currentUser={session?.user}>
        <p className="muted">{errorMessage}</p>
      </UserPortalShell>
    );
  }

  if (session === null) {
    return (
      <UserPortalShell activeSection="marketplace">
        <p className="muted">Loading marketplace listing</p>
      </UserPortalShell>
    );
  }

  if (!session.authenticated) {
    return (
      <UserPortalShell activeSection="marketplace">
        <header className="workspace-header">
          <p className="eyebrow">Account</p>
          <h2>Connect MCP Nexus</h2>
        </header>
        <a className="auth-primary-action" href="/auth/pine-connect">
          Sign in or create account
        </a>
      </UserPortalShell>
    );
  }

  if (routeDetail === null) {
    return (
      <UserPortalShell activeSection="marketplace" currentUser={session.user}>
        <p className="muted">Loading marketplace listing</p>
      </UserPortalShell>
    );
  }

  const listing = routeDetail.listing;
  const isConnectable = listing.availability.status === 'available';

  return (
    <UserPortalShell activeSection="marketplace" currentUser={session.user}>
      <header className="pc-detail-hero">
        <p className="eyebrow">{listing.providerDisplayName}</p>
        <h2>{listing.title}</h2>
        <p>{listing.shortDescription}</p>
      </header>

      <section className="connector-actions" aria-label="Marketplace listing actions">
        <a className="auth-primary-action" href={listing.connectorHref}>
          Connector
        </a>
        {isConnectable ? (
          <a className="auth-secondary-action" href={listing.connectHref}>
            Connect
          </a>
        ) : (
          <span className="auth-secondary-action" aria-disabled="true">
            Connect unavailable
          </span>
        )}
        <a className="auth-secondary-action" href={listing.permissionsHref}>
          Permissions
        </a>
      </section>

      <section className="pc-status-grid" aria-label="Marketplace listing metadata">
        <div className="pc-status-card">
          <span>Provider</span>
          <strong>{listing.providerDisplayName}</strong>
        </div>
        <div className="pc-status-card">
          <span>MCP server</span>
          <strong>{listing.mcpServerSlug}</strong>
        </div>
        <div className="pc-status-card">
          <span>Availability</span>
          <strong>{getAvailabilityLabel(listing.availability.status)}</strong>
        </div>
        <div className="pc-status-card">
          <span>Security review</span>
          <strong>{listing.securityReviewRequired ? 'Required' : 'Complete'}</strong>
        </div>
      </section>

      {(listing.badges ?? []).length === 0 ? null : (
        <section className="pc-card-section" aria-label="Marketplace verification badges">
          <header className="section-head">
            <div>
              <h3>Verification badges</h3>
              <p>Pine Connect reviewed trust signals for the scoped environment.</p>
            </div>
          </header>
          <div className="pc-card-stack">
            {(listing.badges ?? []).map((badge) => (
              <article className="pc-inline-detail" key={`${badge.key}:${badge.environment}`}>
                <span className="pc-badge pc-badge-success">
                  {formatBadgeLabel(badge.label, badge.environmentLabel)}
                </span>
                <span>{badge.summary}</span>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="pc-card-section" aria-label="Marketplace listing detail">
        <div className="section-head">
          <div>
            <h3>Overview</h3>
            <p>{listing.longDescription}</p>
          </div>
        </div>
        <div className="pc-card-top" aria-label="Categories and tags">
          {listing.categorySlugs.map((categorySlug) => (
            <span className="pc-badge pc-badge-accent" key={categorySlug}>
              {formatSlug(categorySlug)}
            </span>
          ))}
          {listing.tags.map((tag) => (
            <span className="pc-badge" key={tag}>
              {formatSlug(tag)}
            </span>
          ))}
        </div>
      </section>

      <section className="pc-status-grid" aria-label="Tool summary">
        <div className="pc-status-card">
          <span>Visible tools</span>
          <strong>{listing.toolSummary.visibleToolCount} visible</strong>
        </div>
        <div className="pc-status-card">
          <span>High-risk tools</span>
          <strong>{listing.toolSummary.highRiskToolCount} high risk</strong>
        </div>
        <div className="pc-status-card">
          <span>Published</span>
          <strong>{formatPublishedAt(listing.publishedAt)}</strong>
        </div>
        <div className="pc-status-card">
          <span>Environment</span>
          <strong>{listing.targetEnvironments.join(', ')}</strong>
        </div>
      </section>

      <MarketplaceLinks listing={listing} />
    </UserPortalShell>
  );
}

interface LoadedMarketplaceListingDetail {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly response: MarketplaceListingDetailResponse;
}

interface MarketplaceListingDetailError {
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly message: string;
}

function matchesListingRoute(
  value: { readonly providerSlug: string; readonly mcpServerSlug: string } | null,
  route: { readonly providerSlug: string; readonly mcpServerSlug: string },
): boolean {
  return (
    value !== null &&
    value.providerSlug === route.providerSlug &&
    value.mcpServerSlug === route.mcpServerSlug
  );
}

function isMarketplaceAccessDeniedMessage(message: string): boolean {
  const normalizedMessage = message.toLowerCase();
  return (
    normalizedMessage.includes('cannot access') ||
    normalizedMessage.includes('does not allow') ||
    normalizedMessage.includes('access denied')
  );
}

function MarketplaceLinks({ listing }: { readonly listing: MarketplaceListingDetail }) {
  const links = [
    ['Documentation', listing.documentationUrl],
    ['Support', listing.supportUrl],
    ['Terms', listing.termsUrl],
    ['Privacy', listing.privacyUrl],
  ] as const;
  const visibleLinks = links.flatMap(([label, href]) => (href === null ? [] : [{ href, label }]));

  if (visibleLinks.length === 0) {
    return null;
  }

  return (
    <section className="pc-card-section" aria-label="Marketplace listing links">
      <header className="section-head">
        <div>
          <h3>Resources</h3>
          <p>Provider resources for setup, support, and policy details.</p>
        </div>
      </header>
      <div className="connector-actions">
        {visibleLinks.map(({ href, label }) => (
          <a className="auth-secondary-action" href={href} key={label}>
            {label}
          </a>
        ))}
      </div>
    </section>
  );
}

function getAvailabilityLabel(status: MarketplaceListingDetail['availability']['status']): string {
  if (status === 'available') {
    return 'Available';
  }

  if (status === 'blocked_by_policy') {
    return 'Blocked by organization policy';
  }

  return 'Temporarily unavailable';
}

function formatSlug(value: string): string {
  return value.replaceAll('_', ' ');
}

function formatBadgeLabel(label: string, environmentLabel: string): string {
  return `${label} (${environmentLabel})`;
}

function formatPublishedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
