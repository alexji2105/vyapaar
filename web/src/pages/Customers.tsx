import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import { api } from '../api/client';
import type { Customer, Paginated } from '../api/types';
import { Avatar, Badge, Card, EmptyState, ErrorState, Input, PageSpinner, Pagination } from '../components/ui';
import { formatAmount, formatDateShort } from '../lib/format';

export default function Customers() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Paginated<Customer> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState(params.get('q') ?? '');

  const q = params.get('q') ?? '';
  const page = Number(params.get('page')) || 1;

  const load = useCallback(async () => {
    try {
      setError(null);
      const p = new URLSearchParams({ page: String(page) });
      if (q) p.set('q', q);
      setData(await api.get<Paginated<Customer>>(`/customers?${p.toString()}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }, [q, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if ((params.get('q') ?? '') !== searchInput) {
        const next = new URLSearchParams(params);
        if (searchInput) next.set('q', searchInput);
        else next.delete('q');
        next.delete('page');
        setParams(next, { replace: true });
      }
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const rows = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">Customers</h1>
        <p className="mt-0.5 text-sm text-slate-500">Everyone who ever enquired — with their full history.</p>
      </div>

      <Card className="p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search name, phone or company…" className="pl-9" aria-label="Search customers" />
        </div>
      </Card>

      {error ? (
        <Card><ErrorState message={error} onRetry={load} /></Card>
      ) : !data ? (
        <Card><PageSpinner /></Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={q ? 'No customers match your search' : 'No customers yet.'}
            description={q ? 'Try a different name or phone number.' : 'Customers are created automatically when you add leads.'}
          />
        </Card>
      ) : (
        <Card>
          {/* Desktop table */}
          <div className="hidden md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-3 py-3 text-center">Enquiries</th>
                  <th className="px-3 py-3 text-center">Won</th>
                  <th className="px-3 py-3 text-right">Won Value</th>
                  <th className="px-3 py-3 text-right">Pipeline</th>
                  <th className="px-5 py-3 text-right">Last Interaction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {rows.map((c) => (
                  <tr key={c.id} className="group hover:bg-slate-50/60">
                    <td className="px-5 py-3">
                      <Link to={`/customers/${c.id}`} className="flex items-center gap-3">
                        <Avatar name={c.name} />
                        <span className="min-w-0">
                          <span className="block max-w-48 truncate font-semibold text-slate-800 group-hover:text-brand-700">{c.name}</span>
                          <span className="block text-xs text-slate-400">{[c.company, c.phone].filter(Boolean).join(' · ')}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-slate-700">{c.total_leads}</td>
                    <td className="px-3 py-3 text-center">{c.won_deals ? <Badge tone="emerald">{c.won_deals}</Badge> : <span className="text-slate-300">0</span>}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-700">{c.won_value ? `₹${formatAmount(c.won_value)}` : '—'}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-700">{c.pipeline_value ? `₹${formatAmount(c.pipeline_value)}` : '—'}</td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500">
                      {c.last_interaction ? formatDateShort(c.last_interaction.slice(0, 10)) : c.last_lead_at ? formatDateShort(c.last_lead_at.slice(0, 10)) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {rows.map((c) => (
              <Link key={c.id} to={`/customers/${c.id}`} className="flex items-center gap-3 p-4 hover:bg-slate-50">
                <Avatar name={c.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{c.name}</p>
                  <p className="truncate text-xs text-slate-500">{c.phone}{c.company ? ` · ${c.company}` : ''}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {c.total_leads} enquiries · {c.won_deals} won{c.won_value ? ` · ₹${formatAmount(c.won_value)}` : ''}
                  </p>
                </div>
              </Link>
            ))}
          </div>
          <Pagination page={data.page} totalPages={data.total_pages} total={data.total} onChange={(p) => {
            const next = new URLSearchParams(params);
            if (p > 1) next.set('page', String(p));
            else next.delete('page');
            setParams(next, { replace: true });
          }} />
        </Card>
      )}
    </div>
  );
}
