import { tsImport } from 'tsx/esm/api';

const { scanDocsForSecrets, scanSourceForSecrets } = await tsImport(
  '../src/lib/no-secrets-scan.ts',
  import.meta.url,
);

const fixtureErrors = scanSourceForSecrets(
  `Authorization: Bearer FAKE_STRIPE_TEST_KEY_raw_secret
OPENAI_API_KEY=sk-proj-redactedplaceholdersecretvalue123
GITHUB_TOKEN=ghp_FAKE_redacted_placeholder_12345
GITHUB_FINE_GRAINED_TOKEN=github_pat_redactedplaceholdersecretvalue12345
postgres://user:password@localhost:5432/pine
Cookie: session=raw-cookie
`,
  'bad-secrets.fixture.txt',
);

for (const expected of ['bearer token', 'api key', 'github token', 'database url', 'cookie']) {
  if (!fixtureErrors.some((error) => error.toLowerCase().includes(expected))) {
    throw new Error(`Secret scanner fixture did not catch ${expected}.`);
  }
}

const errors = scanDocsForSecrets();
if (errors.length > 0) {
  throw new Error(errors.join('\n'));
}

console.log('Docs secret scan passed.');
