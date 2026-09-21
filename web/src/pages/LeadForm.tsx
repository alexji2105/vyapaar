import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { LEAD_SOURCES, LEAD_STATUSES } from '../api/types';
import type { Lead } from '../api/types';
import { useToast } from '../context/ToastContext';
import { Button, Card, CardHeader, Field, Input, PageSpinner, Select, Textarea } from '../components/ui';
import { LEAD_STATUS_LABEL } from '../lib/status';
import { todayISO } from '../lib/format';

interface FormState {
  customer_name: string;
  phone: string;
  product: string;
  quantity: string;
  estimated_value: string;
  source: string;
  notes: string;
  followup_date: string;
  status: Lead['status'];
}

/** Add/Edit lead. On save, the backend runs AI analysis automatically. */
export default function LeadForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<FormState>({
    customer_name: '',
    phone: '',
    product: '',
    quantity: '',
    estimated_value: '',
    source: 'WhatsApp',
    notes: '',
    followup_date: '',
    status: 'NEW',
  });

  useEffect(() => {
    if (!id) return;
    api
      .get<{ lead: Lead }>(`/leads/${id}`)
      .then(({ lead }) => {
        setForm({
          customer_name: lead.customer_name,
          phone: lead.customer_phone,
          product: lead.product,
          quantity: lead.quantity,
          estimated_value: lead.estimated_value ? String(lead.estimated_value) : '',
          source: lead.source || 'Other',
          notes: lead.notes,
          followup_date: lead.followup_date ?? '',
          status: lead.status,
        });
        setLoading(false);
      })
      .catch(() => {
        toast.error('Could not load this lead.');
        navigate('/leads');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (form.customer_name.trim().length < 2) errs.customer_name = 'Enter the customer name.';
    if (form.phone.replace(/\D/g, '').length < 10) errs.phone = 'Enter a valid 10-digit phone number.';
    if (form.product.trim().length < 2) errs.product = 'What did the customer ask for?';
    const value = Number(form.estimated_value);
    if (form.estimated_value && (!Number.isFinite(value) || value < 0)) errs.estimated_value = 'Enter a valid amount.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const payload = {
        customer_name: form.customer_name.trim(),
        phone: form.phone.trim(),
        product: form.product.trim(),
        quantity: form.quantity.trim(),
        estimated_value: form.estimated_value ? Number(form.estimated_value) : 0,
        source: form.source,
        notes: form.notes.trim(),
        followup_date: form.followup_date || undefined,
      };
      if (isEdit) {
        await api.put(`/leads/${id}`, { ...payload, status: form.status });
        toast.success('Lead updated.');
        navigate(`/leads/${id}`);
      } else {
        const res = await api.post<{ lead: Lead }>('/leads', payload);
        toast.success('Lead created successfully. AI analysis is ready.');
        navigate(`/leads/${res.lead.id}`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  if (loading) return <PageSpinner />;

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate(-1)} icon={<ArrowLeft className="h-4 w-4" />}>
          Back
        </Button>
      </div>
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">{isEdit ? 'Edit Lead' : 'Add Lead'}</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {isEdit ? 'Update the enquiry details.' : 'Note the enquiry like you would in your diary — AI does the analysis.'}
        </p>
      </div>

      <Card>
        <CardHeader title="CUSTOMER" />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Field label="Customer Name" required error={errors.customer_name}>
            <Input value={form.customer_name} onChange={set('customer_name')} placeholder="e.g. Amit Sharma" autoFocus={!isEdit} />
          </Field>
          <Field label="Phone Number" required error={errors.phone} hint="Used to group a customer's enquiries.">
            <Input type="tel" inputMode="numeric" value={form.phone} onChange={set('phone')} placeholder="e.g. 98110 22334" />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader title="ENQUIRY" />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Field label="Product / Service" required error={errors.product} className="sm:col-span-2">
            <Input value={form.product} onChange={set('product')} placeholder="e.g. Industrial LED lights (150W)" />
          </Field>
          <Field label="Quantity">
            <Input value={form.quantity} onChange={set('quantity')} placeholder="e.g. 500 pcs" />
          </Field>
          <Field label="Estimated Value (₹)" error={errors.estimated_value} hint="Approximate deal value — helps AI prioritise.">
            <Input type="number" inputMode="numeric" min="0" value={form.estimated_value} onChange={set('estimated_value')} placeholder="e.g. 120000" />
          </Field>
          <Field label="Lead Source">
            <Select value={form.source} onChange={set('source')}>
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="Follow-up Date" hint={isEdit ? undefined : 'Leave empty and AI will suggest one.'}>
            <Input type="date" min={isEdit ? undefined : todayISO()} value={form.followup_date} onChange={set('followup_date')} />
          </Field>
          {isEdit && (
            <Field label="Status" className="sm:col-span-2">
              <Select value={form.status} onChange={set('status')}>
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>{LEAD_STATUS_LABEL[s]}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Notes" className="sm:col-span-2" hint="What exactly did the customer say? AI uses only this — it never invents facts.">
            <Textarea value={form.notes} onChange={set('notes')} placeholder="e.g. Asked for final price and delivery time." />
          </Field>
        </div>
      </Card>

      <div className="flex items-center justify-end gap-2 pb-4">
        <Button type="button" variant="secondary" onClick={() => navigate(-1)}>Cancel</Button>
        <Button type="submit" loading={busy}>
          {isEdit ? 'Save Changes' : 'Save Lead'}
        </Button>
      </div>
    </form>
  );
}
