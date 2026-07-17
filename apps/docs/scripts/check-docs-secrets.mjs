import { tsImport } from 'tsx/esm/api';

const { scanDocsForSecrets, scanSourceForSecrets } = await tsImport(
  '../src/lib/no-secrets-scan.ts',
  import.meta.url,
);

const structuredSecretCases = [
  'api_key=localSecretValue',
  'apiKey=localSecretValue',
  'api-key=localSecretValue',
  'access_token=realSecretValue',
  'accessToken=realSecretValue',
  'access-token=realSecretValue',
  'refresh_token=realRefreshValue',
  'refreshToken=realRefreshValue',
  'refresh-token=realRefreshValue',
  'client_secret=anotherSecretValue',
  'clientSecret=anotherSecretValue',
  'client-secret=anotherSecretValue',
  'provider_token=providerSecretValue',
  'providerToken=providerSecretValue',
  'provider-token=providerSecretValue',
  'auth_code=authCode12345',
  'authCode=authCode12345',
  'auth-code=authCode12345',
  'authorization_code=authorizationCode12345',
  'authorizationCode=authorizationCode12345',
  'authorization-code=authorizationCode12345',
  'callback_state=callbackState12345',
  'callbackState=callbackState12345',
  'callback-state=callbackState12345',
];

const fixtureErrors = scanSourceForSecrets(
  `Authorization: Bearer FAKE_STRIPE_TEST_KEY_raw_secret
OPENAI_API_KEY=sk-proj-redactedplaceholdersecretvalue123
GITHUB_TOKEN=ghp_FAKE_redacted_placeholder_12345
GITHUB_FINE_GRAINED_TOKEN=github_pat_redactedplaceholdersecretvalue12345
postgres://user:password@localhost:5432/mcp_nexus
Cookie: session=raw-cookie
{"accessToken":"real-secret-value","clientSecret":"another-secret-value"}
apiKey: local-secret-value
api-key: local-secret-value
access_token: abcdefghijklmnop
access-token: abcdefghijklmnop
apiKey: localSecretValue
client-secret: another-secret-value
authCode: auth-code-12345
authorization-code: auth-code-12345
callbackState: callback-state-12345
callback-state: callback-state-12345
apiKey=local-secret-value
api-key=local-secret-value
accessToken=localSecretValue
access-token=localSecretValue
clientSecret=anotherSecretValue
client-secret=anotherSecretValue
authCode=authCode12345
authorization-code=authCode12345
callbackState=callbackState12345
callback-state=callbackState12345
	  `,
  'bad-secrets.fixture.txt',
);

for (const value of structuredSecretCases) {
  const errors = scanSourceForSecrets(value, `bad-structured-secret-${value.split(/[=:]/u)[0]}.txt`);
  if (!errors.some((error) => error.toLowerCase().includes('structured secret value'))) {
    throw new Error(`Secret scanner fixture did not catch structured secret value: ${value}`);
  }
}

for (const expected of [
  'bearer token',
  'api key',
  'github token',
  'database url',
  'cookie',
  'structured secret value',
]) {
  if (!fixtureErrors.some((error) => error.toLowerCase().includes(expected))) {
    throw new Error(`Secret scanner fixture did not catch ${expected}.`);
  }
}

const openApiSchemaFieldErrors = scanSourceForSecrets(
  JSON.stringify({
    components: {
      schemas: {
        OAuthTokenResponse: {
          properties: {
            access_token: { type: 'string' },
            accessToken: { type: 'string' },
            client_secret: { type: 'string' },
            clientSecret: { type: 'string' },
            apiKey: { type: 'string' },
          },
        },
      },
    },
  }),
  'safe-openapi-schema.fixture.json',
);

if (openApiSchemaFieldErrors.length > 0) {
  throw new Error(
    `Secret scanner fixture rejected safe OpenAPI schema fields: ${openApiSchemaFieldErrors.join(
      '\n',
    )}`,
  );
}

const errors = scanDocsForSecrets();
if (errors.length > 0) {
  throw new Error(errors.join('\n'));
}

console.log('Docs secret scan passed.');
