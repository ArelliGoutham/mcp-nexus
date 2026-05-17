'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AdminApiError,
  activateKillSwitch,
  deactivateKillSwitch,
  getAdminApiErrorMessage,
  getAdminSession,
  listRuntimeSafetyControls,
  upsertRateLimitPolicy,
  type AdminActivateKillSwitchInput,
  type AdminRuntimeSafetyControlsResponse,
  type AdminRuntimeSafetyKillSwitch,
  type AdminRuntimeSafetyKillSwitchScope,
  type AdminRuntimeSafetyRateLimitPolicy,
  type AdminRuntimeSafetyRateLimitScopeKind,
  type AdminRuntimeSafetyRiskClass,
  type AdminSessionResponse,
  type AdminUpsertRateLimitPolicyInput,
} from '../../lib/admin-api-client.js';
import { AdminAccessState } from './admin-access-state.js';
import { AdminShell } from './admin-shell.js';

interface LoadedRuntimeSafetyControls {
  readonly session: AdminSessionResponse;
  readonly controls: AdminRuntimeSafetyControlsResponse;
}

interface KillSwitchFormState {
  readonly scope: AdminRuntimeSafetyKillSwitchScope;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly endpointId: string;
  readonly toolWireName: string;
  readonly reason: string;
  readonly riskClass: AdminRuntimeSafetyRiskClass;
}

interface RateLimitPolicyFormState {
  readonly policyId: string;
  readonly riskClass: AdminRuntimeSafetyRiskClass;
  readonly scopeKind: AdminRuntimeSafetyRateLimitScopeKind;
  readonly providerSlug: string;
  readonly mcpServerSlug: string;
  readonly endpointId: string;
  readonly toolWireName: string;
  readonly limit: string;
  readonly windowSeconds: string;
  readonly active: boolean;
}

const emptyKillSwitchForm: KillSwitchFormState = {
  scope: 'provider',
  providerSlug: '',
  mcpServerSlug: '',
  endpointId: '',
  toolWireName: '',
  reason: '',
  riskClass: 'high',
};

const emptyRateLimitPolicyForm: RateLimitPolicyFormState = {
  policyId: '',
  riskClass: 'high',
  scopeKind: 'user_provider_mcp_tool',
  providerSlug: '',
  mcpServerSlug: '',
  endpointId: '',
  toolWireName: '',
  limit: '5',
  windowSeconds: '60',
  active: true,
};

