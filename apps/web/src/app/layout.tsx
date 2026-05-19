import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MCP Nexus',
  description: 'Secure MCP connector management for MCP Nexus users and admins.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <McpNexusThemeScript />
        {children}
      </body>
    </html>
  );
}

function McpNexusThemeScript() {
  const script = `
try {
  var theme = window.localStorage.getItem('pine-connect-theme');
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  document.documentElement.dataset.theme = theme;
} catch (_) {}
`;

  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
