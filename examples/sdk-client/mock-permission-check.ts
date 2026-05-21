import { McpNexusClient } from '@pine-connect/client';
import { createMockFetch, exampleClientOptions } from './mock-support.js';

const client = new McpNexusClient({
  ...exampleClientOptions,
  fetch: createMockFetch([
    {
      path: '/connectors/local-test/echo/permissions',
      body: {
        providerSlug: 'local-test',
        mcpServerSlug: 'echo',
        tools: [
          {
            wireName: 'local_test__echo',
            displayName: 'Echo',
            effectivePermission: 'allow',
            riskLevel: 'low',
          },
        ],
      },
    },
  ]),
});

async function main() {
  const permissions = await client.getPermissions('local-test', 'echo');
  const canCallEcho = permissions.tools.some(
    (tool) => tool.wireName === 'local_test__echo' && tool.effectivePermission === 'allow',
  );

  console.log(canCallEcho ? 'permission allowed' : 'permission blocked');
}

void main();
