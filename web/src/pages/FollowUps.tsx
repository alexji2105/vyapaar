import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, CalendarClock, CheckCircle2, ExternalLink } from 'lucide-react';
import { api } from '../api/client';
import type { FollowUp } from '../api/types';
import { useToast } from '../context/ToastContext';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Field, Input, PageSpinner, PriorityBadge } from '../components/ui';
import { Modal } from '../components/Modal';
import { formatAmount, dueLabel, todayISO } from '../lib/format';

interface GroupedFollowups {
  overdue: FollowUp[];
  today: FollowUp[];
  tomorrow: FollowUp[];
  upcoming: FollowUp[];
}

const SECTIONS: Array<{ key: keyof GroupedFollowups; title: string; tone: string; empty: string }> = [
  { key: 'overdue', title: 'OVERDUE', tone: 'text-red-600', empty: 'Nothing overdue — great job staying on top of things!' },
  { key: 'today', title: 'TODAY', tone: 'text-amber-600', empty: 'No follow-ups due today.' },
  { key: 'tomorrow', title: 'TOMORROW', tone: 'text-slate-500', empty: 'Nothing scheduled for tomorrow yet.' },
  { key: 'upcoming', title: 'UPCOMING', tone: 'text-slate-500', empty: 'No upcoming follow-ups.' },
];

export default function FollowUps() {
  const toast = useToast();
  const [groups, setGroups] = useState<GroupedFollowups | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reschedule, setReschedule] = useState<FollowUp | null>(null);
  const [newDate, setNewDate] = useState(todayISO());

  const load = useCallback(async () => {
    try {
      setError(null);
      setGroups(await api.get<GroupedFollowups>('/followups?grouped=1'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const complete = async (f: FollowUp) => {
    setBusy(f.id);
    try {
      await api.post(`/followups/${f.id}/complete`);
      toast.success(`Follow-up completed for ${f.customer_name}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not complete the follow-up.');
    } finally {
      setBusy(null);
    }
  };

  const doReschedule = async () => {
    if (!reschedule) return;
    setBusy(reschedule.id);
    try {
      await api.put(`/followups/${reschedule.id}`, { due_date: newDate });
      toast.success('Follow-up rescheduled.');
      setReschedule(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reschedule.');
    } finally {
      setBusy(null);
    }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!groups) return <PageSpinner />;

  const total = groups.overdue.length + groups.today.length + groups.tomorrow.length + groups.upcoming.length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">Follow-ups</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {total > 0 ? `${total} pending follow-up${total === 1 ? '' : 's'} — work through them top to bottom.` : 'Your follow-up queue is clear.'}
        </p>
      </div>

      {total === 0 && (
        <Card>
          <EmptyState
            icon={<AlarmClock className="h-5 w-5" />}
            title="No pending follow-ups"
            description="When a lead needs a follow-up, it will appear here — organised by due date."
          />
        </Card>
      )}

      {SECTIONS.map((section) => {
        const items = groups[section.key];
        if (items.length === 0 && section.key !== 'today') return null;
        return (
          <section key={section.key}>
            <h2 className={`mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest ${section.tone}`}>
              {section.title}
              {items.length > 0 && <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] text-slate-600">{items.length}</span>}
            </h2>
            {items.length === 0 ? (
              <Card><p className="px-4 py-5 text-sm text-slate-400">{section.empty}</p></Card>
            ) : (
              <div className="space-y-2">
                {items.map((f) => (
                  <FollowUpRow
                    key={f.id}
                    f={f}
                    busy={busy === f.id}
                    onComplete={() => complete(f)}
                    onReschedule={() => {
                      setReschedule(f);
                      setNewDate(f.due_date >= todayISO() ? f.due_date : todayISO());
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}

      <Modal
        open={Boolean(reschedule)}
        onClose={() => setReschedule(null)}
        title="Reschedule follow-up"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReschedule(null)}>Cancel</Button>
            <Button loading={busy === reschedule?.id} onClick={doReschedule}>Save</Button>
          </>
        }
      >
        {reschedule && (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">
              {reschedule.customer_name} — {reschedule.product}
            </p>
            <Field label="New date" required>
              <Input type="date" value={newDate} min={todayISO()} onChange={(e) => setNewDate(e.target.value)} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

function FollowUpRow({ f, busy, onComplete, onReschedule }: { f: FollowUp; busy: boolean; onComplete: () => void; onReschedule: () => void }) {
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar name={f.customer_name} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/leads/${f.lead_id}`} className="truncate text-sm font-bold text-slate-900 hover:text-brand-700">
                {f.customer_name}
              </Link>
              <PriorityBadge priority={f.priority} />
            </div>
            <p className="mt-0.5 truncate text-sm text-slate-500">
              {f.product} · <span className="font-semibold text-slate-700">₹{formatAmount(f.estimated_value)}</span>
            </p>
            {f.ai_recommended_action && (
              <p className="mt-1.5 text-xs text-violet-700">💡 {f.ai_recommended_action}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
          <Badge tone={f.overdue_days > 0 ? 'red' : f.is_today ? 'amber' : 'slate'}>
            {f.overdue_days > 0 ? `${f.overdue_days} day${f.overdue_days > 1 ? 's' : ''} overdue` : dueLabel(f.due_date)}
          </Badge>
          <div className="flex gap-1.5">
            <Button size="sm" loading={busy} onClick={onComplete} icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}>
              Complete
            </Button>
            <Button size="sm" variant="secondary" onClick={onReschedule} icon={<CalendarClock className="h-3.5 w-3.5" />}>
              Reschedule
            </Button>
            <Link to={`/leads/${f.lead_id}`} className="hidden sm:block">
              <Button size="sm" variant="ghost" icon={<ExternalLink className="h-3.5 w-3.5" />}>Open</Button>
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
