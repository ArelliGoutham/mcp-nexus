const navigation = [
  { href: '/connectors', label: 'Connectors' },
  { href: '/connections', label: 'Connections' },
  { href: '/admin', label: 'Admin' },
] as const;

const statusItems = [
  { label: 'Runtime', value: 'Local' },
  { label: 'Registry', value: 'Not configured' },
  { label: 'Auth', value: 'Configured' },
] as const;

export default function HomePage() {
  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <h1>Pine Connect</h1>
        <nav>
          {navigation.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
      </aside>
      <section className="workspace" aria-label="Workspace">
        <header className="workspace-header">
          <p className="eyebrow">Gateway foundation</p>
          <h2>Connector operations</h2>
        </header>
        <div className="status-grid">
          {statusItems.map((item) => (
            <section key={item.label} className="status-panel">
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </section>
          ))}
        </div>
      </section>
    </main>
  );
}
