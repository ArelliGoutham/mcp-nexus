import type { PlaygroundRuntimeConfig } from '@pine-connect/playground';

import { loadPlaygroundRouteConfig } from './playground-route-config.js';
import {
  createPlaygroundEvidenceService,
  type PlaygroundEvidenceService,
} from './playground-evidence-service.js';
import { createPlaygroundRunStore, type PlaygroundRunStore } from './playground-run-store.js';
import {
  assertPlaygroundRunRuntimeGate,
  createPlaygroundRunService,
  type PlaygroundRunService,
} from './playground-run-service.js';

type PlaygroundRouteRuntimeState = {
  routeStore: PlaygroundRunStore | undefined;
  routeStoreKey: string | undefined;
};

const routeRuntimeStateKey = Symbol.for('mcp-nexus.playground.route-runtime-state');

const createRouteRuntimeState = (): PlaygroundRouteRuntimeState => ({
  routeStore: undefined,
  routeStoreKey: undefined,
});

const getRouteRuntimeState = (): PlaygroundRouteRuntimeState => {
  const globalScope = globalThis as typeof globalThis & {
    [routeRuntimeStateKey]?: PlaygroundRouteRuntimeState;
  };
  let state = globalScope[routeRuntimeStateKey];

  if (!state) {
    state = createRouteRuntimeState();
    globalScope[routeRuntimeStateKey] = state;
  }

  return state;
};

const defaultRouteMaxRuns = 1_000;
const maxRouteRuns = 10_000;

const parseRouteMaxRuns = (rawValue: string | undefined): number => {
  if (rawValue === undefined || rawValue.trim() === '') {
    return defaultRouteMaxRuns;
  }

  const parsedValue = Number.parseInt(rawValue, 10);

  if (!Number.isSafeInteger(parsedValue) || String(parsedValue) !== rawValue) {
    return defaultRouteMaxRuns;
  }

  if (parsedValue < 1 || parsedValue > maxRouteRuns) {
    return defaultRouteMaxRuns;
  }

  return parsedValue;
};

const routeStoreKeyForConfig = (config: PlaygroundRuntimeConfig, maxRuns: number): string =>
  `maxRunSteps:${config.maxRunSteps}:maxRuns:${maxRuns}`;

const getRouteStore = (config: PlaygroundRuntimeConfig, maxRuns: number): PlaygroundRunStore => {
  const state = getRouteRuntimeState();
  const nextStoreKey = routeStoreKeyForConfig(config, maxRuns);

  if (!state.routeStore || state.routeStoreKey !== nextStoreKey) {
    state.routeStore = createPlaygroundRunStore({
      maxRunSteps: config.maxRunSteps,
      maxRuns,
    });
    state.routeStoreKey = nextStoreKey;
  }

  return state.routeStore;
};

export const assertPlaygroundRouteRuntimeAvailable = (
  config: PlaygroundRuntimeConfig = loadPlaygroundRouteConfig(),
): PlaygroundRuntimeConfig => {
  assertPlaygroundRunRuntimeGate(config);

  return config;
};

export const createPlaygroundRouteRunService = (
  config: PlaygroundRuntimeConfig = loadPlaygroundRouteConfig(),
  maxRuns: number = parseRouteMaxRuns(process.env.PLAYGROUND_MAX_RUNS),
): PlaygroundRunService =>
  createPlaygroundRunService({
    config,
    store: getRouteStore(config, maxRuns),
  });

export const createPlaygroundRouteEvidenceService = (
  config: PlaygroundRuntimeConfig = loadPlaygroundRouteConfig(),
  maxRuns: number = parseRouteMaxRuns(process.env.PLAYGROUND_MAX_RUNS),
): PlaygroundEvidenceService =>
  createPlaygroundEvidenceService({
    config,
    store: getRouteStore(config, maxRuns),
  });

export const resetPlaygroundRouteRuntimeForTests = (): void => {
  const state = getRouteRuntimeState();
  state.routeStore = undefined;
  state.routeStoreKey = undefined;
};
