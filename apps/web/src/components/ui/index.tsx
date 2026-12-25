'use client';

import Link from 'next/link';
import * as React from 'react';
import { todayInIndia } from '@/lib/today';
import { ICONS } from './icons';

export type IconName = keyof typeof ICONS;
export type WarrantyStatus = 'active' | 'expiring' | 'expired' | 'none';
export type Category = 'PHONE' | 'LAPTOP' | 'AC' | 'FRIDGE' | 'TV' | 'WASHER' | 'KITCHEN' | 'OTHER';

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');
const DAY = 86400000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const utc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };

/** "2026-01-06" to "06 Jan 2026". */
export function formatDate(iso: string): string {
  const d = new Date(utc(iso));
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** "138990.00" to "₹1,38,990" (Indian digit grouping). Paise show only when there are any. */
export function formatMoney(amount: number | string, currency = 'INR'): string {
  const value = Number(amount);
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value);
}
/** Status and days left from an end date. 30 days or less is "expiring". */
export function getWarranty(endDate?: string | null, today: string = todayInIndia()): { status: WarrantyStatus; daysLeft?: number } {
  if (!endDate) return { status: 'none' };
  const daysLeft = Math.round((utc(endDate) - utc(today)) / DAY);
  return { status: daysLeft < 0 ? 'expired' : daysLeft <= 30 ? 'expiring' : 'active', daysLeft };
}
export const daysText = (n: number) => (n === 0 ? 'Ends today' : `${n} ${n === 1 ? 'day' : 'days'} left`);

