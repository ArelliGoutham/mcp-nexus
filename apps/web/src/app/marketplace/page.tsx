import { UserPortalShell } from '../../components/user-portal-shell.js';

export default function MarketplacePage() {
  return (
    <UserPortalShell activeSection="marketplace">
      <header className="workspace-header">
        <p className="eyebrow">User portal</p>
        <h2>Marketplace</h2>
      </header>
      <p className="muted">Marketplace discovery is being prepared.</p>
    </UserPortalShell>
  );
}
