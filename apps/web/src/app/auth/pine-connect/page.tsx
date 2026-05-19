import {
  isSafeAuthRedirectUri,
  isSafeAuthReturnTo,
  isSafeAuthScopeValue,
} from '@pine-connect/auth/auth-url-policy';
import {
  getPublicApiBaseUrl,
  getPublicAppBaseUrl,
  getPublicAuthMode,
} from '../../../lib/public-runtime-config.js';

type SearchParamValue = string | string[] | undefined;

type PineConnectAuthPageProps = {
  searchParams: Promise<Record<string, SearchParamValue>>;
};

const DEFAULT_CLIENT_NAME = 'AI client';
const DEFAULT_SCOPE = 'mcp:tools.read mcp:tools.call';
const API_CLIENT_TYPES = new Set(['chatgpt', 'claude', 'local_test', 'unknown']);

function firstValue(value: SearchParamValue): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

function resolveClientType(clientName: string, clientType: string | undefined): string {
  if (clientType && API_CLIENT_TYPES.has(clientType)) {
    return clientType;
  }

  return inferClientType(clientName);
}

function resolveLocalDevClientType(clientName: string, clientType: string): string {
  if (API_CLIENT_TYPES.has(clientType)) {
    return clientType;
  }

  return inferClientType(clientName);
}

function inferClientType(clientName: string): string {
  const normalizedClientName = clientName.toLowerCase();

  if (normalizedClientName.includes('chatgpt') || normalizedClientName.includes('openai')) {
    return 'chatgpt';
  }

  if (normalizedClientName.includes('claude') || normalizedClientName.includes('anthropic')) {
    return 'claude';
  }

  return 'unknown';
}

function resolveSafePageReturnTo(
  value: string | undefined,
  apiBaseUrl: string,
  appBaseUrl: string,
): string {
  if (!value) {
    return '';
  }

  const candidate = value.trim();
  return candidate && isSafeAuthReturnTo({ appBaseUrl, apiPublicUrl: apiBaseUrl }, candidate)
    ? candidate
    : '';
}

function resolveSafePageScope(value: string | undefined): string {
  if (!value) {
    return DEFAULT_SCOPE;
  }

  const candidateValue = value.trim();
  return candidateValue && isSafeAuthScopeValue(candidateValue) ? candidateValue : DEFAULT_SCOPE;
}

function resolveSafePageRedirectUri(value: string | undefined): string {
  if (!value) {
    return '';
  }
  const candidate = value.trim();
  return candidate && isSafeAuthRedirectUri(candidate) ? candidate : '';
}

function buildKeycloakStartUrl(
  apiBaseUrl: string,
  mode: 'login' | 'register',
  fields: {
    clientName: string;
    clientType: string;
    redirectUri: string;
    scope: string;
    returnTo: string;
    forceLogin: boolean;
  },
): string {
  const params = new URLSearchParams({
    mode,
    client_name: fields.clientName,
    client_type: fields.clientType,
    scope: fields.scope,
  });
  if (fields.redirectUri) {
    params.set('redirect_uri', fields.redirectUri);
  }
  if (fields.returnTo) {
    params.set('return_to', fields.returnTo);
  }
  if (mode === 'login' && fields.forceLogin) {
    params.set('prompt', 'login');
  }

  return `${apiBaseUrl}/auth/keycloak/start?${params.toString()}`;
}

export default async function PineConnectAuthPage({ searchParams }: PineConnectAuthPageProps) {
  const params = await searchParams;
  const apiBaseUrl = getPublicApiBaseUrl();
  const appBaseUrl = getPublicAppBaseUrl();
  const publicAuthMode = getPublicAuthMode();
  const clientName = firstValue(params.client_name) ?? DEFAULT_CLIENT_NAME;
  const redirectUri = resolveSafePageRedirectUri(firstValue(params.redirect_uri));
  const scope = resolveSafePageScope(firstValue(params.scope));
  const returnTo = resolveSafePageReturnTo(firstValue(params.return_to), apiBaseUrl, appBaseUrl);
  const forceLogin = firstValue(params.force_login) === 'true';
  const clientType = resolveClientType(clientName, firstValue(params.client_type));
  const localDevClientType = resolveLocalDevClientType(clientName, clientType);
  const preservedFields = {
    clientName,
    clientType,
    redirectUri,
    scope,
    returnTo,
    forceLogin,
  };

  return (
    <main className="auth-shell">
      <section
        className="auth-workspace pc-auth-card mn-auth-context-card"
        aria-label="MCP Nexus authorization"
      >
        <header className="auth-header">
          <p className="eyebrow">Secure MCP authorization</p>
          <h1>Connect MCP Nexus</h1>
          <p>Continue with MCP Nexus to review this request and choose how to authenticate.</p>
        </header>

        <section className="pc-auth-summary" aria-label="Authorization request summary">
          <p className="mn-auth-context-title">Authorization request</p>
          <article>
            <span>Client</span>
            <strong>{clientName}</strong>
          </article>
          <article>
            <span>Scopes</span>
            <strong>{scope}</strong>
          </article>
        </section>
        <p className="mn-auth-context-note">
          Keycloak keeps credentials, MFA, and password reset outside MCP Nexus.
        </p>

        {publicAuthMode === 'keycloak' ? (
          <section className="auth-actions" aria-label="Account actions">
            <a
              className="auth-primary-action"
              href={buildKeycloakStartUrl(apiBaseUrl, 'login', preservedFields)}
            >
              <AuthActionIcon name="lock" />
              <span>Sign in</span>
            </a>
            <a
              className="auth-secondary-action"
              href={buildKeycloakStartUrl(apiBaseUrl, 'register', preservedFields)}
            >
              <AuthActionIcon name="user-plus" />
              <span>Create account</span>
            </a>
          </section>
        ) : null}

        {publicAuthMode === 'dev' ? (
          <form className="dev-auth-form" action={`${apiBaseUrl}/auth/dev/continue`} method="post">
            <input type="hidden" name="redirectUri" value={redirectUri} />
            <input type="hidden" name="clientName" value={clientName} />
            <input type="hidden" name="clientType" value={localDevClientType} />
            <input type="hidden" name="requestedScopes" value={scope} />
            {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
            <button type="submit">
              <AuthActionIcon name="arrow" />
              <span>Continue as local test user</span>
            </button>
          </form>
        ) : null}
      </section>
    </main>
  );
}

function AuthActionIcon({ name }: { readonly name: 'arrow' | 'lock' | 'user-plus' }) {
  if (name === 'lock') {
    return (
      <svg aria-hidden="true" className="auth-action-icon" viewBox="0 0 24 24">
        <path d="M7 10V8a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h1Zm2 0h6V8a3 3 0 0 0-6 0v2Zm2 4v3h2v-3h-2Z" />
      </svg>
    );
  }

  if (name === 'user-plus') {
    return (
      <svg aria-hidden="true" className="auth-action-icon" viewBox="0 0 24 24">
        <path d="M15 10a4 4 0 1 0-4 4 4 4 0 0 0 4-4Zm-8 8c0-2.2 2.7-4 6-4s6 1.8 6 4v1H7v-1Zm12-7V8h-3V6h3V3h2v3h3v2h-3v3h-2Z" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" className="auth-action-icon" viewBox="0 0 24 24">
      <path d="M13.6 5.4 20.2 12l-6.6 6.6-1.4-1.4 4.2-4.2H4v-2h12.4l-4.2-4.2 1.4-1.4Z" />
    </svg>
  );
}
