import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { ApiError } from '../api/errors';
import type { Page } from '../api/types';
import { humanize } from '../format';
import { Icon, type IconName } from './icons';

// ---------- Button
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({ variant = 'secondary', icon, loading, children, className = '', ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; loading?: boolean }) {
  return (
    <button className={`btn btn-${variant} ${className}`} disabled={loading || rest.disabled} {...rest}>
      {loading ? <span className="spinner sm" /> : icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </button>
  );
}

// ---------- Status badge
type Tone = 'neutral' | 'info' | 'good' | 'warning' | 'critical';
const TONES: Record<string, Tone> = {
  ACTIVE: 'good', APPROVED: 'good', PRE_APPROVED: 'info', CHECKED_IN: 'info', ENTERED: 'info', INSIDE: 'info',
  CHECKED_OUT: 'neutral', COMPLETED: 'neutral', LEFT_AT_GATE: 'neutral', RESOLVED: 'good', CLOSED: 'neutral', PUBLISHED: 'good',
  PENDING: 'warning', OPEN: 'warning', IN_PROGRESS: 'info', DRAFT: 'neutral', ON_DUTY: 'good', OFF_DUTY: 'neutral',
  REJECTED: 'critical', INACTIVE: 'neutral', ENDED: 'neutral', CANCELLED: 'neutral', EXPIRED: 'neutral',
  RAISED: 'critical', ACKNOWLEDGED: 'warning', RESPONDING: 'info', UPCOMING: 'info', PAST: 'neutral',
  UNPAID: 'warning', PARTIALLY_PAID: 'info', PAID: 'good',
};
const LABELS: Record<string, string> = { CHECKED_IN: 'Inside', CHECKED_OUT: 'Exited', PRE_APPROVED: 'Pre-approved', ON_DUTY: 'On duty', OFF_DUTY: 'Off duty' };
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = TONES[status] ?? 'neutral';
  return <span className={`badge tone-${tone}`}><span className="dot" />{label ?? LABELS[status] ?? humanize(status)}</span>;
}
export function Tag({ children }: { children: ReactNode }) {
  return <span className="tag">{children}</span>;
}

