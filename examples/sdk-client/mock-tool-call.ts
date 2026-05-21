import { McpNexusClient } from '@pine-connect/client';
import { createMockFetch, exampleClientOptions } from './mock-support.js';

const client = new McpNexusClient({
  ...exampleClientOptions,
  fetch: createMockFetch([
    {
      method: 'POST',
      path: '/mcp',
      body: {
        jsonrpc: '2.0',
        id: 'sdk-example-request',
        result: {
          content: [{ type: 'text', text: 'Echo response' }],
          structuredContent: { echoed: true },
        },
      },
    },
  ]),
});

async function main() {
  const result = await client.callTool({
    toolName: 'local_test__echo',
    arguments: { message: 'safe example input' },
  });

  console.log(result.structuredContent);
}

void main();
