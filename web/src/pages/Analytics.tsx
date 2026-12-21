import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Percent, Target, TrendingUp, Trophy, XCircle } from 'lucide-react';
import { api } from '../api/client';
import type { AnalyticsData } from '../api/types';
import { Card, ErrorState, PageSpinner } from '../components/ui';
import { formatAmount, formatINR } from '../lib/format';
import { LEAD_STATUS_LABEL } from '../lib/status';
import type { LeadStatus } from '../api/types';

export default function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await api.get<AnalyticsData>('/analytics'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <PageSpinner />;

  const stats = [
    { label: 'Lead Conversion', value: `${data.conversion_rate}%`, icon: Percent, tone: 'bg-brand-50 text-brand-600' },
    { label: 'Won Deals', value: String(data.won_deals), icon: Trophy, tone: 'bg-emerald-50 text-emerald-600' },
    { label: 'Lost Deals', value: String(data.lost_deals), icon: XCircle, tone: 'bg-slate-100 text-slate-500' },
    { label: 'Pipeline Value', value: formatINR(data.pipeline_value), icon: TrendingUp, tone: 'bg-cyan-50 text-cyan-600' },
    { label: 'Avg Won Deal', value: formatINR(data.avg_deal_value), icon: Target, tone: 'bg-violet-50 text-violet-600' },
    { label: 'Follow-up Completion', value: `${data.followup_completion_rate}%`, icon: CheckCircle2, tone: 'bg-amber-50 text-amber-600' },
  ];

  const statusTotals = data.leads_by_status.reduce((a, s) => a + s.count, 0);
  const sourceTotals = data.leads_by_source.reduce((a, s) => a + s.count, 0);
  const maxMonthly = Math.max(1, ...data.monthly_won.map((m) => m.value));

  const statusTone: Record<string, string> = {
    NEW: 'bg-blue-500',
    CONTACTED: 'bg-violet-500',
    QUOTATION_SENT: 'bg-cyan-500',
    FOLLOW_UP_DUE: 'bg-amber-500',
    WON: 'bg-emerald-500',
    LOST: 'bg-slate-400',
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">Analytics</h1>
        <p className="mt-0.5 text-sm text-slate-500">A simple, honest picture of your pipeline.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${s.tone}`}>
              <s.icon className="h-3.5 w-3.5" />
            </span>
            <p className="mt-2.5 truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">{s.value}</p>
            <p className="text-[11px] font-semibold text-slate-400">{s.label}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Leads by status */}
        <Card className="p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <BarChart3 className="h-4 w-4 text-brand-600" /> Leads by status
          </h2>
          {statusTotals === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No leads yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {(['NEW', 'CONTACTED', 'QUOTATION_SENT', 'FOLLOW_UP_DUE', 'WON', 'LOST'] as LeadStatus[]).map((status) => {
                const row = data.leads_by_status.find((s) => s.status === status);
                const count = row?.count ?? 0;
                const pct = statusTotals ? Math.round((count / statusTotals) * 100) : 0;
                return (
                  <li key={status}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">{LEAD_STATUS_LABEL[status]}</span>
                      <span className="text-slate-400">{count} · {pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${statusTone[status]}`} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Leads by source */}
        <Card className="p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <BarChart3 className="h-4 w-4 text-brand-600" /> Leads by source
          </h2>
          {sourceTotals === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No leads yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.leads_by_source.map((s) => {
                const pct = Math.round((s.count / sourceTotals) * 100);
                return (
                  <li key={s.source}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">{s.source}</span>
                      <span className="text-slate-400">{s.count} · {pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Monthly won value */}
        <Card className="p-4 sm:pb-5 sm:p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <BarChart3 className="h-4 w-4 text-brand-600" /> Monthly won value
          </h2>
          {data.monthly_won.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No won deals in the last 6 months yet.</p>
          ) : (
            <div className="mt-6 flex h-44 items-end justify-around gap-3 sm:gap-6">
              {data.monthly_won.map((m) => {
                const pct = Math.round((m.value / maxMonthly) * 100);
                const [year, month] = m.month.split('-');
                const label = new Date(Number(year), Number(month) - 1, 1).toLocaleString('en-IN', { month: 'short' });
                return (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-2" title={`${formatINR(m.value)} · ${m.count} deal${m.count === 1 ? '' : 's'}`}>
                    <span className="text-[11px] font-bold text-slate-600">₹{formatAmount(m.value)}</span>
                    <div className="flex h-full w-full max-w-14 items-end">
                      <div className="w-full rounded-t-lg bg-gradient-to-t from-brand-600 to-brand-400 transition-all" style={{ height: `${Math.max(pct, 4)}%` }} />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400">{label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
