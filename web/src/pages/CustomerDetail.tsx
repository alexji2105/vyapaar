import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, Phone, Plus, Users } from 'lucide-react';
import { api, copyText } from '../api/client';
import type { Activity, Customer, Lead, Quotation } from '../api/types';
import { useToast } from '../context/ToastContext';
import { Avatar, Button, Card, CardHeader, EmptyState, PageSpinner, PriorityBadge, QuotationStatusBadge, StatusBadge } from '../components/ui';
import { formatAmount, formatDate, timeAgo } from '../lib/format';

interface CustomerDetailData {
  customer: Customer;
  leads: Lead[];
  quotations: Pick<Quotation, 'id' | 'number' | 'date' | 'status' | 'grand_total'>[];
  activities: Activity[];
}

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<CustomerDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      setData(await api.get<CustomerDetailData>(`/customers/${id}`));
    } catch {
      setError('This customer does not exist.');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error)
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/customers')} icon={<ArrowLeft className="h-4 w-4" />}>Back</Button>
        <Card><div className="py-10 text-center text-sm text-slate-500">{error}</div></Card>
      </div>
    );
  if (!data) return <PageSpinner />;
  const { customer, leads, quotations, activities } = data;

  const copyPhone = async () => {
    const ok = await copyText(customer.phone);
    if (ok) toast.success('Phone number copied.');
  };

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={() => navigate('/customers')} icon={<ArrowLeft className="h-4 w-4" />}>
        Customers
      </Button>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Avatar name={customer.name} className="h-12 w-12 text-base" />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">{customer.name}</h1>
              {customer.company && <p className="text-sm font-medium text-slate-500">{customer.company}</p>}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                <button onClick={copyPhone} className="inline-flex items-center gap-1 font-medium text-brand-600 hover:text-brand-700">
                  <Phone className="h-3.5 w-3.5" /> {customer.phone}
                </button>
                {customer.email && <span>{customer.email}</span>}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Link to={`/leads/new`} state={{ customerName: customer.name, phone: customer.phone }}>
              <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />}>Add Lead</Button>
            </Link>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Total Enquiries</dt>
            <dd className="mt-0.5 text-lg font-extrabold text-slate-900">{leads.length}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Won Deals</dt>
            <dd className="mt-0.5 text-lg font-extrabold text-emerald-600">{leads.filter((l) => l.status === 'WON').length}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Won Value</dt>
            <dd className="mt-0.5 text-lg font-extrabold text-slate-900">
              ₹{formatAmount(leads.filter((l) => l.status === 'WON').reduce((a, l) => a + l.estimated_value, 0))}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Customer Since</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-700">{formatDate(customer.created_at.slice(0, 10))}</dd>
          </div>
        </dl>

        {customer.notes && (
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Notes</p>
            <p className="mt-1 text-sm text-slate-700">{customer.notes}</p>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card>
            <CardHeader title={`LEADS (${leads.length})`} />
            {leads.length === 0 ? (
              <EmptyState icon={<Users className="h-5 w-5" />} title="No leads for this customer yet" />
            ) : (
              <ul className="divide-y divide-slate-100">
                {leads.map((l) => (
                  <li key={l.id}>
                    <Link to={`/leads/${l.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{l.product}</p>
                        <p className="text-xs text-slate-400">
                          ₹{formatAmount(l.estimated_value)} · {formatDate(l.created_at.slice(0, 10))}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <PriorityBadge priority={l.priority} />
                        <StatusBadge status={l.status} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {quotations.length > 0 && (
            <Card>
              <CardHeader title={`QUOTATIONS (${quotations.length})`} />
              <ul className="divide-y divide-slate-100">
                {quotations.map((q) => (
                  <li key={q.id}>
                    <Link to={`/quotations/${q.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-slate-400" />
                        <div>
                          <p className="text-sm font-bold text-brand-700">{q.number}</p>
                          <p className="text-xs text-slate-400">{formatDate(q.date)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-slate-800">₹{formatAmount(q.grand_total, true)}</span>
                        <QuotationStatusBadge status={q.status} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Card className="h-fit lg:col-span-2">
          <CardHeader title="INTERACTION TIMELINE" />
          {activities.length === 0 ? (
            <EmptyState title="No interactions yet" />
          ) : (
            <ol className="max-h-96 space-y-0 overflow-y-auto px-4 py-3 sm:px-5">
              {activities.map((a, i) => (
                <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < activities.length - 1 && <span className="absolute left-[7px] top-5 h-full w-px bg-slate-200" aria-hidden />}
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
  );
}
