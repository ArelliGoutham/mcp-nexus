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

let routeStore: PlaygroundRunStore | undefined;
let routeStoreKey: string | undefined;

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
  const nextStoreKey = routeStoreKeyForConfig(config, maxRuns);

  if (!routeStore || routeStoreKey !== nextStoreKey) {
    routeStore = createPlaygroundRunStore({
      maxRunSteps: config.maxRunSteps,
      maxRuns,
    });
    routeStoreKey = nextStoreKey;
  }

  return routeStore;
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
  routeStore = undefined;
  routeStoreKey = undefined;
};
