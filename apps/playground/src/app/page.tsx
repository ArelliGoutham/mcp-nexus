import { loadPlaygroundRuntimeConfig } from '@pine-connect/playground';

import { PlaygroundWorkbench } from '../components/playground-workbench.js';
import { createPlaygroundWorkbenchModel } from '../lib/playground-workbench-model.js';

export const dynamic = 'force-dynamic';

const unsupportedProductionExecutionErrorMessage =
  'PLAYGROUND_ALLOW_PRODUCTION_EXECUTION=true is not supported in Slice 95; production execution must remain false.';

const loadPageRuntimeConfig = () => {
  try {
    return {
      config: loadPlaygroundRuntimeConfig(),
      productionExecutionRequested: false,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === unsupportedProductionExecutionErrorMessage
    ) {
      return {
        config: loadPlaygroundRuntimeConfig({
          ...process.env,
          PLAYGROUND_ALLOW_PRODUCTION_EXECUTION: 'false',
        }),
        productionExecutionRequested: true,
      };
    }

    throw error;
  }
};

export default function PlaygroundHomePage() {
  const { config, productionExecutionRequested } = loadPageRuntimeConfig();
  const model = createPlaygroundWorkbenchModel({
    enabled: config.enabled,
    executionMode: config.executionMode,
    allowProductionExecution: productionExecutionRequested || config.allowProductionExecution,
  });

  return <PlaygroundWorkbench model={model} />;
}