export interface IconProps { name: IconName; size?: number; /** Only when no visible text names it. */ label?: string }
export function Icon({ name, size = 20, label }: IconProps) {
  return <svg className="cv-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
    strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger'; icon?: IconName; block?: boolean;
  /** Disables the button; pass the text to show while waiting. */ busyText?: string;
}
export function Button({ variant = 'primary', icon, block, busyText, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return <button {...rest} type={type} disabled={disabled || !!busyText} aria-busy={busyText ? true : undefined}
    className={cx('cv-btn', `cv-btn--${variant}`, block && 'cv-btn--block', className)}>
    {icon && <Icon name={icon} />}{busyText || children}</button>;
}
export interface ButtonLinkProps extends React.ComponentProps<typeof Link> { variant?: ButtonProps['variant']; icon?: IconName; block?: boolean }
/** Looks like Button, but goes to another page. */
export function ButtonLink({ variant = 'primary', icon, block, className, children, ...rest }: ButtonLinkProps) {
  return <Link {...rest} className={cx('cv-btn', `cv-btn--${variant}`, block && 'cv-btn--block', className)}>{icon && <Icon name={icon} />}{children}</Link>;
}
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { 'data-cancel'?: string; icon: IconName; /** Read aloud. Required. */ label: string }
export function IconButton({ icon, label, className, ...rest }: IconButtonProps) {
  return <button type="button" {...rest} aria-label={label} title={label} className={cx('cv-iconbtn', className)}><Icon name={icon} size={24} /></button>;
}

interface FieldMeta {
  label: string; hint?: string; /** What went wrong and how to fix it. */ error?: string;
  /** Low-confidence scan result, e.g. "Please check this date". */ warning?: string;
  /** Value came from a scanned receipt. */ filled?: boolean; optional?: boolean;
}
function useField(m: FieldMeta) {
  const id = React.useId();
  const text = m.error || m.warning || (m.filled ? 'Filled from your receipt' : m.hint);
  const kind = m.error ? 'error' : m.warning ? 'warning' : m.filled ? 'filled' : undefined;
  const wrap = (control: React.ReactNode) => <div className={cx('cv-field', kind && `cv-field--${kind}`)}>
    <label htmlFor={id}>{m.label}{m.optional && <span> (optional)</span>}</label>{control}
    {text && <p id={id + 'n'} className="cv-field__note">
      {kind && <Icon size={16} name={kind === 'error' ? 'circle-alert' : kind === 'warning' ? 'triangle-alert' : 'scan-text'} />}{text}</p>}
  </div>;
  return { wrap, aria: { id, 'aria-invalid': m.error ? true : undefined, 'aria-describedby': text ? id + 'n' : undefined } };
}
type InputRest = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'prefix'>;
export interface TextFieldProps extends FieldMeta, InputRest { prefix?: string; ref?: React.Ref<HTMLInputElement> }
export function TextField({ label, hint, error, warning, filled, optional, prefix, type = 'text', ...rest }: TextFieldProps) {
  const [shown, setShown] = React.useState(false);
  const f = useField({ label, hint, error, warning, filled, optional });
  return f.wrap(<div className="cv-control">
    {prefix && <span className="cv-control__prefix">{prefix}</span>}
    <input {...rest} {...f.aria} type={type === 'password' && shown ? 'text' : type} />
    {type === 'password' && <button type="button" className="cv-control__btn" aria-pressed={shown} aria-label="Show password" onClick={() => setShown(!shown)}>
      <Icon name={shown ? 'eye-off' : 'eye'} /></button>}
  </div>);
}
export interface Option { value: string; label: string }
export interface SelectFieldProps extends FieldMeta, React.SelectHTMLAttributes<HTMLSelectElement> { options: Option[]; placeholder?: string }
export function SelectField({ label, hint, error, warning, filled, optional, options, placeholder, ...rest }: SelectFieldProps) {
  const f = useField({ label, hint, error, warning, filled, optional });
  return f.wrap(<div className="cv-control cv-control--select"><select {...rest} {...f.aria}>
    {placeholder && <option value="">{placeholder}</option>}
    {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select><Icon name="chevron-down" /></div>);
}
export interface DateFieldProps extends FieldMeta { /** ISO date, "" when empty. */ value: string; onValueChange: (iso: string) => void; min?: string; max?: string; name?: string; ref?: React.Ref<HTMLInputElement> }
export function DateField({ label, hint, error, warning, filled, optional, value, onValueChange, ...rest }: DateFieldProps) {
  const f = useField({ label, hint, error, warning, filled, optional });
  return f.wrap(<div className="cv-control cv-control--date">
    <input type="date" {...rest} {...f.aria} value={value} onChange={e => onValueChange(e.target.value)}
      onClick={e => { try { e.currentTarget.showPicker(); } catch { /* the browser opens its own */ } }} />
    <span className="cv-control__shown" aria-hidden="true">{value ? formatDate(value) : 'DD MMM YYYY'}</span>
    <Icon name="calendar" />
  </div>);
}
export interface SearchBarProps { value: string; onValueChange: (v: string) => void; label: string; placeholder?: string }
export function SearchBar({ value, onValueChange, label, placeholder }: SearchBarProps) {
  return <div className="cv-control cv-search" role="search"><Icon name="search" />
    <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={e => onValueChange(e.target.value)} />
    {value && <button type="button" className="cv-control__btn" aria-label="Clear search" onClick={() => onValueChange('')}><Icon name="x" /></button>}
  </div>;
}
export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { selected?: boolean; icon?: IconName }
export function Chip({ selected = false, icon, className, children, ...rest }: ChipProps) {
  return <button type="button" {...rest} aria-pressed={selected} className={cx('cv-chip', selected && 'cv-chip--on', className)}>
    {icon && <Icon name={icon} size={16} />}{children}</button>;
}
export interface FilterSelectProps { label: string; /** "" means no filter. */ value: string; onValueChange: (v: string) => void; options: Option[]; icon?: IconName; /** Hide the "All" row, for sorting. */ required?: boolean }
export function FilterSelect({ label, value, onValueChange, options, icon, required }: FilterSelectProps) {
  return <span className={cx('cv-chip', 'cv-filter', !!value && !required && 'cv-chip--on')}>
    {icon && <Icon name={icon} size={16} />}<span aria-hidden="true">{options.find(o => o.value === value)?.label || label}</span><Icon name="chevron-down" size={16} />
    <select aria-label={label} value={value} onChange={e => onValueChange(e.target.value)}>
      {!required && <option value="">All</option>}{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select></span>;
}

const STATUS: Record<WarrantyStatus, { icon: IconName; label: string }> = {
  active: { icon: 'shield-check', label: 'Active' }, expiring: { icon: 'clock-alert', label: 'Expiring soon' },
  expired: { icon: 'circle-x', label: 'Expired' }, none: { icon: 'circle-minus', label: 'No warranty' },
};
export interface StatusBadgeProps { status: WarrantyStatus; /** Shown in place of "Expiring soon". */ daysLeft?: number }
export function StatusBadge({ status, daysLeft }: StatusBadgeProps) {
  return <span className={`cv-badge cv-s-${status}`}><Icon name={STATUS[status].icon} size={16} />
    {status === 'expiring' && daysLeft != null ? daysText(daysLeft) : STATUS[status].label}</span>;
}
export interface WarrantyProgressProps { startDate: string; endDate: string; /** ISO date; defaults to today in India. */ today?: string }
export function WarrantyProgress({ startDate, endDate, today = todayInIndia() }: WarrantyProgressProps) {
  const { status, daysLeft = 0 } = getWarranty(endDate, today);
  const total = Math.max(1, (utc(endDate) - utc(startDate)) / DAY);
  const pct = Math.min(100, Math.max(0, (daysLeft / total) * 100));
  const head = status === 'expired' ? 'Expired' : daysText(daysLeft);
  return <div className={`cv-progress cv-s-${status}`}>
    <p className="cv-progress__head"><Icon name={STATUS[status].icon} size={28} />{head}</p>
    <div className="cv-progress__track" role="img" aria-label={`${Math.round(pct)}% of the warranty time is left`}>{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < Math.ceil((pct * 12) / 100) ? 'on' : undefined} />)}</div>
    <p className="cv-progress__dates"><span>{startDate > today ? 'Starts' : 'Started'}<b>{formatDate(startDate)}</b></span><span>{status === 'expired' ? 'Ended' : 'Ends'}<b>{formatDate(endDate)}</b></span></p>
  </div>;
}
export interface SummaryCardProps { status: 'active' | 'expiring' | 'expired'; count: number; /** The items it counts. */ href: string }
export function SummaryCard({ status, count, href }: SummaryCardProps) {
  return <Link className={`cv-summary cv-s-${status}`} href={href}>
    <span className="cv-chipicon"><Icon name={STATUS[status].icon} /></span><span className="cv-summary__n">{count}</span><span className="cv-summary__l">{STATUS[status].label}</span></Link>;
}

export const CATEGORY: Record<Category, { icon: IconName; label: string }> = {
  PHONE: { icon: 'smartphone', label: 'Phone' }, LAPTOP: { icon: 'laptop', label: 'Laptop' }, AC: { icon: 'air-vent', label: 'Air conditioner' },
  FRIDGE: { icon: 'refrigerator', label: 'Fridge' }, TV: { icon: 'tv', label: 'TV' }, WASHER: { icon: 'washing-machine', label: 'Washing machine' },
  KITCHEN: { icon: 'cooking-pot', label: 'Kitchen' }, OTHER: { icon: 'package', label: 'Other' },
};
export const CATEGORIES: Option[] = (Object.keys(CATEGORY) as Category[]).map(value => ({ value, label: CATEGORY[value].label }));
export interface ItemThumbProps { category: Category; /** The user's product photo. Without it the category icon shows. */ photo?: string | null; size?: number }
export function ItemThumb({ category, photo, size = 56 }: ItemThumbProps) {
  return <span className="cv-thumb" style={{ width: size, height: size }}>{photo ? /* eslint-disable-next-line @next/next/no-img-element -- private photo, not for the image optimizer */
    <img src={photo} alt="" loading="lazy" /> : <Icon name={CATEGORY[category].icon} size={Math.round(size / 2)} />}</span>;
}
export interface ItemSummary { name: string; brand: string | null; category: Category; price: string | null; currency: string; warrantyEnd?: string | null; photoUrl?: string | null }
export interface ItemLinkProps { item: ItemSummary; href: string; today?: string }
export function ItemRow({ item, href, today }: ItemLinkProps) {
  return <Link className="cv-row" href={href}><ItemThumb category={item.category} photo={item.photoUrl} size={48} />
    <span className="cv-row__main"><b>{item.name}</b><span>{item.brand ?? CATEGORY[item.category].label}</span></span><StatusBadge {...getWarranty(item.warrantyEnd, today)} /></Link>;
}
export function ItemCard({ item, href, today }: ItemLinkProps) {
  return <Link className="cv-itemcard" href={href}><ItemThumb category={item.category} photo={item.photoUrl} size={72} />
    <span className="cv-row__main"><b>{item.name}</b><span>{item.brand ?? CATEGORY[item.category].label}</span>
      <span className="cv-itemcard__foot"><span className="cv-price">{item.price && formatMoney(item.price, item.currency)}</span><StatusBadge {...getWarranty(item.warrantyEnd, today)} /></span></span></Link>;
}

export interface CardProps { title?: string; /** Shown in a round chip before the title. */ icon?: IconName; /** A quiet Button. */ action?: React.ReactNode; /** No inner padding, for lists of ItemRow. */ flush?: boolean; children: React.ReactNode }
export function Card({ title, icon, action, flush, children }: CardProps) {
  return <section className={cx('cv-card', flush && 'cv-card--flush')}>
    {(title || action) && <header className="cv-card__head">{icon && <span className="cv-chipicon"><Icon name={icon} /></span>}<h2>{title}</h2>{action}</header>}{children}</section>;
}
export interface TabsProps { label: string; tabs: { id: string; label: string; content: React.ReactNode }[] }
export function Tabs({ label, tabs }: TabsProps) {
  const [chosen, setOn] = React.useState(0); const on = Math.min(chosen, tabs.length - 1); const id = React.useId(); const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const go = (i: number) => { const n = (i + tabs.length) % tabs.length; setOn(n); refs.current[n]?.focus(); };
  return <div className="cv-tabs"><div role="tablist" aria-label={label}>{tabs.map((t, i) =>
    <button key={t.id} ref={el => { refs.current[i] = el; }} type="button" role="tab" id={`${id}t${i}`} aria-controls={`${id}p`} aria-selected={i === on} tabIndex={i === on ? 0 : -1}
      onClick={() => setOn(i)} onKeyDown={e => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); }}>{t.label}</button>)}</div>
    <div role="tabpanel" id={`${id}p`} aria-labelledby={`${id}t${on}`}>{tabs[on].content}</div></div>;
}
export interface ServiceEvent { id: string; date: string; type: 'Repair' | 'Service' | 'Claim'; description: string; centre?: string | null; /** 0 reads "no charge". */ cost: number; currency?: string; /** Quiet Buttons. */ actions?: React.ReactNode }
export interface TimelineProps { events: ServiceEvent[] }
export function Timeline({ events }: TimelineProps) {
  return <ol className="cv-timeline">{events.map(e => <li key={e.id}><span className="cv-timeline__dot"><Icon name={e.type === 'Claim' ? 'shield-check' : 'wrench'} size={16} /></span>
    <p className="cv-timeline__top"><b>{e.type}</b><span>{formatDate(e.date)}</span></p><p>{e.description}</p>
    <p className="cv-muted">{e.centre && `${e.centre}, `}{e.cost ? formatMoney(e.cost, e.currency) : e.centre ? 'no charge' : 'No charge'}</p>
    {e.actions && <div className="cv-timeline__acts">{e.actions}</div>}</li>)}</ol>;
}

