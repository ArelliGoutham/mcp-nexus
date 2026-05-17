import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

async function read(path) {
  return fs.readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
}

test('MCP Nexus product shell files expose shell and theme contracts', async () => {
  const shellSource = await read('apps/web/src/components/mcp-nexus/product-shell.tsx');
  const indexSource = await read('apps/web/src/components/mcp-nexus/index.ts');
  const primitiveCss = await read('apps/web/src/styles/mcp-nexus-primitives.css');

  assert.match(shellSource, /export function McpNexusProductShell\b/u);
  assert.match(shellSource, /export function McpNexusThemeScript\b/u);
  assert.match(shellSource, /pine-connect-theme/u);
  assert.match(indexSource, /export \* from '\.\/product-shell\.js';/u);
  assert.match(primitiveCss, /\.mn-product-shell/u);
  assert.match(primitiveCss, /\.mn-profile-menu/u);
  assert.doesNotMatch(primitiveCss, /var\(--pc-/u);
});

test('Keycloak theme is mounted and selected without embedding credentials', async () => {
  const compose = await read('docker-compose.yml');
  const realm = await read('infra/keycloak/pine-connect-realm.json');
  const themeProperties = await read(
    'infra/keycloak/themes/pine-connect/login/theme.properties',
  );
  const loginCss = await read(
    'infra/keycloak/themes/pine-connect/login/resources/css/login.css',
  );
  const loginTemplate = await read('infra/keycloak/themes/pine-connect/login/template.ftl');

  assert.match(compose, /infra\/keycloak\/themes\/pine-connect/u);
  assert.match(compose, /KC_SPI_THEME_DEFAULT:\s*pine-connect/u);
  assert.match(realm, /"loginTheme":\s*"pine-connect"/u);
  assert.match(themeProperties, /parent=keycloak/u);
  assert.match(loginCss, /--mn-/u);
  assert.match(loginCss, /pine-connect-login/u);
  assert.match(loginTemplate, /mn-kc-topbar/u);
  assert.match(loginTemplate, /mn-kc-context-card/u);
  assert.match(loginTemplate, /Sign in to continue/u);
  assert.match(loginTemplate, /MCP Nexus does not collect or proxy passwords/u);

  const combined = `${themeProperties}\n${loginCss}\n${loginTemplate}`;
  assert.doesNotMatch(
    combined,
    /local-password|local-admin-password|client_secret|access_token|refresh_token|api[_-]?key/iu,
  );
});

test('package.json exposes the Phase 6 shell/auth-theme smoke script', async () => {
  const packageJson = JSON.parse(await read('package.json'));

  assert.equal(
    packageJson.scripts['smoke:phase6:shell-auth-theme'],
    'node scripts/smoke/phase-6-shell-auth-theme-contract.test.mjs',
  );
});