// ---------- Layout bits
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
export function Card({ title, actions, children, className = '', pad = true }:
  { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-header">
          {title && <h2>{title}</h2>}
          {actions}
        </header>
      )}
      <div className={pad ? 'card-body' : ''}>{children}</div>
    </section>
  );
}
export function StatTile({ label, value, hint, icon, tone, onClick }:
  { label: string; value: ReactNode; hint?: ReactNode; icon: IconName; tone?: Tone; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`stat ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <div className={`stat-icon tone-${tone ?? 'info'}`}><Icon name={icon} size={18} /></div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </Tag>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return <div className="center-state"><span className="spinner" /><span className="muted">{label}</span></div>;
}
export function EmptyState({ icon = 'inbox', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="center-state">
      <div className="empty-icon"><Icon name={icon} size={22} /></div>
      <strong>{title}</strong>
      {children && <span className="muted">{children}</span>}
    </div>
  );
}
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="center-state">
      <div className="empty-icon tone-critical"><Icon name="alert" size={22} /></div>
      <strong>Couldn't load this</strong>
      <span className="muted">{errorMessage(error)}</span>
      {onRetry && <Button onClick={onRetry} icon="refresh">Try again</Button>}
    </div>
  );
}
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

// ---------- Tabs (segmented)
export function Tabs<T extends string>({ value, onChange, options }:
  { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="tabs" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}{o.count !== undefined && <span className="tab-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------- Search with debounce
export function SearchInput({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [text, setText] = useState(value);
  // Follow outside changes to `value` (e.g. a cleared filter) during render rather than in an effect.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }
  useEffect(() => {
    const t = setTimeout(() => text !== value && onChange(text), 300);
    return () => clearTimeout(t);
  }, [text, value, onChange]);
  return (
    <label className="search">
      <Icon name="search" size={16} />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {text && <button className="icon-btn" onClick={() => setText('')} aria-label="Clear search"><Icon name="x" size={14} /></button>}
    </label>
  );
}

// ---------- Table
export interface Column<T> { key: string; header: string; render: (row: T) => ReactNode; className?: string }
export function DataTable<T extends { id: string }>({ columns, rows, onRowClick, empty }:
  { columns: Column<T>[]; rows: T[]; onRowClick?: (row: T) => void; empty?: ReactNode }) {
  if (!rows.length) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>{columns.map((c) => <th key={c.key} className={c.className}>{c.header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'clickable' : ''}>
              {columns.map((c) => <td key={c.key} className={c.className} data-label={c.header}>{c.render(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({ page, onPage }: { page: Page<unknown>; onPage: (n: number) => void }) {
  if (page.totalElements === 0) return null;
  const start = page.number * page.size + 1;
  return (
    <div className="pagination">
      <span className="muted">{start}–{start + page.numberOfElements - 1} of {page.totalElements}</span>
      <div className="row gap-xs">
        <Button variant="ghost" icon="chevronLeft" disabled={page.first} onClick={() => onPage(page.number - 1)} aria-label="Previous page" />
        <Button variant="ghost" icon="chevronRight" disabled={page.last} onClick={() => onPage(page.number + 1)} aria-label="Next page" />
      </div>
    </div>
  );
}

/** Table card body handling loading / error / empty / pagination for a paged query. */
export function PagedTable<T extends { id: string }>({ query, columns, onPage, onRowClick, empty }: {
  query: { data?: Page<T>; isLoading: boolean; error: unknown; refetch: () => unknown };
  columns: Column<T>[]; onPage: (n: number) => void; onRowClick?: (row: T) => void; empty?: ReactNode;
}) {
  if (query.isLoading) return <Spinner />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  if (!query.data) return null;
  return (
    <>
      <DataTable columns={columns} rows={query.data.content} onRowClick={onRowClick} empty={empty} />
      <Pagination page={query.data} onPage={onPage} />
    </>
  );
}

// ---------- Forms
interface FieldProps { label: string; error?: string; hint?: string; children: ReactNode }
export function Field({ label, error, hint, children }: FieldProps) {
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input className="input" {...p} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className="input" rows={4} {...p} />;
export function Select({ options, placeholder, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <select className="input" {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
export const enumOptions = (values: readonly string[], labels: Record<string, string> = {}) =>
  values.map((v) => ({ value: v, label: labels[v] ?? humanize(v) }));

/** Field errors from a failed ApiError, keyed by field name. */
export const fieldErrors = (e: unknown): Record<string, string> => (e instanceof ApiError ? e.fieldErrors : {});

// ---------- Modal & drawer
export function Modal({ title, onClose, children, footer, wide }:
  { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button.btn')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}
export function Drawer({ title, subtitle, onClose, children }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    // Escape closes a modal opened on top of the drawer first, not both.
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.modal') && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay drawer-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true">
        <header className="modal-header">
          <div>
            <h2>{title}</h2>
            {subtitle && <div className="muted small">{subtitle}</div>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        </header>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>
  );
}

export function InfoList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="info-list">
      {items.map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v ?? '—'}</dd></div>
      ))}
    </dl>
  );
}

// ---------- Confirm dialog
export function useConfirm() {
  const [state, setState] = useState<{ title: string; body: ReactNode; confirm: string; danger?: boolean; resolve: (ok: boolean) => void } | null>(null);
  const confirm = useCallback((title: string, body: ReactNode, opts: { confirm?: string; danger?: boolean } = {}) =>
    new Promise<boolean>((resolve) => setState({ title, body, confirm: opts.confirm ?? 'Confirm', danger: opts.danger, resolve })), []);
  const close = (ok: boolean) => { state?.resolve(ok); setState(null); };
  const dialog = state && (
    <Modal title={state.title} onClose={() => close(false)} footer={
      <>
        <Button onClick={() => close(false)}>Cancel</Button>
        <Button variant={state.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{state.confirm}</Button>
      </>
    }>
      <div className="muted">{state.body}</div>
    </Modal>
  );
  return { confirm, dialog };
}

// ---------- Toasts
interface Toast { id: number; text: string; tone: 'good' | 'critical' }
const ToastContext = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast['tone'] = 'good') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast tone-${t.tone}`}>
            <Icon name={t.tone === 'good' ? 'check' : 'alert'} size={16} />{t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);