export type NavId = 'home' | 'items' | 'add' | 'alerts' | 'profile';
const NAV: { id: NavId; label: string; icon: IconName; href: string }[] = [
  { id: 'home', label: 'Home', icon: 'house', href: '/dashboard' }, { id: 'items', label: 'Items', icon: 'package', href: '/dashboard/items' },
  { id: 'add', label: 'Add', icon: 'plus', href: '/dashboard/items/new' }, { id: 'alerts', label: 'Alerts', icon: 'bell', href: '/dashboard/alerts' },
  { id: 'profile', label: 'Profile', icon: 'user', href: '/dashboard/profile' }];
export interface NavProps { current?: NavId; /** Unread alerts. */ alerts?: number }
const navLink = (n: typeof NAV[number], { current, alerts = 0 }: NavProps, size: number) =>
  <Link key={n.id} href={n.href} className={`cv-nav cv-nav--${n.id}`} aria-current={current === n.id ? 'page' : undefined}
    aria-label={n.id === 'alerts' && alerts ? `Alerts, ${alerts} new` : n.id === 'add' ? 'Add item' : undefined}>
    <span className="cv-nav__icon"><Icon name={n.icon} size={size} />{n.id === 'alerts' && alerts > 0 && <i>{alerts}</i>}</span>{n.label}</Link>;
