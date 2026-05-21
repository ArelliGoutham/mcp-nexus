import { McpNexusClient, McpNexusError, serializeMcpNexusError } from '@pine-connect/client';
import { createMockFetch, exampleClientOptions } from './mock-support.js';

async function demonstrateError(status: number, error: string, retryAfter?: string) {
  const client = new McpNexusClient({
    ...exampleClientOptions,
    fetch: createMockFetch([
      {
        path: '/connectors/local-test/echo/permissions',
        status,
        body: { error },
        headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter },
      },
    ]),
  });

  try {
    await client.getPermissions('local-test', 'echo');
  } catch (caught) {
    if (caught instanceof McpNexusError) {
      console.log(serializeMcpNexusError(caught));
    }
  }
}

async function main() {
  await demonstrateError(409, 'provider_reconnect_required');
  await demonstrateError(428, 'high_risk_confirmation_required');
  await demonstrateError(429, 'rate_limited', '2');
}

void main();
