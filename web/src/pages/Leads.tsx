import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Archive, ArchiveRestore, Filter, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { api } from '../api/client';
import type { Lead, Paginated } from '../api/types';
import { LEAD_SOURCES, LEAD_STATUSES } from '../api/types';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Input, PageSpinner, Pagination, PriorityBadge, Select, StatusBadge } from '../components/ui';
import { ConfirmDialog } from '../components/Modal';
import type { ConfirmOptions } from '../components/Modal';
import { formatAmount, formatDateShort, dueLabel } from '../lib/format';
import { LEAD_STATUS_LABEL } from '../lib/status';

export default function Leads() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Paginated<Lead> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState(params.get('q') ?? '');
  const [showFilters, setShowFilters] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const [archivedView, setArchivedView] = useState(params.get('archived') === '1');

  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const priority = params.get('priority') ?? '';
  const source = params.get('source') ?? '';
  const sort = params.get('sort') ?? 'recent';
  const archived = params.get('archived') === '1' ? '1' : '0';
  const page = Number(params.get('page')) || 1;

  const query = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), archived });
    if (q) p.set('q', q);
    if (status) p.set('status', status);
    if (priority) p.set('priority', priority);
    if (source) p.set('source', source);
    if (sort !== 'recent') p.set('sort', sort);
    return p.toString();
  }, [page, archived, q, status, priority, source, sort]);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.get<Paginated<Lead>>(`/leads?${query}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  // Debounced search
  useEffect(() => {
    const t = window.setTimeout(() => {
      if ((params.get('q') ?? '') !== searchInput) updateParam('q', searchInput);
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    setSearchInput(params.get('q') ?? '');
    setArchivedView(params.get('archived') === '1');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const archiveLead = (lead: Lead) => {
    setConfirm({
      title: 'Archive this lead?',
      message: `${lead.customer_name} — ${lead.product} will move to Archived. You can restore it anytime.`,
      confirmLabel: 'Archive',
      destructive: true,
      onConfirm: async () => {
        try {
          await api.del(`/leads/${lead.id}`);
          toast.success('Lead archived.');
          void load();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not archive the lead.');
        }
      },
    });
  };

  const restoreLead = async (lead: Lead) => {
    try {
      await api.put(`/leads/${lead.id}`, { archived: false });
      toast.success('Lead restored.');
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not restore the lead.');
    }
  };

  const activeFilters = [status, priority, source].filter(Boolean).length;
  const leads = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">Leads</h1>
          <p className="mt-0.5 text-sm text-slate-500">Every enquiry, with AI priority and next actions.</p>
        </div>
        <Link to="/leads/new">
          <Button icon={<Plus className="h-4 w-4" />}>Add Lead</Button>
        </Link>
      </div>

      {/* Toolbar */}
      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search customer, product or phone…"
              className="pl-9"
              aria-label="Search leads"
            />
          </div>
          <div className="flex gap-2">
            <Select value={sort} onChange={(e) => updateParam('sort', e.target.value === 'recent' ? '' : e.target.value)} className="sm:w-44" aria-label="Sort">
              <option value="recent">Newest first</option>
              <option value="priority">AI priority</option>
              <option value="value_high">Value: high → low</option>
              <option value="value_low">Value: low → high</option>
              <option value="followup">Follow-up date</option>
            </Select>
            <Button
              variant={showFilters || activeFilters > 0 ? 'secondary' : 'ghost'}
              onClick={() => setShowFilters((v) => !v)}
              icon={<SlidersHorizontal className="h-4 w-4" />}
            >
              Filters{activeFilters > 0 ? ` (${activeFilters})` : ''}
            </Button>
          </div>
        </div>
        {showFilters && (
          <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3">
            <Select value={status} onChange={(e) => updateParam('status', e.target.value)} aria-label="Status filter">
              <option value="">All statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>{LEAD_STATUS_LABEL[s]}</option>
              ))}
            </Select>
            <Select value={priority} onChange={(e) => updateParam('priority', e.target.value)} aria-label="Priority filter">
              <option value="">All priorities</option>
              <option value="HOT">🔥 Hot</option>
              <option value="WARM">Warm</option>
              <option value="COLD">Cold</option>
            </Select>
            <Select value={source} onChange={(e) => updateParam('source', e.target.value)} aria-label="Source filter">
              <option value="">All sources</option>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </div>
        )}
      </Card>

      {/* Archived toggle */}
      <div className="flex items-center gap-2 text-sm">
        <button
          onClick={() => updateParam('archived', archivedView ? '' : '1')}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold transition ${archivedView ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
        >
          <Archive className="h-3.5 w-3.5" />
          {archivedView ? 'Viewing archived' : 'Archived'}
        </button>
        {archivedView && <span className="text-xs text-slate-400">Restore leads to bring them back to your pipeline.</span>}
      </div>

      {error ? (
        <Card><ErrorState message={error} onRetry={load} /></Card>
      ) : !data ? (
        <Card><PageSpinner /></Card>
      ) : leads.length === 0 ? (
        <Card>
          {q || status || priority || source ? (
            <EmptyState
              icon={<Filter className="h-5 w-5" />}
              title="No leads match these filters"
              description="Try clearing the search or filters."
              action={<Button variant="secondary" onClick={() => setParams(new URLSearchParams())}>Clear filters</Button>}
            />
          ) : archivedView ? (
            <EmptyState icon={<Archive className="h-5 w-5" />} title="No archived leads" description="Archived leads will appear here." />
          ) : (
            <EmptyState
              title="No leads yet."
              description="Add your first customer enquiry and let AI help you decide what to do next."
              action={<Link to="/leads/new"><Button icon={<Plus className="h-4 w-4" />}>Add Lead</Button></Link>}
            />
          )}
        </Card>
      ) : (
        <Card>
          {/* Desktop table */}
          <div className="hidden md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3 text-right">Value</th>
                  <th className="px-3 py-3">AI Score</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Follow-up</th>
                  <th className="px-3 py-3">Last Contact</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {leads.map((lead) => (
                  <tr key={lead.id} className="group hover:bg-slate-50/60">
                    <td className="px-5 py-3">
                      <Link to={`/leads/${lead.id}`} className="flex items-center gap-2.5">
                        <Avatar name={lead.customer_name} className="h-8 w-8" />
                        <span className="min-w-0">
                          <span className="block max-w-44 truncate font-semibold text-slate-800 group-hover:text-brand-700">{lead.customer_name}</span>
                          <span className="block text-xs text-slate-400">{lead.customer_phone}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="max-w-44 truncate px-3 py-3 text-slate-600" title={lead.product}>{lead.product}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-700">{formatAmount(lead.estimated_value)}</td>
                    <td className="px-3 py-3"><PriorityBadge priority={lead.priority} /></td>
                    <td className="px-3 py-3"><StatusBadge status={lead.status} /></td>
                    <td className="px-3 py-3">
                      {lead.followup_date ? (
                        <Badge tone="amber">{formatDateShort(lead.followup_date)} · {dueLabel(lead.followup_date)}</Badge>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-500">{lead.last_contacted_at ? formatDateShort(lead.last_contacted_at.slice(0, 10)) : 'Never'}</td>
                    <td className="px-5 py-3 text-right">
                      {archivedView ? (
                        <Button size="sm" variant="secondary" icon={<ArchiveRestore className="h-3.5 w-3.5" />} onClick={() => restoreLead(lead)}>
                          Restore
                        </Button>
                      ) : (
                        <Button size="sm" variant="ghost" icon={<Archive className="h-3.5 w-3.5" />} onClick={() => archiveLead(lead)}>
                          Archive
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {leads.map((lead) => (
              <div key={lead.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/leads/${lead.id}`} className="flex min-w-0 items-start gap-3">
                    <Avatar name={lead.customer_name} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-slate-900">{lead.customer_name}</span>
                      <span className="block truncate text-xs text-slate-500">{lead.product}</span>
                      <span className="mt-1 block text-xs font-semibold text-slate-700">₹{formatAmount(lead.estimated_value)} · {lead.source}</span>
                    </span>
                  </Link>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <PriorityBadge priority={lead.priority} />
                    <StatusBadge status={lead.status} />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {lead.followup_date ? `Follow-up: ${dueLabel(lead.followup_date)}` : 'No follow-up set'}
                  </span>
                  {archivedView ? (
                    <Button size="sm" variant="secondary" onClick={() => restoreLead(lead)}>Restore</Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => archiveLead(lead)}>Archive</Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <Pagination page={data.page} totalPages={data.total_pages} total={data.total} onChange={(p) => updateParam('page', String(p))} />
        </Card>
      )}

      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
