import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, ChevronsUpDown, FileText, LayoutDashboard, LogOut, Menu, MoreHorizontal, Search,
  Settings, Users, BarChart3, AlarmClock, X, Building2, User as UserIcon,
} from 'lucide-react';
import clsx from 'clsx';
import { api, copyText } from '../../api/client';
import type { FollowUp, SearchResult } from '../../api/types';
import { useAuth } from '../../context/AuthContext';
import { formatAmount } from '../../lib/format';
import { Avatar, Badge, PriorityBadge } from '../ui';

const MAIN_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/follow-ups', label: 'Follow-ups', icon: AlarmClock },
  { to: '/quotations', label: 'Quotations', icon: FileText },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
];

const MOBILE_NAV = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/follow-ups', label: 'Follow-ups', icon: AlarmClock },
  { to: '/quotations', label: 'Quotes', icon: FileText },
];

export function AppLayout() {
  const { business, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [followups, setFollowups] = useState<FollowUp[]>([]);
  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileMenu(false);
    setMoreOpen(false);
    setNotifOpen(false);
    setUserOpen(false);
  }, [location.pathname]);

  // Close popovers on outside click.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const loadNotifications = () => {
    setNotifOpen(true);
    api
      .get<{ overdue: FollowUp[]; today: FollowUp[] }>('/followups?grouped=1')
      .then((d) => setFollowups([...d.overdue, ...d.today]))
      .catch(() => setFollowups([]));
  };

  const notifCount = followups.length;
  const businessName = business?.name || 'Your Business';

  const navItem = (item: (typeof MAIN_NAV)[number], mobile = false) => (
    <NavLink
      key={item.to}
      to={item.to}
      className={({ isActive }) =>
        clsx(
          mobile
            ? 'flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold'
            : 'group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold',
          isActive ? (mobile ? 'text-brand-600' : 'bg-brand-50 text-brand-700') : mobile ? 'text-slate-500' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        )
      }
    >
      <item.icon className={mobile ? 'h-5 w-5' : 'h-[18px] w-[18px]'} />
      {item.label}
    </NavLink>
  );

  return (
    <div className="min-h-dvh bg-slate-50">
      {/* ── Desktop sidebar ── */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        <Link to="/dashboard" className="flex items-center gap-2.5 px-5 py-5">
          <Logo />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-extrabold tracking-tight text-slate-900">VyaparFollow</p>
            <p className="truncate text-[11px] font-medium text-slate-400">AI Follow-up Assistant</p>
          </div>
        </Link>
        <nav className="flex-1 space-y-1 px-3 py-2">{MAIN_NAV.map((n) => navItem(n))}</nav>
        <div className="space-y-1 border-t border-slate-100 px-3 py-3">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              clsx('group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold', isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100')
            }
          >
            <Settings className="h-[18px] w-[18px]" />
            Settings
          </NavLink>
        </div>
      </aside>

      {/* ── Top bar ── */}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
            <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setMobileMenu(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/dashboard" className="flex items-center gap-1.5 lg:hidden">
              <Logo small />
            </Link>
            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="truncate text-sm font-semibold text-slate-800">{businessName}</span>
            </div>

            <div className="flex flex-1 justify-end sm:justify-center">
              <SearchBox />
            </div>

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={loadNotifications} aria-label="Notifications">
                <Bell className="h-5 w-5" />
                {notifCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-0.5 text-[10px] font-bold text-white">
                    {notifCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-12 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-pop animate-fade-in">
                  <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    Follow-ups needing attention
                  </p>
                  {followups.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-slate-400">You're all caught up 🎉</p>
                  ) : (
                    <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {followups.slice(0, 8).map((f) => (
                        <li key={f.id}>
                          <button
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate('/follow-ups');
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-slate-800">{f.customer_name}</p>
                              <p className="truncate text-xs text-slate-500">{f.product}</p>
                            </div>
                            <Badge tone={f.overdue_days > 0 ? 'red' : 'amber'}>{f.overdue_days > 0 ? `${f.overdue_days}d overdue` : 'Today'}</Badge>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link to="/follow-ups" className="block border-t border-slate-100 px-4 py-2.5 text-center text-xs font-semibold text-brand-600 hover:bg-brand-50">
                    View all follow-ups
                  </Link>
                </div>
              )}
            </div>

            {/* User menu */}
            <div className="relative" ref={userRef}>
              <button className="flex items-center gap-1.5 rounded-lg py-1 pl-1 pr-1.5 hover:bg-slate-100" onClick={() => setUserOpen((v) => !v)} aria-label="Account menu">
                <Avatar name={business?.owner_name || user?.name || user?.email || 'U'} className="h-8 w-8" />
                <ChevronsUpDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
              </button>
              {userOpen && (
                <div className="absolute right-0 top-12 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-pop animate-fade-in">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <p className="truncate text-sm font-bold text-slate-900">{business?.owner_name || user?.name || 'Business Owner'}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                  </div>
                  <Link to="/settings" className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
                    <Settings className="h-4 w-4" /> Settings
                  </Link>
                  <button
                    onClick={() => {
                      logout();
                      navigate('/login');
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" /> Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-3 pb-24 pt-4 sm:px-5 sm:pt-6 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* ── Mobile bottom navigation ── */}
      <nav className="pb-safe fixed bottom-0 left-0 right-0 z-30 flex border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden">
        {MOBILE_NAV.map((item) => (
          <div key={item.to} className="flex-1">
            {navItem(item, true)}
          </div>
        ))}
        <div className="relative flex-1">
          <button
            onClick={() => setMoreOpen(true)}
            className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold text-slate-500"
          >
            <MoreHorizontal className="h-5 w-5" />
            More
          </button>
        </div>
      </nav>

      {/* Mobile "More" sheet */}
      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-slate-900/40" />
          <div className="pb-safe absolute bottom-0 left-0 right-0 rounded-t-2xl bg-white p-3 animate-slide-up" onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 flex items-center justify-between px-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">More</p>
              <button className="rounded-lg p-1.5 text-slate-400" onClick={() => setMoreOpen(false)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            {[
              { to: '/customers', label: 'Customers', icon: Users },
              { to: '/analytics', label: 'Analytics', icon: BarChart3 },
              { to: '/settings', label: 'Settings', icon: Settings },
            ].map((item) => (
              <Link key={item.to} to={item.to} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                <item.icon className="h-5 w-5 text-slate-400" />
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Mobile slide-over menu */}
      {mobileMenu && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMobileMenu(false)} />
          <div className="absolute bottom-0 left-0 top-0 w-64 bg-white p-4 shadow-pop">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Logo small />
                <span className="text-sm font-extrabold">VyaparFollow</span>
              </div>
              <button className="rounded-lg p-1.5 text-slate-400" onClick={() => setMobileMenu(false)} aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 truncate rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">{businessName}</p>
            <nav className="space-y-1">{MAIN_NAV.map((n) => navItem(n))}</nav>
            <Link to="/settings" className="mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
              <Settings className="h-[18px] w-[18px]" /> Settings
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <span
      className={clsx(
        'flex items-center justify-center rounded-lg bg-brand-600 font-extrabold text-white',
        small ? 'h-7 w-7 text-[13px]' : 'h-9 w-9 text-base'
      )}
    >
      V
    </span>
  );
}

function SearchBox() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const boxRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const onChange = (value: string) => {
    setQ(value);
    window.clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setResults(null);
      setOpen(false);
      return;
    }
    timer.current = window.setTimeout(async () => {
      try {
        const r = await api.get<SearchResult>(`/search?q=${encodeURIComponent(value.trim())}`);
        setResults(r);
        setOpen(true);
      } catch {
        /* search failures stay silent — non-critical */
      }
    }, 250);
  };

  const total = results ? results.leads.length + results.customers.length + results.quotations.length : 0;

  return (
    <div className="relative w-full max-w-md" ref={boxRef}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => results && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results?.leads[0]) {
              setOpen(false);
              navigate(`/leads/${results.leads[0].id}`);
              setQ('');
            }
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder="Search customers, leads, quotations…"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15"
          aria-label="Global search"
        />
      </div>
      {open && (
        <div className="absolute left-0 right-0 top-12 max-h-[26rem] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-pop animate-fade-in">
          {total === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-400">No matches found</p>
          ) : (
            <div className="py-1">
              {results!.customers.length > 0 && <Group label="Customers" />}
              {results!.customers.map((c) => (
                <Item
                  key={c.id}
                  onClick={() => {
                    setOpen(false);
                    navigate(`/customers/${c.id}`);
                    setQ('');
                  }}
                  icon={<UserIcon className="h-4 w-4 text-slate-400" />}
                  title={c.name}
                  subtitle={[c.company, c.phone].filter(Boolean).join(' · ')}
                />
              ))}
              {results!.leads.length > 0 && <Group label="Leads" />}
              {results!.leads.map((l) => (
                <Item
                  key={l.id}
                  onClick={() => {
                    setOpen(false);
                    navigate(`/leads/${l.id}`);
                    setQ('');
                  }}
                  icon={<Users className="h-4 w-4 text-slate-400" />}
                  title={l.customer_name}
                  subtitle={`${l.product} · ${formatAmount(l.estimated_value)}`}
                  right={<PriorityBadge priority={l.priority} />}
                />
              ))}
              {results!.quotations.length > 0 && <Group label="Quotations" />}
              {results!.quotations.map((qt) => (
                <Item
                  key={qt.id}
                  onClick={() => {
                    setOpen(false);
                    navigate(`/quotations/${qt.id}`);
                    setQ('');
                  }}
                  icon={<FileText className="h-4 w-4 text-slate-400" />}
                  title={qt.number}
                  subtitle={`${qt.customer_name ?? ''} · ${formatAmount(qt.grand_total)}`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const Group = ({ label }: { label: string }) => (
  <p className="px-4 pb-1 pt-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
);

function Item({ icon, title, subtitle, right, onClick }: { icon: React.ReactNode; title: string; subtitle?: string; right?: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-slate-50">
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-800">{title}</span>
        {subtitle && <span className="block truncate text-xs text-slate-500">{subtitle}</span>}
      </span>
      {right}
    </button>
  );
}

/** Shared "copy phone" affordance used in detail pages. */
export async function copyPhone(phone: string): Promise<boolean> {
  return copyText(phone.replace(/\s/g, ''));
}
