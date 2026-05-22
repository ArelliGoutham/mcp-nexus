import type { PlaygroundWorkbenchModel } from '../lib/playground-workbench-model.js';

type PlaygroundWorkbenchProps = {
  model: PlaygroundWorkbenchModel;
};

const formatJson = (value: unknown) => JSON.stringify(value, null, 2);

export function PlaygroundWorkbench({ model }: PlaygroundWorkbenchProps) {
  const previewOnlyDescriptionId = 'playground-preview-only-description';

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
            {model.executionModeDetail} Controls and run/export actions are preview-only until
            server routes are added.
          </p>
        </div>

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
            defaultValue={model.selectedScenarioId}
            disabled
            aria-describedby={previewOnlyDescriptionId}
          >
            {model.scenarios.map((scenario) => (
              <option key={scenario.id} value={scenario.id}>
                {scenario.label}
              </option>
            ))}
          </select>
          <p>{model.scenario.summary}</p>
          <ol className="playground-step-list">
            {model.scenario.steps.map((step) => (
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
          <label htmlFor="playground-actor-context">Actor context</label>
          <select
            id="playground-actor-context"
            defaultValue={model.actorContext.id}
            disabled
            aria-describedby={previewOnlyDescriptionId}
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
            defaultValue={model.connector.id}
            disabled
            aria-describedby={previewOnlyDescriptionId}
          >
            <option value={model.connector.id}>{model.connector.label}</option>
          </select>
          <label htmlFor="playground-tool">Tool</label>
          <select
            id="playground-tool"
            defaultValue={model.tool.name}
            disabled
            aria-describedby={previewOnlyDescriptionId}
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
            disabled
            aria-disabled="true"
            aria-describedby={previewOnlyDescriptionId}
            aria-label="Export preview only; server routes are not implemented"
          >
            Export preview
          </button>
        </section>

        <div className="playground-actions" aria-label="Playground actions">
          <button
            type="button"
            disabled
            aria-disabled="true"
            aria-describedby={previewOnlyDescriptionId}
            aria-label="Run simulation preview only; server routes are not implemented"
          >
            Run simulation
          </button>
        </div>
      </section>
    </main>
  );
}
