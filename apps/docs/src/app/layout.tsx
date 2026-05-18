import type { Metadata } from 'next';
import '@scalar/api-reference-react/style.css';
import '../components/api-reference/scalar-theme.css';
import '../styles/docs.css';

export const metadata: Metadata = {
  title: {
    default: 'MCP Nexus Docs',
    template: '%s | MCP Nexus Docs',
  },
  description: 'Authoritative MCP Nexus documentation for developers, operators, and admins.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
