import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pine Connect',
  description: 'Secure MCP connector management for Pine Connect users and admins.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
