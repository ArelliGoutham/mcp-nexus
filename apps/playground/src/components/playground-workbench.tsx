'use client';

import { useMemo, useState } from 'react';

import type {
  PlaygroundApiSuccess,
  PlaygroundClientProfileId,
  PlaygroundEvidencePreviewResponse,
  PlaygroundRunResponse,
  PlaygroundStepResponse,
} from '../server/playground-api-contracts.js';
import type { PlaygroundApiErrorBody } from '../server/playground-api-errors.js';
import type { PlaygroundWorkbenchModel } from '../lib/playground-workbench-model.js';

type PlaygroundWorkbenchProps = {
  model: PlaygroundWorkbenchModel;
};

const formatJson = (value: unknown) => JSON.stringify(value, null, 2);

const clientProfileOptions = [
  {
    id: 'generic_mcp_client',
    label: 'Generic MCP client',
  },
  {
    id: 'claude_desktop_like',
    label: 'Claude Desktop-like',
  },
  {
    id: 'chatgpt_connector_like',
    label: 'ChatGPT connector-like',
  },
] as const satisfies readonly {
  readonly id: PlaygroundClientProfileId;
  readonly label: string;
}[];

type PlaygroundRunSummary = PlaygroundRunResponse['run'];
type PlaygroundStepSummary = PlaygroundStepResponse['step'];
type PlaygroundEvidencePreview = PlaygroundEvidencePreviewResponse['evidence'];

type PlaygroundUiError = {
  readonly message: string;
  readonly safeReason: string;
  readonly requestId?: string;
};

class PlaygroundUiRequestError extends Error {
  readonly safeReason: string;
  readonly requestId?: string;

  constructor(error: PlaygroundUiError) {
    super(error.message);
    this.name = 'PlaygroundUiRequestError';
    this.safeReason = error.safeReason;
    if (error.requestId !== undefined) {
      this.requestId = error.requestId;
    }
  }
}

const playgroundUiError = (
  message: string,
  safeReason: string,
  requestId?: string,
): PlaygroundUiError => {
  if (requestId === undefined) {
    return { message, safeReason };
  }

  return { message, safeReason, requestId };
};

const isPlaygroundErrorBody = (value: unknown): value is PlaygroundApiErrorBody => {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<PlaygroundApiErrorBody>;

  return (
    candidate.ok === false &&
    typeof candidate.requestId === 'string' &&
    candidate.error !== undefined &&
    typeof candidate.error.message === 'string' &&
    typeof candidate.error.safeReason === 'string'
  );
};

const isPlaygroundUiError = (value: unknown): value is PlaygroundUiError => {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<PlaygroundUiError>;

  return typeof candidate.message === 'string' && typeof candidate.safeReason === 'string';
};

const extractSafeError = (value: unknown): PlaygroundUiError => {
  if (value instanceof PlaygroundUiRequestError) {
    return playgroundUiError(value.message, value.safeReason, value.requestId);
  }

  if (isPlaygroundUiError(value)) {
    return value;
  }

  if (isPlaygroundErrorBody(value)) {
    return playgroundUiError(value.error.message, value.error.safeReason, value.requestId);
  }

  return {
    message: 'Playground request failed.',
    safeReason: 'The playground API returned an unexpected response.',
  };
};

const requestPlaygroundJson = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  });
  const body: unknown = await response.json();

  if (!response.ok || !body || typeof body !== 'object' || (body as { ok?: unknown }).ok !== true) {
    throw new PlaygroundUiRequestError(extractSafeError(body));
  }

  return (body as PlaygroundApiSuccess<T>).data;
};