export function BottomNav(p: NavProps) { return <nav className="cv-bottomnav" aria-label="Main">{NAV.map(n => navLink(n, p, 24))}</nav>; }
export function SideNav(p: NavProps) {
  return <nav className="cv-sidenav" aria-label="Main"><p className="cv-wordmark">ClaimVault</p>
    <ButtonLink icon="plus" block href="/dashboard/items/new">Add item</ButtonLink>{NAV.filter(n => n.id !== 'add').map(n => navLink(n, p, 20))}</nav>;
}
export interface AppBarProps { title: string; onBack?: () => void; /** IconButtons. */ actions?: React.ReactNode }
export function AppBar({ title, onBack, actions }: AppBarProps) {
  return <header className="cv-appbar">{onBack && <IconButton icon="chevron-left" label="Back" onClick={onBack} />}<h1>{title}</h1>{actions}</header>;
}

function useModal(open: boolean, ref: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    if (!open) return; const before = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[data-cancel]')?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, [open, ref]);
}
function trapKeys(e: React.KeyboardEvent, box: HTMLElement, close: () => void) {
  if (e.key === 'Escape') close();
  if (e.key !== 'Tab') return;
  const f = box.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea'); const a = f[0], z = f[f.length - 1];
  if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
}
export interface DialogProps { open: boolean; title: string; children: React.ReactNode; confirmLabel: string; cancelLabel?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }
export function Dialog({ open, title, children, confirmLabel, cancelLabel = 'Cancel', danger, onConfirm, onClose }: DialogProps) {
  const ref = React.useRef<HTMLDivElement>(null); const id = React.useId();
  useModal(open, ref);
  if (!open) return null;
  return <div className="cv-scrim" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className="cv-dialog" role="alertdialog" aria-modal="true" aria-labelledby={id + 't'} aria-describedby={id + 'd'} onKeyDown={e => trapKeys(e, ref.current!, onClose)}>
      <h2 id={id + 't'}>{title}</h2><div id={id + 'd'}>{children}</div>
      <div className="cv-dialog__actions"><Button variant="secondary" data-cancel="" onClick={onClose}>{cancelLabel}</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button></div></div></div>;
}
export interface ToastProps { children: React.ReactNode; actionLabel?: string; onAction?: () => void }
export function Toast({ children, actionLabel, onAction }: ToastProps) {
  return <div className="cv-toast" role="status"><Icon name="circle-check" /><span>{children}</span>{actionLabel && <button type="button" onClick={onAction}>{actionLabel}</button>}</div>;
}
export interface BannerProps { kind: 'error' | 'warning' | 'offline' | 'success'; title?: string; children: React.ReactNode; actionLabel?: string; onAction?: () => void }
export function Banner({ kind, title, children, actionLabel, onAction }: BannerProps) {
  return <div className={`cv-banner cv-banner--${kind}`} role={kind === 'error' ? 'alert' : 'status'}><Icon name={kind === 'error' ? 'circle-alert' : kind === 'warning' ? 'triangle-alert' : kind === 'success' ? 'circle-check' : 'wifi-off'} />
    <div>{title && <b>{title}</b>}<p>{children}</p>{actionLabel && <button type="button" onClick={onAction}>{actionLabel}</button>}</div></div>;
}
export interface SkeletonProps { /** Number of placeholder rows. */ rows?: number; height?: number }
export function Skeleton({ rows = 3, height = 64 }: SkeletonProps) {
  return <div className="cv-skeletons" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="cv-skeleton" style={{ height }} />)}</div>;
}

