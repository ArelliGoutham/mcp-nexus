'use client';

/* eslint-disable @next/next/no-html-link-for-pages */
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { getSession, type SessionResponse } from '../lib/connector-api-client.js';
import {
  getMarketplaceApiErrorMessage,
  getMarketplaceListings,
  type MarketplaceListingFilters,
  type MarketplaceListingListResponse,
  type MarketplaceListingSummary,
} from '../lib/marketplace-api-client.js';
import { McpNexusAccessStateCard } from './mcp-nexus/access-state-card.js';
import { UserPortalShell } from './user-portal-shell.js';

const MARKETPLACE_PAGE_SIZE = 50;

export function MarketplaceListingGridView() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [listings, setListings] = useState<MarketplaceListingListResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const listingRequestSequence = useRef(0);
  const [filters, setFilters] = useState({
    query: '',
    providerSlug: '',
    categorySlug: '',
    tag: '',
  });

  useEffect(() => {
    let cancelled = false;

    void getSession()
      .then((nextSession) => {
        if (cancelled) return;
        setSession(nextSession);
        if (nextSession.authenticated) {
          const requestId = nextListingRequestId(listingRequestSequence);
          void getMarketplaceListings({
            limit: MARKETPLACE_PAGE_SIZE,
            offset: 0,
          })
            .then((nextListings) => {
              if (!cancelled && isLatestListingRequest(listingRequestSequence, requestId)) {
                setListings(nextListings);
              }
            })
            .catch((error: unknown) => {
              if (!cancelled && isLatestListingRequest(listingRequestSequence, requestId)) {
                setErrorMessage(getMarketplaceApiErrorMessage(error));
              }
            });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setErrorMessage(getMarketplaceApiErrorMessage(error));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleFilterSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const requestId = nextListingRequestId(listingRequestSequence);
    setErrorMessage(null);
    try {
      const nextListings = await getMarketplaceListings(toListingFilters(filters, 0));
      if (isLatestListingRequest(listingRequestSequence, requestId)) {
        setListings(nextListings);
      }
    } catch (error) {
      if (isLatestListingRequest(listingRequestSequence, requestId)) {
        setErrorMessage(getMarketplaceApiErrorMessage(error));
      }
    }
  }

  async function handlePageChange(offset: number): Promise<void> {
    const requestId = nextListingRequestId(listingRequestSequence);
    setErrorMessage(null);
    try {
      const nextListings = await getMarketplaceListings(
        toListingFilters(filters, Math.max(0, offset)),
      );
      if (isLatestListingRequest(listingRequestSequence, requestId)) {
        setListings(nextListings);
      }
    } catch (error) {
      if (isLatestListingRequest(listingRequestSequence, requestId)) {
        setErrorMessage(getMarketplaceApiErrorMessage(error));
      }
    }
  }

  if (errorMessage !== null) {
    if (isMarketplaceAccessDeniedMessage(errorMessage)) {
      return (
        <UserPortalShell activeSection="marketplace" currentUser={session?.user}>
          <McpNexusAccessStateCard
            actions={[
              { href: '/account', label: 'Switch account', variant: 'primary' },
              { href: '/connectors', label: 'Connector catalog' },
            ]}
            details={[
              { label: 'Required access', value: 'Marketplace access for this organization' },
              { label: 'Current surface', value: 'Marketplace listings' },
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
        <p className="muted">Loading marketplace</p>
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

  if (listings === null) {
    return (
      <UserPortalShell activeSection="marketplace" currentUser={session.user}>
        <p className="muted">Loading marketplace</p>
      </UserPortalShell>
    );
  }

  return (
    <UserPortalShell activeSection="marketplace" currentUser={session.user}>
      <header className="pc-hero-panel">
        <p className="eyebrow">Marketplace</p>
        <h2>Discover marketplace MCP services</h2>
        <p>
          Browse published MCP Nexus listings, review availability, and continue through the
          connector flows you already use for connection and permissions.
        </p>
        <div className="connector-actions" aria-label="Marketplace actions">
          <a className="auth-primary-action" href="#marketplace-listings">
            Browse listings
          </a>
          <a className="auth-secondary-action" href="/connectors">
            Connector catalog
          </a>
        </div>
      </header>

      <section className="pc-stat-grid" aria-label="Marketplace summary">
        <div className="pc-stat-card">
          <span>Visible listings</span>
          <strong>{listings.pagination.totalVisible}</strong>
        </div>
        <div className="pc-stat-card">
          <span>Shown</span>
          <strong>{listings.listings.length}</strong>
        </div>
        <div className="pc-stat-card">
          <span>Offset</span>
          <strong>{listings.pagination.offset}</strong>
        </div>
        <div className="pc-stat-card">
          <span>Page size</span>
          <strong>{listings.pagination.limit}</strong>
        </div>
      </section>

      <form className="pc-card-section" onSubmit={(event) => void handleFilterSubmit(event)}>
        <div className="section-head">
          <div>
            <h3>Search and filters</h3>
            <p>Find listings by service name, provider, category, or tag.</p>
          </div>
          <button className="auth-primary-action" type="submit">
            Apply filters
          </button>
        </div>
        <div className="pc-status-grid">
          <label className="pc-inline-detail">
            <span>Search marketplace</span>
            <input
              aria-label="Search marketplace"
              value={filters.query}
              onChange={(event) => setFilters({ ...filters, query: event.target.value })}
            />
          </label>
          <label className="pc-inline-detail">
            <span>Provider slug</span>
            <input
              aria-label="Provider slug"
              value={filters.providerSlug}
              onChange={(event) => setFilters({ ...filters, providerSlug: event.target.value })}
            />
          </label>
          <label className="pc-inline-detail">
            <span>Category slug</span>
            <input
              aria-label="Category slug"
              value={filters.categorySlug}
              onChange={(event) => setFilters({ ...filters, categorySlug: event.target.value })}
            />
          </label>
          <label className="pc-inline-detail">
            <span>Tag</span>
            <input
              aria-label="Tag"
              value={filters.tag}
              onChange={(event) => setFilters({ ...filters, tag: event.target.value })}
            />
          </label>
        </div>
      </form>

      <section className="connector-groups" id="marketplace-listings">
        <header className="section-head">
          <div>
            <h3>Marketplace listings</h3>
            <p>Published services available to your MCP Nexus workspace.</p>
          </div>
          {(listings.pagination.offset > 0 || listings.pagination.hasMore) && (
            <div className="connector-actions" aria-label="Marketplace pagination">
              {listings.pagination.offset > 0 && (
                <button
                  className="auth-secondary-action"
                  type="button"
                  onClick={() =>
                    void handlePageChange(listings.pagination.offset - listings.pagination.limit)
                  }
                >
                  Previous page
                </button>
              )}
              {listings.pagination.hasMore && (
                <button
                  className="auth-secondary-action"
                  type="button"
                  onClick={() =>
                    void handlePageChange(listings.pagination.offset + listings.pagination.limit)
                  }
                >
                  Next page
                </button>
              )}
            </div>
          )}
        </header>
        {listings.listings.length === 0 ? (
          <p className="muted">No marketplace listings are visible right now.</p>
        ) : (
          <div className="pc-connector-grid">
            {listings.listings.map((listing) => (
              <MarketplaceListingCard
                key={`${listing.providerSlug}/${listing.mcpServerSlug}`}
                listing={listing}
              />
            ))}
          </div>
        )}
      </section>
    </UserPortalShell>
  );
}

function MarketplaceListingCard({ listing }: { readonly listing: MarketplaceListingSummary }) {
  const isConnectable = listing.availability.status === 'available';

  return (
    <article className="pc-connector-card" aria-label={`Marketplace listing ${listing.title}`}>
      <span className="pc-card-top pc-card-top-between">
        <span className="pc-card-top">
          <span className="pc-entity-icon" aria-hidden="true">
            {getInitials(listing.title)}
          </span>
          <span>
            <strong className="pc-entity-title">{listing.title}</strong>
            <span className="pc-card-description">
              {listing.providerDisplayName} / {listing.mcpServerDisplayName}
            </span>
          </span>
        </span>
        <span className={isConnectable ? 'pc-badge pc-badge-success' : 'pc-badge pc-badge-warning'}>
          {getAvailabilityLabel(listing.availability.status)}
        </span>
      </span>
      <span className="pc-card-description">{listing.shortDescription}</span>
      {(listing.badges ?? []).length === 0 ? null : (
        <span className="pc-card-top" aria-label={`${listing.title} verification badges`}>
          {(listing.badges ?? []).map((badge) => (
            <span className="pc-badge pc-badge-success" key={`${badge.key}:${badge.environment}`}>
              {formatBadgeLabel(badge.label, badge.environmentLabel)}
            </span>
          ))}
        </span>
      )}
      <span className="pc-card-top" aria-label="Listing metadata">
        <span className="pc-badge pc-badge-accent">{listing.visibleToolCount} tool(s)</span>
        {listing.categorySlugs.map((categorySlug) => (
          <span className="pc-badge" key={categorySlug}>
            {formatSlug(categorySlug)}
          </span>
        ))}
        {listing.tags.slice(0, 3).map((tag) => (
          <span className="pc-badge" key={tag}>
            {formatSlug(tag)}
          </span>
        ))}
      </span>
      <span className="connector-actions">
        <a
          className="auth-primary-action"
          href={`/marketplace/${listing.providerSlug}/${listing.mcpServerSlug}`}
        >
          View listing
        </a>
        <a className="auth-secondary-action" href={listing.connectorHref}>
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
      </span>
    </article>
  );
}

function nextListingRequestId(sequence: { current: number }): number {
  sequence.current += 1;
  return sequence.current;
}

function isLatestListingRequest(sequence: { current: number }, requestId: number): boolean {
  return sequence.current === requestId;
}

function isMarketplaceAccessDeniedMessage(message: string): boolean {
  const normalizedMessage = message.toLowerCase();
  return (
    normalizedMessage.includes('cannot access') ||
    normalizedMessage.includes('does not allow') ||
    normalizedMessage.includes('access denied')
  );
}

function toListingFilters(
  filters: {
    readonly query: string;
    readonly providerSlug: string;
    readonly categorySlug: string;
    readonly tag: string;
  },
  offset: number,
): MarketplaceListingFilters {
  const query = filters.query.trim();
  const categorySlug = filters.categorySlug.trim();
  const tag = filters.tag.trim();
  const providerSlug = filters.providerSlug.trim();

  return {
    ...(query.length > 0 ? { query } : {}),
    ...(categorySlug.length > 0 ? { categorySlug } : {}),
    ...(tag.length > 0 ? { tag } : {}),
    ...(providerSlug.length > 0 ? { providerSlug } : {}),
    limit: MARKETPLACE_PAGE_SIZE,
    offset,
  };
}

function getAvailabilityLabel(status: MarketplaceListingSummary['availability']['status']): string {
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

function getInitials(displayName: string): string {
  return displayName
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
