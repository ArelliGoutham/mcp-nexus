import { McpNexusClient } from '@pine-connect/client';
import { createMockFetch, exampleClientOptions } from './mock-support.js';

const client = new McpNexusClient({
  ...exampleClientOptions,
  fetch: createMockFetch([
    {
      path: '/connectors/catalog',
      body: {
        categories: [
          {
            categorySlug: 'commerce',
            providers: [
              {
                providerSlug: 'local-test',
                providerDisplayName: 'Local Test Provider',
                connectors: [
                  {
                    providerSlug: 'local-test',
                    providerDisplayName: 'Local Test Provider',
                    mcpServerSlug: 'echo',
                    mcpServerDisplayName: 'Echo MCP',
                    categorySlug: 'commerce',
                    description: 'Local mock connector for SDK examples.',
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  ]),
});

async function main() {
  const catalog = await client.listConnectors();
  console.log(catalog.categories[0]?.providers[0]?.connectors[0]?.mcpServerDisplayName);
}

void main();