export interface TextAreaProps extends FieldMeta, React.TextareaHTMLAttributes<HTMLTextAreaElement> {}
export function TextArea({ label, hint, error, warning, filled, optional, rows = 3, ...rest }: TextAreaProps) {
  const f = useField({ label, hint, error, warning, filled, optional });
  return f.wrap(<div className="cv-control cv-control--area"><textarea rows={rows} {...rest} {...f.aria} /></div>);
}
export interface ChoiceGroupProps { label: string; options: string[]; value: string[]; onValueChange: (v: string[]) => void; /** Let more than one be on. */ multiple?: boolean; error?: string }
export function ChoiceGroup({ label, options, value, onValueChange, multiple, error }: ChoiceGroupProps) {
  const id = React.useId();
  const pick = (o: string) => onValueChange(multiple ? (value.includes(o) ? value.filter(v => v !== o) : options.filter(v => v === o || value.includes(v))) : [o]);
  return <div className={cx('cv-field', error && 'cv-field--error')} role="group" aria-labelledby={id}><span className="cv-legend" id={id}>{label}</span>
    <div className="cv-choices">{options.map(o => <Chip key={o} selected={value.includes(o)} onClick={() => pick(o)}>{o}</Chip>)}</div>
    {error && <p className="cv-field__note"><Icon size={16} name="circle-alert" />{error}</p>}</div>;
}
export interface SwitchProps { label: string; hint?: string; checked: boolean; onCheckedChange: (on: boolean) => void; disabled?: boolean }
export function Switch({ label, hint, checked, onCheckedChange, disabled }: SwitchProps) {
  const id = React.useId();
  return <button type="button" role="switch" className="cv-switch" aria-checked={checked} aria-labelledby={id} aria-describedby={hint ? id + 'h' : undefined} disabled={disabled} onClick={() => onCheckedChange(!checked)}>
    <span className="cv-row__main"><b id={id}>{label}</b>{hint && <span id={id + 'h'}>{hint}</span>}</span><i aria-hidden="true"><Icon name={checked ? 'circle-check' : 'x'} size={16} /></i></button>;
}
export interface ListRowProps { title: string; detail?: string; icon?: IconName; /** In place of the icon, such as an ItemThumb. */ leading?: React.ReactNode; /** Text on the right, such as a date or current setting. */ value?: string; unread?: boolean; onClick?: () => void }
export function ListRow({ title, detail, icon, leading, value, unread, onClick }: ListRowProps) {
  const inner = <>{leading || (icon && <span className="cv-chipicon"><Icon name={icon} /></span>)}<span className="cv-row__main"><b>{title}</b>{detail && <span>{detail}</span>}</span>
    {unread && <em className="cv-new">New</em>}{value && <span className="cv-row__value">{value}</span>}{onClick && <Icon name="chevron-right" />}</>;
  return onClick ? <button type="button" className="cv-row" onClick={onClick}>{inner}</button> : <div className="cv-row">{inner}</div>;
}
export interface EmptyStateProps { icon: IconName; title: string; children: React.ReactNode; /** One Button. */ action?: React.ReactNode }
export function EmptyState({ icon, title, children, action }: EmptyStateProps) {
  return <div className="cv-empty"><span className="cv-empty__icon"><Icon name={icon} size={36} /></span><h2>{title}</h2><p>{children}</p>{action}</div>;
}
export interface UploadProgressProps { name: string; /** 0 to 100. */ percent: number; onCancel?: () => void }
export function UploadProgress({ name, percent, onCancel }: UploadProgressProps) {
  const done = percent >= 100;
  return <div className="cv-upload"><span className="cv-chipicon"><Icon name={done ? 'circle-check' : 'image'} /></span><div><p><b>{name}</b><span>{done ? 'Saved' : `${percent}%`}</span></p>
    <div role="progressbar" aria-label={`Uploading ${name}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div></div>
    {!done && onCancel && <IconButton icon="x" label="Cancel upload" onClick={onCancel} />}</div>;
}
export interface BottomSheetProps { open: boolean; title: string; children: React.ReactNode; onClose: () => void }
export function BottomSheet({ open, title, children, onClose }: BottomSheetProps) {
  const ref = React.useRef<HTMLDivElement>(null); const id = React.useId();
  useModal(open, ref);
  if (!open) return null;
  return <div className="cv-scrim cv-scrim--sheet" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className="cv-sheet" role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={e => trapKeys(e, ref.current!, onClose)}>
      <header><h2 id={id}>{title}</h2><IconButton data-cancel="" icon="x" label="Close" onClick={onClose} /></header>{children}</div></div>;
}