/** Loads and renders runtime safety kill-switch and rate-limit admin controls. */
export function AdminRuntimeSafetyControls() {
  const [loadedControls, setLoadedControls] = useState<LoadedRuntimeSafetyControls | null>(null);
  const [accessState, setAccessState] = useState<{
    readonly kind: 'loading' | 'sign-in' | 'denied' | 'error';
    readonly message?: string;
  }>({ kind: 'loading' });
  const [killSwitchForm, setKillSwitchForm] = useState<KillSwitchFormState>(emptyKillSwitchForm);
  const [policyForm, setPolicyForm] =
    useState<RateLimitPolicyFormState>(emptyRateLimitPolicyForm);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationMessage, setMutationMessage] = useState<string | null>(null);
  const [submittingMutation, setSubmittingMutation] = useState(false);
  const [deactivatingKillSwitchId, setDeactivatingKillSwitchId] = useState<string | null>(null);

  const loadControls = useCallback(async () => {
    const session = await getAdminSession();
    const controls = await listRuntimeSafetyControls();
    return { session, controls };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialControls() {
      try {
        const nextControls = await loadControls();
        if (!cancelled) {
          setLoadedControls(nextControls);
          setPolicyForm(policyToForm(nextControls.controls.rateLimitPolicies[0]));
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

    void loadInitialControls();

    return () => {
      cancelled = true;
    };
  }, [loadControls]);

  async function refreshControls() {
    const nextControls = await loadControls();
    setLoadedControls(nextControls);
  }

  async function submitKillSwitchForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loadedControls === null || !canActivateKillSwitch(loadedControls.session)) return;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await activateKillSwitch(toActivateKillSwitchInput(killSwitchForm));
      await refreshControls();
      setMutationMessage('Kill switch activated.');
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  async function deactivateRuntimeKillSwitch(killSwitch: AdminRuntimeSafetyKillSwitch) {
    if (loadedControls === null || !canDeactivateKillSwitch(loadedControls.session)) return;

    setDeactivatingKillSwitchId(killSwitch.id);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await deactivateKillSwitch(killSwitch.id);
      await refreshControls();
      setMutationMessage('Kill switch deactivated.');
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setDeactivatingKillSwitchId(null);
    }
  }

  async function submitPolicyForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loadedControls === null || !canUpdatePolicy(loadedControls.session)) return;

    setSubmittingMutation(true);
    setMutationError(null);
    setMutationMessage(null);

    try {
      await upsertRateLimitPolicy(toUpsertRateLimitPolicyInput(policyForm));
      await refreshControls();
      setMutationMessage('Rate-limit policy saved.');
    } catch (error: unknown) {
      setMutationError(getAdminApiErrorMessage(error));
    } finally {
      setSubmittingMutation(false);
    }
  }

  if (loadedControls === null) {
    return (
      <AdminAccessState
        activeSection="security"
        kind={accessState.kind}
        message={accessState.message}
      />
    );
  }

  const { controls, session } = loadedControls;
  const activeKillSwitches = controls.killSwitches.filter((killSwitch) => killSwitch.active);
  const canActivate = canActivateKillSwitch(session);
  const canDeactivate = canDeactivateKillSwitch(session);
  const canUpdate = canUpdatePolicy(session);
  const capability = canActivate || canDeactivate || canUpdate ? 'Security controls' : 'Read-only';

  return (
    <AdminShell
      activeSection="security"
      adminAccess={session.adminAccess}
      currentUser={session.user}
      role={session.adminAccess.role}
    >
      <header className="workspace-header">
        <p className="eyebrow">Runtime controls</p>
        <h2>Runtime safety</h2>
        <div className="connector-actions" aria-label="Runtime safety capability state">
          <span className={capability === 'Read-only' ? 'pc-badge' : 'pc-badge pc-badge-success'}>
            {capability}
          </span>
          <span className="pc-badge">{controls.killSwitches.length} kill switches</span>
          <span className="pc-badge">{controls.rateLimitPolicies.length} policies</span>
        </div>
      </header>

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

      <section className="connector-section" aria-label="Active kill switches">
        <header className="section-head">
          <div>
            <p className="eyebrow">Kill switches</p>
            <h3>Active kill switches</h3>
          </div>
        </header>
        {activeKillSwitches.length === 0 ? (
          <p className="pc-card-description">No active kill switches.</p>
        ) : (
          <div className="pc-connector-grid">
            {activeKillSwitches.map((killSwitch) => (
              <article className="pc-connector-card pc-admin-card" key={killSwitch.id}>
                <div className="pc-card-top pc-card-top-between">
                  <div className="pc-card-copy">
                    <h4 className="pc-entity-title">{killSwitch.scope}</h4>
                    <p className="pc-card-description">{formatKillSwitchScope(killSwitch)}</p>
                  </div>
                  <span className="pc-badge pc-badge-warning">{killSwitch.environment}</span>
                </div>
                <div className="pc-card-top" aria-label={`${killSwitch.id} scope`}>
                  <span className="pc-badge">{killSwitch.providerSlug}</span>
                  {killSwitch.mcpServerSlug === null ? null : (
                    <span className="pc-badge">{killSwitch.mcpServerSlug}</span>
                  )}
                  {killSwitch.endpointId === null ? null : (
                    <span className="pc-badge">{killSwitch.endpointId}</span>
                  )}
                  {killSwitch.toolWireName === null ? null : (
                    <span className="pc-badge">{killSwitch.toolWireName}</span>
                  )}
                </div>
                <button
                  className="auth-secondary-action pc-action-fit"
                  disabled={
                    !canDeactivate ||
                    deactivatingKillSwitchId === killSwitch.id ||
                    submittingMutation
                  }
                  type="button"
                  aria-label={`Deactivate ${killSwitch.scope} kill switch ${formatKillSwitchScope(
                    killSwitch,
                  )}`}
                  onClick={() => {
                    void deactivateRuntimeKillSwitch(killSwitch);
                  }}
                >
                  Deactivate
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <form
        className="pc-admin-form"
        onSubmit={(event) => {
          void submitKillSwitchForm(event);
        }}
      >
        <div className="section-head">
          <div>
            <p className="eyebrow">Activate</p>
            <h3>New kill switch</h3>
          </div>
        </div>
        <div className="pc-admin-form-grid">
          <label>
            Scope
            <select
              disabled={!canActivate || submittingMutation}
              value={killSwitchForm.scope}
              onChange={(event) =>
                setKillSwitchForm({
                  ...killSwitchForm,
                  scope: event.currentTarget.value as AdminRuntimeSafetyKillSwitchScope,
                })
              }
            >
              <option value="provider">provider</option>
              <option value="mcp_server">mcp_server</option>
              <option value="endpoint">endpoint</option>
              <option value="tool">tool</option>
            </select>
          </label>
          <label>
            Provider
            <input
              disabled={!canActivate || submittingMutation}
              required
              value={killSwitchForm.providerSlug}
              onChange={(event) =>
                setKillSwitchForm({ ...killSwitchForm, providerSlug: event.currentTarget.value })
              }
            />
          </label>
          <label>
            MCP server
            <input
              disabled={!canActivate || submittingMutation}
              value={killSwitchForm.mcpServerSlug}
              onChange={(event) =>
                setKillSwitchForm({ ...killSwitchForm, mcpServerSlug: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Endpoint ID
            <input
              disabled={!canActivate || submittingMutation}
              value={killSwitchForm.endpointId}
              onChange={(event) =>
                setKillSwitchForm({ ...killSwitchForm, endpointId: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Tool wire name
            <input
              disabled={!canActivate || submittingMutation}
              value={killSwitchForm.toolWireName}
              onChange={(event) =>
                setKillSwitchForm({ ...killSwitchForm, toolWireName: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Risk class
            <select
              disabled={!canActivate || submittingMutation}
              value={killSwitchForm.riskClass}
              onChange={(event) =>
                setKillSwitchForm({
                  ...killSwitchForm,
                  riskClass: event.currentTarget.value as AdminRuntimeSafetyRiskClass,
                })
              }
            >
              <RiskClassOptions />
            </select>
          </label>
          <label>
            Reason
            <textarea
              disabled={!canActivate || submittingMutation}
              required
              value={killSwitchForm.reason}
              onChange={(event) =>
                setKillSwitchForm({ ...killSwitchForm, reason: event.currentTarget.value })
              }
            />
          </label>
        </div>
        <button
          className="auth-primary-action pc-action-fit"
          disabled={!canActivate || submittingMutation}
          type="submit"
        >
          Activate kill switch
        </button>
      </form>

      <section className="connector-section" aria-label="Rate-limit policy workspace">
        <header className="section-head">
          <div>
            <p className="eyebrow">Rate limits</p>
            <h3>Rate-limit policies</h3>
          </div>
        </header>
        {controls.rateLimitPolicies.length === 0 ? (
          <p className="pc-card-description">No rate-limit policies returned.</p>
        ) : (
          <div className="pc-admin-table-wrap">
            <table className="pc-admin-table" aria-label="Rate-limit policies">
              <thead>
                <tr>
                  <th scope="col">Environment</th>
                  <th scope="col">Risk class</th>
                  <th scope="col">Scope</th>
                  <th scope="col">Limit</th>
                  <th scope="col">Window</th>
                  <th scope="col">State</th>
                </tr>
              </thead>
              <tbody>
                {controls.rateLimitPolicies.map((policy) => (
                  <tr key={policy.id}>
                    <td>{policy.environment}</td>
                    <td>{policy.riskClass}</td>
                    <td>{policy.scopeKind}</td>
                    <td>{policy.limit}</td>
                    <td>{policy.windowSeconds}s</td>
                    <td>{policy.active ? 'active' : 'inactive'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <form
        className="pc-admin-form"
        onSubmit={(event) => {
          void submitPolicyForm(event);
        }}
      >
        <div className="section-head">
          <div>
            <p className="eyebrow">Policy</p>
            <h3>Update rate limit</h3>
          </div>
        </div>
        <div className="pc-admin-form-grid">
          <label>
            Policy ID
            <input
              disabled={!canUpdate || submittingMutation}
              value={policyForm.policyId}
              onChange={(event) =>
                setPolicyForm({ ...policyForm, policyId: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Scope
            <select
              disabled={!canUpdate || submittingMutation}
              value={policyForm.scopeKind}
              onChange={(event) =>
                setPolicyForm({
                  ...policyForm,
                  scopeKind: event.currentTarget.value as AdminRuntimeSafetyRateLimitScopeKind,
                })
              }
            >
              <option value="user">user</option>
              <option value="user_provider">user_provider</option>
              <option value="user_provider_mcp">user_provider_mcp</option>
              <option value="user_provider_mcp_endpoint">user_provider_mcp_endpoint</option>
              <option value="user_provider_mcp_tool">user_provider_mcp_tool</option>
            </select>
          </label>
          <label>
            Risk class
            <select
              disabled={!canUpdate || submittingMutation}
              value={policyForm.riskClass}
              onChange={(event) =>
                setPolicyForm({
                  ...policyForm,
                  riskClass: event.currentTarget.value as AdminRuntimeSafetyRiskClass,
                })
              }
            >
              <RiskClassOptions />
            </select>
          </label>
          <label>
            Provider
            <input
              disabled={!canUpdate || submittingMutation}
              value={policyForm.providerSlug}
              onChange={(event) =>
                setPolicyForm({ ...policyForm, providerSlug: event.currentTarget.value })
              }
            />
          </label>
          <label>
            MCP server
            <input
              disabled={!canUpdate || submittingMutation}
              value={policyForm.mcpServerSlug}
              onChange={(event) =>
                setPolicyForm({ ...policyForm, mcpServerSlug: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Endpoint ID
            <input
              disabled={!canUpdate || submittingMutation}
              value={policyForm.endpointId}
              onChange={(event) =>
                setPolicyForm({ ...policyForm, endpointId: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Tool wire name
            <input
              disabled={!canUpdate || submittingMutation}
              value={policyForm.toolWireName}
              onChange={(event) =>
                setPolicyForm({ ...policyForm, toolWireName: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Limit
            <input
              disabled={!canUpdate || submittingMutation}
              min="1"
              required
              type="number"
              value={policyForm.limit}
              onChange={(event) =>
                setPolicyForm({ ...policyForm, limit: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Window seconds
            <input
              disabled={!canUpdate || submittingMutation}
              min="1"
              required
              type="number"
              value={policyForm.windowSeconds}
              onChange={(event) =>
                setPolicyForm({ ...policyForm, windowSeconds: event.currentTarget.value })
              }
            />
          </label>
          <label>
            Active
            <select
              disabled={!canUpdate || submittingMutation}
              value={policyForm.active ? 'true' : 'false'}
              onChange={(event) =>
                setPolicyForm({ ...policyForm, active: event.currentTarget.value === 'true' })
              }
            >
              <option value="true">active</option>
              <option value="false">inactive</option>
            </select>
          </label>
        </div>
        <button
          className="auth-primary-action pc-action-fit"
          disabled={!canUpdate || submittingMutation}
          type="submit"
        >
          Save rate-limit policy
        </button>
      </form>
    </AdminShell>
  );
}

function RiskClassOptions() {
  return (
    <>
      <option value="low">low</option>
      <option value="medium">medium</option>
      <option value="high">high</option>
      <option value="restricted">restricted</option>
      <option value="unknown">unknown</option>
    </>
  );
}

function canActivateKillSwitch(session: AdminSessionResponse): boolean {
  return session.adminAccess.canActivateRuntimeSafetyKillSwitch === true;
}

function canDeactivateKillSwitch(session: AdminSessionResponse): boolean {
  return session.adminAccess.canDeactivateRuntimeSafetyKillSwitch === true;
}

function canUpdatePolicy(session: AdminSessionResponse): boolean {
  return session.adminAccess.canUpdateRuntimeSafetyPolicy === true;
}

function formatKillSwitchScope(killSwitch: AdminRuntimeSafetyKillSwitch): string {
  return [
    killSwitch.providerSlug,
    killSwitch.mcpServerSlug,
    killSwitch.endpointId,
    killSwitch.toolWireName,
  ]
    .filter((value): value is string => value !== null && value.length > 0)
    .join(' ');
}

function toActivateKillSwitchInput(form: KillSwitchFormState): AdminActivateKillSwitchInput {
  const optionalFields: {
    mcpServerSlug?: string;
    endpointId?: string;
    toolWireName?: string;
  } = {};
  const mcpServerSlug = form.mcpServerSlug.trim();
  const endpointId = form.endpointId.trim();
  const toolWireName = form.toolWireName.trim();

  if (mcpServerSlug.length > 0) optionalFields.mcpServerSlug = mcpServerSlug;
  if (endpointId.length > 0) optionalFields.endpointId = endpointId;
  if (toolWireName.length > 0) optionalFields.toolWireName = toolWireName;

  return {
    scope: form.scope,
    providerSlug: form.providerSlug.trim(),
    reason: form.reason.trim(),
    riskClass: form.riskClass,
    ...optionalFields,
  };
}

function toUpsertRateLimitPolicyInput(
  form: RateLimitPolicyFormState,
): AdminUpsertRateLimitPolicyInput {
  const optionalFields: {
    policyId?: string;
    providerSlug?: string;
    mcpServerSlug?: string;
    endpointId?: string;
    toolWireName?: string;
  } = {};
  const policyId = form.policyId.trim();
  const providerSlug = form.providerSlug.trim();
  const mcpServerSlug = form.mcpServerSlug.trim();
  const endpointId = form.endpointId.trim();
  const toolWireName = form.toolWireName.trim();

  if (policyId.length > 0) optionalFields.policyId = policyId;
  if (providerSlug.length > 0) optionalFields.providerSlug = providerSlug;
  if (mcpServerSlug.length > 0) optionalFields.mcpServerSlug = mcpServerSlug;
  if (endpointId.length > 0) optionalFields.endpointId = endpointId;
  if (toolWireName.length > 0) optionalFields.toolWireName = toolWireName;

  return {
    riskClass: form.riskClass,
    scopeKind: form.scopeKind,
    limit: Number.parseInt(form.limit, 10),
    windowSeconds: Number.parseInt(form.windowSeconds, 10),
    active: form.active,
    ...optionalFields,
  };
}

function policyToForm(
  policy: AdminRuntimeSafetyRateLimitPolicy | undefined,
): RateLimitPolicyFormState {
  if (policy === undefined) {
    return emptyRateLimitPolicyForm;
  }

  return {
    policyId: policy.id,
    riskClass: policy.riskClass,
    scopeKind: policy.scopeKind,
    providerSlug: policy.providerSlug ?? '',
    mcpServerSlug: policy.mcpServerSlug ?? '',
    endpointId: policy.endpointId ?? '',
    toolWireName: policy.toolWireName ?? '',
    limit: String(policy.limit),
    windowSeconds: String(policy.windowSeconds),
    active: policy.active,
  };
}
