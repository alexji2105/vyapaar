import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Plus, Search } from 'lucide-react';
import { api } from '../api/client';
import type { Paginated, Quotation, QuotationStatus } from '../api/types';
import { useToast } from '../context/ToastContext';
import { Button, Card, EmptyState, ErrorState, Input, PageSpinner, Pagination, QuotationStatusBadge, Select } from '../components/ui';
import { ConfirmDialog } from '../components/Modal';
import type { ConfirmOptions } from '../components/Modal';
import { formatAmount, formatDate } from '../lib/format';

const STATUSES: QuotationStatus[] = ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'];

export default function Quotations() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Paginated<Quotation> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState(params.get('q') ?? '');
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);

  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const page = Number(params.get('page')) || 1;

  const query = new URLSearchParams({ page: String(page) });
  if (q) query.set('q', q);
  if (status) query.set('status', status);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await api.get<Paginated<Quotation>>(`/quotations?${query.toString()}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, page]);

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

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  const remove = (qt: Quotation) =>
    setConfirm({
      title: 'Delete this quotation?',
      message: `${qt.number} for ${qt.customer_name ?? 'customer'} will be permanently deleted. This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        try {
          await api.del(`/quotations/${qt.id}`);
          toast.success('Quotation deleted.');
          void load();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not delete the quotation.');
        }
      },
    });

  const rows = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">Quotations</h1>
          <p className="mt-0.5 text-sm text-slate-500">Professional GST-ready quotations your customers can trust.</p>
        </div>
        <Link to="/quotations/new">
          <Button icon={<Plus className="h-4 w-4" />}>New Quotation</Button>
        </Link>
      </div>

      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search number or customer…" className="pl-9" aria-label="Search quotations" />
          </div>
          <Select value={status} onChange={(e) => updateParam('status', e.target.value)} className="sm:w-44" aria-label="Status filter">
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
        </div>
      </Card>

      {error ? (
        <Card><ErrorState message={error} onRetry={load} /></Card>
      ) : !data ? (
        <Card><PageSpinner /></Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title={q || status ? 'No quotations match' : 'No quotations yet.'}
            description={q || status ? 'Try a different search or clear the filter.' : 'Create a quotation from a lead, or start a fresh one.'}
            action={!q && !status ? <Link to="/quotations/new"><Button icon={<Plus className="h-4 w-4" />}>New Quotation</Button></Link> : undefined}
          />
        </Card>
      ) : (
        <Card>
          {/* Desktop table */}
          <div className="hidden md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3">Quotation</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Valid Until</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {rows.map((qt) => (
                  <tr key={qt.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3">
                      <Link to={`/quotations/${qt.id}`} className="font-bold text-brand-700 hover:text-brand-800">{qt.number}</Link>
                      <span className="ml-2 text-xs text-slate-400">{qt.item_count} item{qt.item_count === 1 ? '' : 's'}</span>
                    </td>
                    <td className="max-w-44 truncate px-3 py-3 text-slate-600">{qt.customer_name ?? '—'}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-800">₹{formatAmount(qt.grand_total, true)}</td>
                    <td className="px-3 py-3"><QuotationStatusBadge status={qt.status} /></td>
                    <td className="px-3 py-3 text-slate-500">{formatDate(qt.date)}</td>
                    <td className="px-3 py-3 text-slate-500">{formatDate(qt.valid_until)}</td>
                    <td className="px-5 py-3 text-right">
                      <Button size="sm" variant="ghost" className="text-red-500 hover:bg-red-50" onClick={() => remove(qt)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {rows.map((qt) => (
              <Link key={qt.id} to={`/quotations/${qt.id}`} className="block p-4 hover:bg-slate-50">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-brand-700">{qt.number}</span>
                  <QuotationStatusBadge status={qt.status} />
                </div>
                <p className="mt-1 truncate text-sm text-slate-600">{qt.customer_name ?? '—'}</p>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                  <span>{formatDate(qt.date)}</span>
                  <span className="text-sm font-bold text-slate-800">₹{formatAmount(qt.grand_total, true)}</span>
                </div>
              </Link>
            ))}
          </div>
          <Pagination page={data.page} totalPages={data.total_pages} total={data.total} onChange={(p) => updateParam('page', String(p))} />
        </Card>
      )}

      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
