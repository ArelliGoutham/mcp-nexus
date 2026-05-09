import type { Options as ClassicPresetOptions } from '@docusaurus/preset-classic';
import type { Config } from '@docusaurus/types';

const config: Config = {
  title: 'Pine Connect',
  tagline: 'Secure MCP gateway and registry documentation',
  favicon: 'img/favicon.ico',
  url: 'https://docs.pine-connect.local',
  baseUrl: '/',
  organizationName: 'pine-connect',
  projectName: 'pine-connect',
  onBrokenLinks: 'throw',
  markdown: {
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },
  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          routeBasePath: '/',
          editUrl: undefined,
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies ClassicPresetOptions,
    ],
  ],
  plugins: [
    [
      'docusaurus-plugin-openapi-docs',
      {
        id: 'api',
        docsPluginId: 'classic',
        config: {
          pineConnectApi: {
            specPath: 'static/openapi/pine-connect-api.json',
            outputDir: 'docs/api-reference/generated',
            sidebarOptions: {
              groupPathsBy: 'tag',
            },
          },
        },
      },
    ],
  ],
  themes: ['docusaurus-theme-openapi-docs'],
  themeConfig: {
    navbar: {
      title: 'Pine Connect',
      items: [
        { type: 'docSidebar', sidebarId: 'mainSidebar', position: 'left', label: 'Docs' },
        { to: '/api-reference/overview', label: 'API Reference', position: 'left' },
        { to: '/validation/overview', label: 'Validation', position: 'left' },
        { to: '/operations/overview', label: 'Operations', position: 'left' },
      ],
    },
    footer: {
      style: 'dark',
      copyright: `Copyright (c) ${new Date().getFullYear()} Pine Connect.`,
    },
  },
};

export default config;
