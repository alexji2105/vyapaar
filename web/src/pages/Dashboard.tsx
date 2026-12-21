import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock, ArrowRight, CheckCircle2, FileText, Flame, IndianRupee, Plus, Sparkles, TrendingUp, Users, XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type { DashboardData } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, PriorityBadge, Skeleton } from '../components/ui';
import { formatAmount, formatINR, dueLabel } from '../lib/format';

const ACTIVITY_ICONS: Record<string, { icon: typeof Users; tone: string }> = {
  lead_created: { icon: Users, tone: 'bg-brand-50 text-brand-600' },
  ai_analyzed: { icon: Sparkles, tone: 'bg-violet-50 text-violet-600' },
  quotation_created: { icon: FileText, tone: 'bg-cyan-50 text-cyan-600' },
  quotation_sent: { icon: FileText, tone: 'bg-cyan-50 text-cyan-600' },
  followup_completed: { icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-600' },
  lead_won: { icon: TrendingUp, tone: 'bg-emerald-50 text-emerald-600' },
  lead_lost: { icon: XCircle, tone: 'bg-slate-100 text-slate-500' },
  status_changed: { icon: ArrowRight, tone: 'bg-amber-50 text-amber-600' },
};

export default function Dashboard() {
  const { business } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [completing, setCompleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.get<DashboardData>('/analytics/dashboard'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const completeFollowup = async (id: string) => {
    setCompleting(id);
    try {
      await api.post(`/followups/${id}/complete`);
      toast.success('Follow-up completed.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not complete the follow-up.');
    } finally {
      setCompleting(null);
    }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-2/3" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  const name = business?.name || 'your business';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const kpis = [
    { label: 'Total Leads', value: String(data.kpis.total_leads), icon: Users, tone: 'bg-slate-100 text-slate-600', to: '/leads' },
    { label: 'Hot Leads', value: String(data.kpis.hot_leads), icon: Flame, tone: 'bg-red-50 text-red-500', to: '/leads?priority=HOT' },
    { label: 'Follow-ups Due', value: String(data.kpis.followups_due), icon: AlarmClock, tone: 'bg-amber-50 text-amber-600', to: '/follow-ups' },
    { label: 'Open Quotations', value: String(data.kpis.open_quotations), icon: FileText, tone: 'bg-cyan-50 text-cyan-600', to: '/quotations' },
    { label: 'Pipeline Value', value: formatINR(data.kpis.pipeline_value), icon: IndianRupee, tone: 'bg-emerald-50 text-emerald-600', to: '/analytics' },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {greeting}, {name}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">Here's what needs your attention today.</p>
        </div>
        <Link to="/leads/new">
          <Button icon={<Plus className="h-4 w-4" />}>Add Lead</Button>
        </Link>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpis.map((k) => (
          <Link key={k.label} to={k.to} className="group">
            <Card className="h-full p-4 transition group-hover:border-brand-300 group-hover:shadow-pop">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-400">{k.label}</p>
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${k.tone}`}>
                  <k.icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2 truncate text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">{k.value}</p>
            </Card>
          </Link>
        ))}
      </div>

      {/* Today's follow-ups */}
      <Card>
        <CardHeader
          title="TODAY'S FOLLOW-UPS"
          action={<Link to="/follow-ups" className="text-xs font-semibold text-brand-600 hover:text-brand-700">View all →</Link>}
        />
        {data.today_followups.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5" />}
            title="No follow-ups due today"
            description="You are all caught up. New follow-ups will appear here."
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-2.5">Customer</th>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5 text-right">Value</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Due</th>
                    <th className="px-5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.today_followups.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50/60">
                      <td className="max-w-44 truncate px-5 py-3 font-semibold text-slate-800">
                        <Link to={`/leads/${f.lead_id}`} className="hover:text-brand-700">{f.customer_name}</Link>
                      </td>
                      <td className="max-w-48 truncate px-3 py-3 text-slate-600">{f.product}</td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-700">{formatAmount(f.estimated_value)}</td>
                      <td className="px-3 py-3"><PriorityBadge priority={f.priority} /></td>
                      <td className="px-3 py-3">
                        <Badge tone={f.overdue_days > 0 ? 'red' : 'amber'}>{dueLabel(f.due_date)}</Badge>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button size="sm" variant="secondary" loading={completing === f.id} onClick={() => completeFollowup(f.id)}>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Follow Up
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {data.today_followups.map((f) => (
                <FollowUpCard key={f.id} f={f} completing={completing === f.id} onComplete={() => completeFollowup(f.id)} />
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Hot leads + activity */}
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="🔥 HOT LEADS"
            action={<Link to="/leads?priority=HOT" className="text-xs font-semibold text-brand-600 hover:text-brand-700">View all →</Link>}
          />
          {data.hot_leads.length === 0 ? (
            <EmptyState title="No hot leads right now" description="When AI spots a high-intent enquiry, it will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.hot_leads.map((l) => (
                <li key={l.id} className="px-4 py-3.5 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <Avatar name={l.customer_name} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/leads/${l.id}`} className="truncate text-sm font-bold text-slate-900 hover:text-brand-700">{l.customer_name}</Link>
                          <PriorityBadge priority="HOT" />
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {l.product} · <span className="font-semibold text-slate-700">{formatINR(l.estimated_value)}</span>
                          {l.followup_date && <> · Due {dueLabel(l.followup_date).toLowerCase()}</>}
                        </p>
                        {l.ai_recommended_action && (
                          <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                            <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-violet-500" />
                            {l.ai_recommended_action}
                          </p>
                        )}
                      </div>
                    </div>
                    <Link to={`/leads/${l.id}`} className="shrink-0">
                      <Button size="sm" variant="secondary">Open Lead</Button>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="RECENT ACTIVITY" />
          {data.recent_activity.length === 0 ? (
            <EmptyState title="No activity yet" description="Add a lead to get started." />
          ) : (
            <ul className="max-h-96 space-y-0 overflow-y-auto px-4 py-2 sm:px-5">
              {data.recent_activity.map((a) => {
                const meta = ACTIVITY_ICONS[a.type] ?? ACTIVITY_ICONS.lead_created;
                return (
                  <li key={a.id} className="flex gap-3 py-2.5">
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${meta.tone}`}>
                      <meta.icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-snug text-slate-700">{a.message}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {a.customer_name ? `${a.customer_name} · ` : ''}
                        {new Date(a.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Empty workspace hint */}
      {data.kpis.total_leads === 0 && (
        <Card>
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title="No leads yet."
            description="Add your first customer enquiry and let AI help you decide what to do next."
            action={<Link to="/leads/new"><Button icon={<Plus className="h-4 w-4" />}>Add Lead</Button></Link>}
          />
        </Card>
      )}
    </div>
  );
}

function FollowUpCard({
  f,
  completing,
  onComplete,
}: {
  f: DashboardData['today_followups'][number];
  completing: boolean;
  onComplete: () => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Avatar name={f.customer_name} className="h-8 w-8" />
      <div className="min-w-0 flex-1">
        <Link to={`/leads/${f.lead_id}`} className="block truncate text-sm font-bold text-slate-800">{f.customer_name}</Link>
        <p className="truncate text-xs text-slate-500">{f.product} · {formatAmount(f.estimated_value)}</p>
        <div className="mt-1 flex gap-1.5">
          <PriorityBadge priority={f.priority} />
          <Badge tone={f.overdue_days > 0 ? 'red' : 'amber'}>{dueLabel(f.due_date)}</Badge>
        </div>
      </div>
      <Button size="sm" variant="secondary" loading={completing} onClick={onComplete}>
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Done
      </Button>
    </div>
  );
}
