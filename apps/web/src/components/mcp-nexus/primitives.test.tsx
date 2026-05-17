import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  MnAvatar,
  MnButton,
  MnChip,
  MnDrawer,
  MnField,
  MnIconButton,
  MnMobileBottomNav,
  MnPanel,
  MnTable,
  MnTabs,
  MnToast,
} from './primitives.js';

describe('MCP Nexus primitives', () => {
  it('renders accessible button and icon button primitives', () => {
    render(
      <>
        <MnButton leadingIcon={<span aria-hidden="true">+</span>}>Connect</MnButton>
        <MnIconButton label="Open filters" icon={<span aria-hidden="true">F</span>} />
      </>,
    );

    expect(screen.getByRole('button', { name: 'Connect' })).toHaveClass('mn-button');
    expect(screen.getByRole('button', { name: 'Open filters' })).toHaveClass('mn-icon-button');
  });

  it('renders chips, avatar, panel, field, toast, and drawer with stable class names', () => {
    render(
      <>
        <MnAvatar name="MCP Nexus" />
        <MnChip tone="success" dot>
          Connected
        </MnChip>
        <MnPanel eyebrow="Governance" title="Policy summary">
          <p>Policy is active.</p>
        </MnPanel>
        <MnField id="search" label="Search connectors" hint="Use provider or connector name.">
          <input id="search" />
        </MnField>
        <MnToast tone="warning" title="Needs review">
          Permission changed.
        </MnToast>
        <MnDrawer open title="Connector details">
          <p>Details</p>
        </MnDrawer>
      </>,
    );

    expect(screen.getByText('MN')).toHaveClass('mn-avatar');
    expect(screen.getByText('Connected')).toHaveClass('mn-chip');
    expect(screen.getByText('Policy summary')).toBeInTheDocument();
    expect(screen.getByLabelText('Search connectors')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveClass('mn-toast');
    expect(screen.getByRole('dialog', { name: 'Connector details' })).toHaveClass('mn-drawer');
  });

  it('renders tabs, table, and mobile bottom navigation with accessibility attributes', () => {
    render(
      <>
        <MnTabs
          activeId="connectors"
          ariaLabel="Customer sections"
          items={[
            { id: 'dashboard', label: 'Dashboard', href: '/dashboard' },
            { id: 'connectors', label: 'Connectors', href: '/connectors' },
          ]}
        />
        <MnTable
          ariaLabel="Connector rows"
          columns={[
            { key: 'name', header: 'Name', render: (row: { name: string }) => row.name },
            { key: 'status', header: 'Status', render: () => <MnChip>Available</MnChip> },
          ]}
          getRowKey={(row) => row.name}
          rows={[{ name: 'Swiggy' }]}
        />
        <MnMobileBottomNav
          activeId="connectors"
          ariaLabel="Mobile customer sections"
          items={[
            { id: 'dashboard', label: 'Dashboard', href: '/dashboard' },
            { id: 'connectors', label: 'Connectors', href: '/connectors' },
          ]}
        />
      </>,
    );

    const connectorLinks = screen.getAllByRole('link', { name: 'Connectors' });

    expect(connectorLinks[0]).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('table', { name: 'Connector rows' })).toHaveClass('mn-table');
    expect(screen.getByRole('navigation', { name: 'Mobile customer sections' })).toHaveClass(
      'mn-mobile-bottom-nav',
    );
  });
});
