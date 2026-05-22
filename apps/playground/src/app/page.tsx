import { loadPlaygroundRuntimeConfig } from '@pine-connect/playground';

export const dynamic = 'force-dynamic';

export default function PlaygroundHomePage() {
  const config = loadPlaygroundRuntimeConfig();
  const serviceState = config.enabled ? 'Enabled' : 'Disabled';
  const productionState = config.allowProductionExecution ? 'Allowed' : 'Blocked';

  return (
    <main className="playground-shell">
      <header className="playground-topbar">
        <a className="playground-brand" href="/" aria-label="MCP Nexus Playground home">
          <span className="playground-brand-mark">MN</span>
          <span>MCP Nexus Playground</span>
        </a>
        <nav className="playground-nav" aria-label="Playground sections">
          <a aria-current="page" href="/">
            Workbench
          </a>
          <a href="/">Scenarios</a>
          <a href="/">Evidence</a>
        </nav>
        <span className="playground-account-pill">Simulation service</span>
      </header>

      <section className="playground-workbench" aria-labelledby="playground-title">
        <div className="playground-hero">
          <p className="playground-eyebrow">MCP Nexus Playground</p>
          <h1 id="playground-title">Simulate MCP access before live execution</h1>
          <p className="playground-copy">
            Run safe MCP client, permission, and policy simulations from a standalone playground
            service. Sandbox execution remains disabled unless explicitly configured for local or
            mock targets.
          </p>
          <div className="playground-actions" aria-label="Playground actions">
            <button type="button">Start scenario</button>
            <button className="secondary" type="button">
              Review evidence
            </button>
          </div>
        </div>

        <dl className="playground-status-grid" aria-label="Playground runtime status">
          <div>
            <dt>Service</dt>
            <dd>{serviceState}</dd>
          </div>
          <div>
            <dt>Execution</dt>
            <dd>{config.executionMode}</dd>
          </div>
          <div>
            <dt>Production execution</dt>
            <dd>{productionState}</dd>
          </div>
        </dl>

        <section className="playground-panel-grid" aria-label="Workbench panels">
          <article className="playground-panel">
            <p className="playground-panel-kicker">Scenario</p>
            <h2>AI client authorization</h2>
            <p>Preview initialize, tools/list, and tools/call behavior before external clients run.</p>
          </article>
          <article className="playground-panel">
            <p className="playground-panel-kicker">Policy trace</p>
            <h2>Decision preview</h2>
            <p>Expose simulated allow, deny, confirmation, rate-limit, and kill-switch decisions.</p>
          </article>
          <article className="playground-panel">
            <p className="playground-panel-kicker">Evidence</p>
            <h2>Sanitized export</h2>
            <p>
              Generate bounded evidence without raw prompts, tool arguments, provider tokens, or
              cookies.
            </p>
          </article>
        </section>
      </section>
    </main>
  );
}