export function PlaygroundWorkbench({ model }: PlaygroundWorkbenchProps) {
  const previewOnlyDescriptionId = 'playground-preview-only-description';
  const [selectedScenarioId, setSelectedScenarioId] = useState(model.selectedScenarioId);
  const [clientProfileId, setClientProfileId] =
    useState<PlaygroundClientProfileId>('generic_mcp_client');
  const [run, setRun] = useState<PlaygroundRunSummary | undefined>();
  const [steps, setSteps] = useState<PlaygroundStepSummary[]>([]);
  const [evidence, setEvidence] = useState<PlaygroundEvidencePreview | undefined>();
  const [error, setError] = useState<PlaygroundUiError | undefined>();
  const [busyAction, setBusyAction] = useState<'run' | 'evidence' | undefined>();
  const controlsEnabled = model.disabledState.enabled;
  const controlsDisabled = !controlsEnabled || busyAction !== undefined;
  const selectedScenario = useMemo(
    () => model.scenarios.find((scenario) => scenario.id === selectedScenarioId) ?? model.scenario,
    [model.scenario, model.scenarios, selectedScenarioId],
  );

  const resetRunState = () => {
    setRun(undefined);
    setSteps([]);
    setEvidence(undefined);
    setError(undefined);
  };

  const runSimulation = async () => {
    if (!controlsEnabled || busyAction !== undefined) {
      return;
    }

    setBusyAction('run');
    setError(undefined);

    try {
      const activeRun =
        run ??
        (
          await requestPlaygroundJson<PlaygroundRunResponse>('/api/playground/runs', {
            method: 'POST',
            body: JSON.stringify({
              scenarioId: selectedScenarioId,
              clientProfileId,
            }),
          })
        ).run;
      setRun(activeRun);

      const stepResult = await requestPlaygroundJson<PlaygroundStepResponse>(
        `/api/playground/runs/${encodeURIComponent(activeRun.id)}/steps`,
        {
          method: 'POST',
          body: JSON.stringify({
            action: 'simulate_next_step',
          }),
        },
      );

      setRun(stepResult.run);
      setSteps((currentSteps) => [...currentSteps, stepResult.step]);
      setEvidence(undefined);
    } catch (nextError) {
      setError(extractSafeError(nextError));
    } finally {
      setBusyAction(undefined);
    }
  };

  const exportEvidencePreview = async () => {
    if (!run || busyAction !== undefined) {
      return;
    }

    setBusyAction('evidence');
    setError(undefined);

    try {
      const evidenceResult = await requestPlaygroundJson<PlaygroundEvidencePreviewResponse>(
        `/api/playground/runs/${encodeURIComponent(run.id)}/evidence`,
      );

      setRun(evidenceResult.run);
      setEvidence(evidenceResult.evidence);
    } catch (nextError) {
      setError(extractSafeError(nextError));
    } finally {
      setBusyAction(undefined);
    }
  };

  return (
    <main className="playground-shell">
      <header className="playground-topbar">
        <a className="playground-brand" href="/" aria-label="MCP Nexus Playground home">
          <span className="playground-brand-mark" aria-hidden="true">
            MN
          </span>
          <span>MCP Nexus Playground</span>
        </a>
        <span className="playground-account-pill">Standalone simulation service</span>
      </header>

      <section
        className={`playground-workbench ${model.executionModeTone}`}
        aria-labelledby="playground-title"
      >
        <div className="playground-titlebar">
          <p className="playground-eyebrow">MCP Nexus Playground</p>
          <h1 id="playground-title">MCP simulation workbench</h1>
          <p className="playground-copy">
            Simulate client transcripts, connector policy decisions, and sanitized evidence without
            linking to existing portals or running production providers.
          </p>
          <dl className="playground-runtime-strip" aria-label="Playground runtime status">
            <div>
              <dt>Execution</dt>
              <dd>{model.executionMode}</dd>
            </div>
            <div>
              <dt>Preview</dt>
              <dd className={`playground-mode-pill ${model.executionModeTone}`}>
                {model.executionModeLabel}
              </dd>
            </div>
            <div>
              <dt>Runtime</dt>
              <dd>Fail closed</dd>
            </div>
          </dl>
          <p id={previewOnlyDescriptionId} className="playground-copy">
            {model.executionModeDetail}{' '}
            {controlsEnabled
              ? 'Create a local run, simulate the next deterministic step, then export sanitized evidence.'
              : 'Set PLAYGROUND_ENABLED=true to enable local run controls.'}
          </p>
        </div>

        {error ? (
          <section className="playground-panel playground-panel-alert" role="alert">
            <p className="playground-panel-kicker">Request status</p>
            <h2>{error.message}</h2>
            <p>{error.safeReason}</p>
            {error.requestId ? (
              <span className="playground-status-pill">{error.requestId}</span>
            ) : null}
          </section>
        ) : null}

        <section
          className="playground-panel playground-panel-alert"
          role="region"
          aria-label="Playground disabled state"
          aria-live="polite"
        >
          <p className="playground-panel-kicker">Access state</p>
          <h2>{model.disabledState.label}</h2>
          <p>{model.disabledState.detail}</p>
          <span className="playground-status-pill is-blocked">{model.productionExecutionLabel}</span>
        </section>

        <section className="playground-panel" role="region" aria-label="Scenario catalog">
          <p className="playground-panel-kicker">Scenario catalog</p>
          <h2>Selected scenario</h2>
          <label htmlFor="playground-scenario">Scenario</label>
          <select
            id="playground-scenario"
            value={selectedScenarioId}
            disabled={controlsDisabled}
            onChange={(event) => {
              setSelectedScenarioId(event.target.value);
              resetRunState();
            }}
            aria-describedby={controlsEnabled ? undefined : previewOnlyDescriptionId}
          >
            {model.scenarios.map((scenario) => (
              <option key={scenario.id} value={scenario.id}>
                {scenario.label}
              </option>
            ))}
          </select>
          <p>{selectedScenario.summary}</p>
          <ol className="playground-step-list">
            {selectedScenario.steps.map((step) => (
              <li key={step.id}>
                <span>{step.label}</span>
                <span>{step.expectedDecision}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="playground-panel" role="region" aria-label="Actor and context">
          <p className="playground-panel-kicker">Actor and context</p>
          <h2>Actor profile</h2>
          <label htmlFor="playground-client-profile">Client profile</label>
          <select
            id="playground-client-profile"
            value={clientProfileId}
            disabled={controlsDisabled}
            onChange={(event) => {
              setClientProfileId(event.target.value as PlaygroundClientProfileId);
              resetRunState();
            }}
            aria-describedby={controlsEnabled ? undefined : previewOnlyDescriptionId}
          >
            {clientProfileOptions.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.label}
              </option>
            ))}
          </select>
          <label htmlFor="playground-actor-context">Actor context</label>
          <select
            id="playground-actor-context"
            value={model.actorContext.id}
            disabled
            aria-describedby={previewOnlyDescriptionId}
            onChange={() => {}}
          >
            <option value={model.actorContext.id}>
              {model.actorContext.role} - {model.actorContext.permissionPosture}
            </option>
          </select>
          <dl className="playground-metadata-list">
            <div>
              <dt>Organization</dt>
              <dd>{model.actorContext.organizationLabel}</dd>
            </div>
            <div>
              <dt>Provider</dt>
              <dd>{model.environmentContext.providerProfile}</dd>
            </div>
            <div>
              <dt>Safety gates</dt>
              <dd>{model.environmentContext.safetyGates.join(', ')}</dd>
            </div>
          </dl>
        </section>

        <section className="playground-panel" role="region" aria-label="Connector and tool">
          <p className="playground-panel-kicker">Connector and tool</p>
          <h2>Tool target</h2>
          <label htmlFor="playground-connector">Connector</label>
          <select
            id="playground-connector"
            value={model.connector.id}
            disabled
            aria-describedby={previewOnlyDescriptionId}
            onChange={() => {}}
          >
            <option value={model.connector.id}>{model.connector.label}</option>
          </select>
          <label htmlFor="playground-tool">Tool</label>
          <select
            id="playground-tool"
            value={model.tool.name}
            disabled
            aria-describedby={previewOnlyDescriptionId}
            onChange={() => {}}
          >
            <option value={model.tool.name}>{model.tool.name}</option>
          </select>
          <dl className="playground-metadata-list">
            <div>
              <dt>Permission</dt>
              <dd>{model.tool.requiredPermission}</dd>
            </div>
            <div>
              <dt>Scope</dt>
              <dd>{model.tool.requiredProviderScopes.join(', ')}</dd>
            </div>
            <div>
              <dt>Risk</dt>
              <dd>{model.tool.riskLevel}</dd>
            </div>
          </dl>
        </section>

        <section
          className="playground-panel playground-panel-wide"
          role="region"
          aria-label="Simulated AI-client transcript"
        >
          <p className="playground-panel-kicker">Simulated AI-client transcript</p>
          <h2>Client transcript</h2>
          <p>{model.transcript.profile.summary}</p>
          <ol className="playground-transcript">
            {model.transcript.messages.map((message) => (
              <li key={message.label}>
                <span>{message.method}</span>
                <strong>{message.label}</strong>
              </li>
            ))}
          </ol>
        </section>

        <section
          className="playground-panel playground-panel-wide"
          role="region"
          aria-label="MCP JSON-RPC viewer"
        >
          <p className="playground-panel-kicker">MCP JSON-RPC viewer</p>
          <h2>Request and response preview</h2>
          <pre>{formatJson(model.jsonRpcPreview)}</pre>
        </section>

        <section className="playground-panel" role="region" aria-label="Policy decision trace">
          <p className="playground-panel-kicker">Policy decision trace</p>
          <h2>{model.decision.decision}</h2>
          <p className="playground-reason-code">{model.decision.reasonCode}</p>
          <p>{model.decision.explanation}</p>
          <ol className="playground-step-list" aria-label="Policy trace steps">
            {model.decision.trace.map((step) => (
              <li key={step.id}>
                <span>{step.gate}</span>
                <span>{step.outcome}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="playground-panel" role="region" aria-label="Evidence preview">
          <p className="playground-panel-kicker">Evidence preview</p>
          <h2>{model.evidencePreview.title}</h2>
          <p>{model.evidencePreview.summary}</p>
          <dl className="playground-metadata-list">
            <div>
              <dt>Trace count</dt>
              <dd>{model.evidencePreview.traceCount}</dd>
            </div>
            <div>
              <dt>Evidence type</dt>
              <dd>bounded synthetic summary</dd>
            </div>
          </dl>
          <button
            type="button"
            disabled={!run || busyAction !== undefined}
            onClick={() => {
              void exportEvidencePreview();
            }}
            aria-disabled={!run || busyAction !== undefined}
          >
            {busyAction === 'evidence' ? 'Exporting evidence...' : 'Export evidence preview'}
          </button>
          {evidence ? (
            <pre className="playground-evidence-output">{formatJson(evidence)}</pre>
          ) : null}
        </section>

        <section className="playground-panel" role="region" aria-label="Run timeline">
          <p className="playground-panel-kicker">Run timeline</p>
          <h2>{run ? `Run ${run.id}` : 'No run created'}</h2>
          <p>
            {run
              ? `${run.status} with ${run.stepCount} of ${run.maxSteps} step(s) recorded.`
              : 'Create a run to record deterministic simulation steps.'}
          </p>
          <ol className="playground-step-list">
            {steps.map((step) => (
              <li key={step.id}>
                <span>{step.label}</span>
                <span>{step.reasonCode}</span>
              </li>
            ))}
          </ol>
        </section>

        <div className="playground-actions" aria-label="Playground actions">
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => {
              void runSimulation();
            }}
            aria-disabled={controlsDisabled}
          >
            {busyAction === 'run' ? 'Running simulation...' : 'Run simulation'}
          </button>
        </div>
      </section>
    </main>
  );
}
