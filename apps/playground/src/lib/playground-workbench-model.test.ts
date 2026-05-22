import { describe, expect, it } from 'vitest';

import { createPlaygroundWorkbenchModel } from './playground-workbench-model.js';

describe('createPlaygroundWorkbenchModel', () => {
  it('returns deterministic safe workbench defaults', () => {
    const model = createPlaygroundWorkbenchModel({
      enabled: false,
      executionMode: 'simulation',
      allowProductionExecution: false,
    });

    expect(model.selectedScenarioId).toBe('allowed-tools-call');
    expect(model.connector.id).toBe('mock_records_connector');
    expect(model.tool.name).toBe('mock_search_records');
    expect(model.tool.label).toBe('Mock search records');
    expect(model.disabledState.enabled).toBe(false);
    expect(model.decision.decision).toBe('playground_disabled');
    expect(model.decision.reasonCode).toBe('playground_disabled');
    expect(model.decision.safeSummary.toolName).toBe('mock_search_records');
    expect(model.decision.trace[0]?.metadata).toMatchObject({
      toolName: 'mock_search_records',
    });
    expect(JSON.stringify(model.jsonRpcPreview)).toContain('"name":"mock_search_records"');
    expect(JSON.stringify(model.scenario)).toContain('mock_search_records');
    expect(JSON.stringify(model.scenario)).toContain('mock_record_read');
    expect(JSON.stringify(model)).not.toContain('mock_record.search');
    expect(model.productionExecutionLabel).toBe('Production execution blocked');
    expect(model.executionModeLabel).toBe('Simulation preview');
    expect(model.executionModeTone).toBe('is-simulation');
    expect(model.evidencePreview.title).toBe('Synthetic evidence preview');
  });

  it('allows the configured synthetic scenario when the playground is enabled', () => {
    const model = createPlaygroundWorkbenchModel({
      enabled: true,
      executionMode: 'simulation',
      allowProductionExecution: false,
    });

    expect(model.disabledState.enabled).toBe(true);
    expect(model.decision.decision).toBe('allowed');
    expect(model.decision.reasonCode).toBe('permission_and_scope_allowed');
  });

  it('fails closed when production execution opt-in is attempted', () => {
    const model = createPlaygroundWorkbenchModel({
      enabled: true,
      executionMode: 'simulation',
      allowProductionExecution: true,
    });

    expect(model.productionExecutionLabel).toBe('Production execution rejected');
    expect(model.decision.decision).toBe('production_execution_blocked');
    expect(model.decision.reasonCode).toBe('production_execution_blocked');
    expect(model.decision.allowed).toBe(false);
    expect(model.decision.canExecute).toBe(false);
  });

  it('describes simulation and sandbox modes with distinct tones', () => {
    const simulationModel = createPlaygroundWorkbenchModel({
      enabled: true,
      executionMode: 'simulation',
      allowProductionExecution: false,
    });
    const sandboxModel = createPlaygroundWorkbenchModel({
      enabled: true,
      executionMode: 'sandbox',
      allowProductionExecution: false,
    });

    expect(simulationModel.executionModeLabel).toBe('Simulation preview');
    expect(simulationModel.executionModeTone).toBe('is-simulation');
    expect(simulationModel.executionModeDetail).toMatch(/read-only/i);
    expect(sandboxModel.executionModeLabel).toBe('Sandbox local/mock mode');
    expect(sandboxModel.executionModeTone).toBe('is-sandbox');
    expect(sandboxModel.executionModeDetail).toMatch(/local mock/i);
  });

  it('keeps model text free of secret-bearing values', () => {
    const model = createPlaygroundWorkbenchModel({
      enabled: false,
      executionMode: 'simulation',
      allowProductionExecution: false,
    });

    expect(JSON.stringify(model)).not.toMatch(
      /Bearer\s+|refresh[_-]?token|access[_-]?token|api[_-]?key|cookie:|postgres(?:ql)?:\/\/|redis(?:s)?:\/\//i,
    );
  });
});
