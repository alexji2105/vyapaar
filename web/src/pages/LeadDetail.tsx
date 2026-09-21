import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Archive, CalendarClock, CheckCircle2, Copy, FileText, MessageSquareText, Pencil, Phone,
  RefreshCw, Sparkles, Trophy, XCircle,
} from 'lucide-react';
import { api, copyText, ApiError } from '../api/client';
import type { Activity, FollowUp, FollowupMessages, Language, Lead, Quotation, LeadStatus } from '../api/types';
import { LEAD_STATUSES } from '../api/types';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, CardHeader, Field, Input, PageSpinner, PriorityBadge, StatusBadge, Textarea, Avatar } from '../components/ui';
import { Modal, ConfirmDialog } from '../components/Modal';
import type { ConfirmOptions } from '../components/Modal';
import { Tabs } from '../components/ui';
import { formatDate, formatINR, timeAgo, dueLabel, todayISO, addDaysISO } from '../lib/format';
import { LEAD_STATUS_LABEL } from '../lib/status';

interface LeadDetailData {
  lead: Lead;
  followups: FollowUp[];
  quotations: Pick<Quotation, 'id' | 'number' | 'date' | 'valid_until' | 'status' | 'grand_total' | 'created_at'>[];
  activities: Activity[];
}

export default function LeadDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<LeadDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusModal, setStatusModal] = useState(false);
  const [followupModal, setFollowupModal] = useState(false);
  const [followupDate, setFollowupDate] = useState(addDaysISO(1));
  const [followupNote, setFollowupNote] = useState('');
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      setData(await api.get<LeadDetailData>(`/leads/${id}`));
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'This lead does not exist.' : 'Something went wrong. Please try again.');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error)
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/leads')} icon={<ArrowLeft className="h-4 w-4" />}>Back to Leads</Button>
        <Card><div className="py-10 text-center text-sm text-slate-500">{error}</div></Card>
      </div>
    );
  if (!data) return <PageSpinner />;
  const { lead } = data;

  const changeStatus = async (status: LeadStatus) => {
    setBusy('status');
    try {
      await api.put(`/leads/${lead.id}`, { status });
      toast.success(`Status changed to ${LEAD_STATUS_LABEL[status]}.`);
      setStatusModal(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setBusy(null);
    }
  };

  const mark = async (status: 'WON' | 'LOST') => {
    await changeStatus(status);
  };

  const scheduleFollowup = async () => {
    setBusy('followup');
    try {
      await api.post(`/leads/${lead.id}/followup`, { due_date: followupDate, note: followupNote.trim() });
      toast.success(`Follow-up scheduled for ${formatDate(followupDate)}.`);
      setFollowupModal(false);
      setFollowupNote('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not schedule the follow-up.');
    } finally {
      setBusy(null);
    }
  };

  const archive = () =>
    setConfirm({
      title: 'Archive this lead?',
      message: 'The lead will move to Archived and leave your active pipeline. You can restore it later.',
      confirmLabel: 'Archive',
      destructive: true,
      onConfirm: async () => {
        await api.del(`/leads/${lead.id}`);
        toast.success('Lead archived.');
        navigate('/leads');
      },
    });

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/leads')} icon={<ArrowLeft className="h-4 w-4" />}>
          Leads
        </Button>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => navigate(`/leads/${lead.id}/edit`)} icon={<Pencil className="h-3.5 w-3.5" />}>
            Edit
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setStatusModal(true)}>Change Status</Button>
          <Button size="sm" variant="ghost" onClick={archive} icon={<Archive className="h-3.5 w-3.5" />} className="hidden sm:inline-flex">
            Archive
          </Button>
        </div>
      </div>

      {/* Header card */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <Avatar name={lead.customer_name} className="h-12 w-12 text-base" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">{lead.customer_name}</h1>
                <PriorityBadge priority={lead.priority} />
                <StatusBadge status={lead.status} />
                {lead.ai_is_demo && lead.priority && <Badge tone="slate">demo AI</Badge>}
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {lead.customer_company && <span className="font-medium text-slate-600">{lead.customer_company} · </span>}
                <a href={`tel:${lead.customer_phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1 font-medium text-brand-600 hover:text-brand-700">
                  <Phone className="h-3.5 w-3.5" /> {lead.customer_phone}
                </a>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {lead.status !== 'WON' && (
              <Button variant="success" size="sm" loading={busy === 'status'} onClick={() => mark('WON')} icon={<Trophy className="h-3.5 w-3.5" />}>
                Mark Won
              </Button>
            )}
            {lead.status !== 'LOST' && (
              <Button variant="danger" size="sm" loading={busy === 'status'} onClick={() => mark('LOST')} icon={<XCircle className="h-3.5 w-3.5" />}>
                Mark Lost
              </Button>
            )}
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-4">
          <Info label="Product / Service" value={lead.product} className="col-span-2 sm:col-span-1" />
          <Info label="Quantity" value={lead.quantity || '—'} />
          <Info label="Estimated Value" value={lead.estimated_value ? formatINR(lead.estimated_value) : '—'} strong />
          <Info label="Source" value={lead.source} />
          <Info label="Created" value={formatDate(lead.created_at.slice(0, 10))} />
          <Info label="Last Contacted" value={lead.last_contacted_at ? formatDate(lead.last_contacted_at.slice(0, 10)) : 'Never'} />
          <Info label="Next Follow-up" value={lead.followup_date ? `${formatDate(lead.followup_date)} (${dueLabel(lead.followup_date)})` : 'Not set'} />
          <Info label="Archived" value={lead.archived ? 'Yes' : 'No'} />
        </dl>

        {lead.notes && (
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Notes</p>
            <p className="mt-1 text-sm text-slate-700">{lead.notes}</p>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* Left column: AI + message */}
        <div className="space-y-4 lg:col-span-3">
          <AIPanel lead={lead} onChanged={load} />

          {/* Actions */}
          <Card>
            <CardHeader title="ACTIONS" />
            <div className="grid gap-2 p-4 sm:grid-cols-2 sm:p-5">
              <Button variant="secondary" onClick={() => setFollowupModal(true)} icon={<CalendarClock className="h-4 w-4" />}>
                {lead.followup_date ? 'Reschedule Follow-up' : 'Schedule Follow-up'}
              </Button>
              <Link to={`/quotations/new?lead_id=${lead.id}`}>
                <Button variant="secondary" className="w-full" icon={<FileText className="h-4 w-4" />}>
                  Create Quotation
                </Button>
              </Link>
              <Button variant="secondary" onClick={() => setStatusModal(true)} icon={<CheckCircle2 className="h-4 w-4" />}>
                Change Status
              </Button>
              <Button variant="secondary" onClick={() => navigate(`/leads/${lead.id}/edit`)} icon={<Pencil className="h-4 w-4" />}>
                Edit Lead
              </Button>
            </div>
          </Card>

          {/* Quotations for this lead */}
          {data.quotations.length > 0 && (
            <Card>
              <CardHeader title="QUOTATIONS" />
              <ul className="divide-y divide-slate-100">
                {data.quotations.map((q) => (
                  <li key={q.id}>
                    <Link to={`/quotations/${q.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-slate-50 sm:px-5">
                      <div>
                        <p className="text-sm font-bold text-slate-800">{q.number}</p>
                        <p className="text-xs text-slate-400">{formatDate(q.date)} · valid until {formatDate(q.valid_until)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-slate-800">{formatINR(q.grand_total, { decimals: true })}</p>
                        <QuotationStatusTag status={q.status} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {/* Right column: timeline + followups */}
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="FOLLOW-UPS" />
            {data.followups.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-400">No follow-ups scheduled.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.followups.slice(0, 6).map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-700">{formatDate(f.due_date)}</p>
                      <p className="truncate text-xs text-slate-400">{f.note || (f.status === 'done' ? 'Completed' : 'Pending')}</p>
                    </div>
                    {f.status === 'done' ? (
                      <Badge tone="emerald"><CheckCircle2 className="h-3 w-3" /> Done</Badge>
                    ) : (
                      <Badge tone={f.due_date < todayISO() ? 'red' : 'amber'}>{dueLabel(f.due_date)}</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="ACTIVITY TIMELINE" />
            {data.activities.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-400">No activity yet.</p>
            ) : (
              <ol className="relative space-y-0 px-4 py-3 sm:px-5">
                {data.activities.map((a, i) => (
                  <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < data.activities.length - 1 && <span className="absolute left-[7px] top-5 h-full w-px bg-slate-200" aria-hidden />}
                    <span className="relative mt-1 h-[9px] w-[9px] shrink-0 rounded-full border-2 border-brand-500 bg-white" />
                    <div className="min-w-0">
                      <p className="text-xs leading-snug text-slate-700">{a.message}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{formatDate(a.created_at.slice(0, 10))} · {timeAgo(a.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {/* Status modal */}
      <Modal open={statusModal} onClose={() => setStatusModal(false)} title="Change Status">
        <div className="grid grid-cols-2 gap-2">
          {LEAD_STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => changeStatus(s)}
              disabled={busy === 'status' || s === lead.status}
              className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                s === lead.status
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-slate-200 text-slate-700 hover:border-brand-300 hover:bg-brand-50/40 disabled:opacity-50'
              }`}
            >
              {LEAD_STATUS_LABEL[s]}
              {s === lead.status && <span className="ml-1 text-xs">(current)</span>}
            </button>
          ))}
        </div>
      </Modal>

      {/* Follow-up modal */}
      <Modal
        open={followupModal}
        onClose={() => setFollowupModal(false)}
        title="Schedule Follow-up"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFollowupModal(false)}>Cancel</Button>
            <Button loading={busy === 'followup'} onClick={scheduleFollowup}>Save</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Follow-up date" required>
            <Input type="date" value={followupDate} min={todayISO()} onChange={(e) => setFollowupDate(e.target.value)} />
          </Field>
          <Field label="Note (optional)">
            <Input value={followupNote} onChange={(e) => setFollowupNote(e.target.value)} placeholder="e.g. Call after 5 PM" />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function Info({ label, value, strong, className }: { label: string; value: string; strong?: boolean; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-0.5 break-words ${strong ? 'text-base font-extrabold text-slate-900' : 'font-medium text-slate-700'}`}>{value}</dd>
    </div>
  );
}

function QuotationStatusTag({ status }: { status: string }) {
  const tones: Record<string, string> = {
    DRAFT: 'bg-slate-100 text-slate-600',
    SENT: 'bg-blue-50 text-blue-700',
    ACCEPTED: 'bg-emerald-50 text-emerald-700',
    REJECTED: 'bg-red-50 text-red-600',
    EXPIRED: 'bg-amber-50 text-amber-700',
  };
  return <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${tones[status] ?? tones.DRAFT}`}>{status}</span>;
}

// ── AI analysis + follow-up messages ───────────────────────────────────────
function AIPanel({ lead, onChanged }: { lead: Lead; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const [language, setLanguage] = useState<Language>('hinglish');
  const [messages, setMessages] = useState<FollowupMessages | null>(lead.ai_messages);
  const [regenerating, setRegenerating] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');

  useEffect(() => setMessages(lead.ai_messages), [lead.ai_messages]);

  const currentMessage = messages?.[language] ?? '';

  const regenerate = async () => {
    setRegenerating(true);
    try {
      const res = await api.post<{ messages: FollowupMessages & { isDemo: boolean } }>('/ai/generate-followup', { lead_id: lead.id });
      setMessages(res.messages);
      toast.success('New follow-up message ready.');
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI is busy. Please try again in a moment.');
    } finally {
      setRegenerating(false);
    }
  };

  const analyze = async () => {
    setAnalyzing(true);
    try {
      await api.post('/ai/analyze-lead', { lead_id: lead.id });
      toast.success('AI analysis updated.');
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI is busy. Please try again in a moment.');
    } finally {
      setAnalyzing(false);
    }
  };

  const copy = async () => {
    const ok = await copyText(currentMessage);
    if (ok) toast.success('Message copied. Paste it in WhatsApp and send.');
    else toast.error('Could not copy. Please select and copy manually.');
  };

  const saveEdit = async () => {
    if (!messages) return;
    const updated = { ...messages, [language]: editText.trim() };
    try {
      await api.put(`/leads/${lead.id}`, { ai_messages: updated });
      setMessages(updated);
      setEditing(false);
      toast.success('Message updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the message.');
    }
  };

  const hasAnalysis = Boolean(lead.priority);

  return (
    <Card>
      <CardHeader
        title="AI ANALYSIS"
        action={
          hasAnalysis ? (
            <button onClick={analyze} disabled={analyzing} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 disabled:text-slate-400">
              <RefreshCw className={`h-3 w-3 ${analyzing ? 'animate-spin' : ''}`} /> Re-analyze
            </button>
          ) : undefined
        }
      />
      {!hasAnalysis ? (
        <div className="p-5 text-center">
          <p className="text-sm text-slate-500">This lead hasn't been analysed yet.</p>
          <Button className="mt-3" loading={analyzing} onClick={analyze} icon={<Sparkles className="h-4 w-4" />}>
            Analyse with AI
          </Button>
        </div>
      ) : (
        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={lead.priority} />
            {lead.ai_score !== null && (
              <Badge tone="slate">Score {lead.ai_score}/100</Badge>
            )}
            {lead.ai_is_demo && <Badge tone="violet">Demo AI</Badge>}
          </div>
          {lead.ai_reason && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Why</p>
              <p className="mt-1 text-sm text-slate-700">{lead.ai_reason}</p>
            </div>
          )}
          {lead.ai_recommended_action && (
            <div className="rounded-xl bg-violet-50/70 px-3.5 py-3 ring-1 ring-inset ring-violet-100">
              <p className="text-[11px] font-bold uppercase tracking-wide text-violet-500">Recommended action</p>
              <p className="mt-1 text-sm font-medium text-violet-900">{lead.ai_recommended_action}</p>
            </div>
          )}
          {lead.ai_followup_days !== null && (
            <p className="text-xs text-slate-400">AI suggests following up in {lead.ai_followup_days === 0 ? 'a day' : `${lead.ai_followup_days} day${lead.ai_followup_days > 1 ? 's' : ''}`}.</p>
          )}
        </div>
      )}

      {/* Follow-up message composer */}
      {messages && (
        <div className="border-t border-slate-100 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
              <MessageSquareText className="h-4 w-4 text-emerald-500" /> Follow-up message
            </p>
            <p className="text-[11px] text-slate-400">You send it — we never auto-send.</p>
          </div>
          <Tabs
            tabs={[
              { value: 'hinglish', label: 'Hinglish' },
              { value: 'hindi', label: 'हिंदी' },
              { value: 'english', label: 'English' },
            ]}
            value={language}
            onChange={setLanguage}
          />
          {editing ? (
            <div className="mt-3">
              <Textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={4} />
              <div className="mt-2 flex justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
                <Button size="sm" onClick={saveEdit}>Save</Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 rounded-xl bg-emerald-50/60 px-4 py-3.5 ring-1 ring-inset ring-emerald-100">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{currentMessage}</p>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={copy} icon={<Copy className="h-3.5 w-3.5" />}>Copy</Button>
            <Button size="sm" variant="secondary" loading={regenerating} onClick={regenerate} icon={<RefreshCw className="h-3.5 w-3.5" />}>
              Regenerate
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setEditText(currentMessage);
                setEditing(true);
              }}
              icon={<Pencil className="h-3.5 w-3.5" />}
            >
              Edit
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
