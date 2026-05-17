import type { ButtonHTMLAttributes, ReactNode } from 'react';

type MnButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger';
type MnButtonSize = 'sm' | 'md' | 'lg';
type MnChipTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

function classes(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

export interface MnButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: MnButtonVariant;
  readonly size?: MnButtonSize;
  readonly leadingIcon?: ReactNode;
  readonly trailingIcon?: ReactNode;
  readonly fullWidth?: boolean;
}

export function MnButton({
  children,
  className,
  fullWidth = false,
  leadingIcon,
  size = 'md',
  trailingIcon,
  type = 'button',
  variant = 'primary',
  ...props
}: MnButtonProps) {
  return (
    <button
      className={classes(
        'mn-button',
        `mn-button-${variant}`,
        `mn-button-${size}`,
        fullWidth && 'mn-button-full',
        className,
      )}
      type={type}
      {...props}
    >
      {leadingIcon === undefined ? null : <span className="mn-button-icon">{leadingIcon}</span>}
      <span className="mn-button-label">{children}</span>
      {trailingIcon === undefined ? null : <span className="mn-button-icon">{trailingIcon}</span>}
    </button>
  );
}

export interface MnIconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly label: string;
  readonly icon: ReactNode;
  readonly variant?: 'ghost' | 'secondary' | 'danger';
  readonly size?: 'sm' | 'md' | 'lg';
}

export function MnIconButton({
  className,
  icon,
  label,
  size = 'md',
  type = 'button',
  variant = 'ghost',
  ...props
}: MnIconButtonProps) {
  return (
    <button
      aria-label={label}
      className={classes(
        'mn-icon-button',
        `mn-icon-button-${variant}`,
        `mn-icon-button-${size}`,
        className,
      )}
      type={type}
      {...props}
    >
      {icon}
    </button>
  );
}

export interface MnAvatarProps {
  readonly name: string;
  readonly size?: 'sm' | 'md' | 'lg';
}

export function MnAvatar({ name, size = 'md' }: MnAvatarProps) {
  const initials = name
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase())
    .join('');

  return (
    <span className={classes('mn-avatar', `mn-avatar-${size}`)} aria-hidden="true">
      {initials || 'MN'}
    </span>
  );
}

export interface MnChipProps {
  readonly children: ReactNode;
  readonly tone?: MnChipTone;
  readonly dot?: boolean;
}

export function MnChip({ children, dot = false, tone = 'neutral' }: MnChipProps) {
  return (
    <span className={classes('mn-chip', `mn-chip-${tone}`)}>
      {dot ? <span className="mn-chip-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export interface MnTabItem {
  readonly id: string;
  readonly label: string;
  readonly href?: string;
  readonly icon?: ReactNode;
}

export interface MnTabsProps {
  readonly items: readonly MnTabItem[];
  readonly activeId: string;
  readonly ariaLabel: string;
}

export function MnTabs({ activeId, ariaLabel, items }: MnTabsProps) {
  return (
    <nav className="mn-tabs" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.id === activeId;
        const content = (
          <>
            {item.icon === undefined ? null : <span className="mn-tab-icon">{item.icon}</span>}
            <span>{item.label}</span>
          </>
        );

        if (item.href !== undefined) {
          return (
            <a
              aria-current={active ? 'page' : undefined}
              className={classes('mn-tab', active && 'mn-tab-active')}
              href={item.href}
              key={item.id}
            >
              {content}
            </a>
          );
        }

        return (
          <span
            aria-current={active ? 'page' : undefined}
            className={classes('mn-tab', active && 'mn-tab-active')}
            key={item.id}
          >
            {content}
          </span>
        );
      })}
    </nav>
  );
}

export interface MnPanelProps {
  readonly children: ReactNode;
  readonly title?: string;
  readonly eyebrow?: string;
  readonly actions?: ReactNode;
}

export function MnPanel({ actions, children, eyebrow, title }: MnPanelProps) {
  return (
    <section className="mn-panel">
      {eyebrow === undefined && title === undefined && actions === undefined ? null : (
        <header className="mn-panel-header">
          <div>
            {eyebrow === undefined ? null : <p className="mn-eyebrow">{eyebrow}</p>}
            {title === undefined ? null : <h2 className="mn-panel-title">{title}</h2>}
          </div>
          {actions}
        </header>
      )}
      <div className="mn-panel-body">{children}</div>
    </section>
  );
}

export interface MnFieldProps {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly children: ReactNode;
}

export function MnField({ children, error, hint, id, label }: MnFieldProps) {
  return (
    <div className="mn-field">
      <label className="mn-field-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint === undefined ? null : <p className="mn-field-hint">{hint}</p>}
      {error === undefined ? null : <p className="mn-field-error">{error}</p>}
    </div>
  );
}

export interface MnTableColumn<Row> {
  readonly key: string;
  readonly header: string;
  readonly render: (row: Row) => ReactNode;
}

export interface MnTableProps<Row> {
  readonly columns: readonly MnTableColumn<Row>[];
  readonly rows: readonly Row[];
  readonly getRowKey: (row: Row) => string;
  readonly ariaLabel: string;
}

export function MnTable<Row>({ ariaLabel, columns, getRowKey, rows }: MnTableProps<Row>) {
  return (
    <table className="mn-table" aria-label={ariaLabel}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key} scope="col">
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={getRowKey(row)}>
            {columns.map((column) => (
              <td data-label={column.header} key={column.key}>
                {column.render(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export interface MnToastProps {
  readonly tone?: 'info' | 'success' | 'warning' | 'danger';
  readonly title: string;
  readonly children?: ReactNode;
}

export function MnToast({ children, title, tone = 'info' }: MnToastProps) {
  return (
    <aside className={classes('mn-toast', `mn-toast-${tone}`)} role={tone === 'danger' ? 'alert' : 'status'}>
      <strong>{title}</strong>
      {children === undefined ? null : <div>{children}</div>}
    </aside>
  );
}

export interface MnDrawerProps {
  readonly open: boolean;
  readonly title: string;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

export function MnDrawer({ children, footer, open, title }: MnDrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <section aria-label={title} className="mn-drawer" role="dialog">
      <header className="mn-drawer-header">
        <h2>{title}</h2>
      </header>
      <div className="mn-drawer-body">{children}</div>
      {footer === undefined ? null : <footer className="mn-drawer-footer">{footer}</footer>}
    </section>
  );
}

export interface MnMobileNavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon?: ReactNode;
}

export interface MnMobileBottomNavProps {
  readonly items: readonly MnMobileNavItem[];
  readonly activeId: string;
  readonly ariaLabel: string;
}

export function MnMobileBottomNav({ activeId, ariaLabel, items }: MnMobileBottomNavProps) {
  return (
    <nav className="mn-mobile-bottom-nav" aria-label={ariaLabel}>
      {items.map((item) => (
        <a
          aria-current={item.id === activeId ? 'page' : undefined}
          className={classes(
            'mn-mobile-bottom-nav-link',
            item.id === activeId && 'mn-mobile-bottom-nav-link-active',
          )}
          href={item.href}
          key={item.id}
        >
          {item.icon === undefined ? null : (
            <span className="mn-mobile-bottom-nav-icon">{item.icon}</span>
          )}
          <span>{item.label}</span>
        </a>
      ))}
    </nav>
  );
}
