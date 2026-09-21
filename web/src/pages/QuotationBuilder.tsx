import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, Plus, Save, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { Business, Customer, Lead, Quotation, QuotationItem, Paginated } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Card, CardHeader, Field, Input, PageSpinner, Select, Textarea } from '../components/ui';
import { Modal } from '../components/Modal';
import { formatAmount, formatINR, todayISO, addDaysISO, formatDate } from '../lib/format';
import { QUOTATION_STATUS_LABEL } from '../lib/status';

interface LineItem {
  name: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount_pct: string;
  tax_rate: string;
}

const emptyItem: LineItem = { name: '', description: '', quantity: '1', unit_price: '', discount_pct: '', tax_rate: '' };

const num = (v: string) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

/** Mirrors the server-side computeTotals() so the preview always matches the saved PDF. */
function computeTotals(items: LineItem[]) {
  let subtotal = 0;
  let discount = 0;
  let tax = 0;
  const lines = items.map((it) => {
    const gross = num(it.quantity) * num(it.unit_price);
    const disc = (gross * num(it.discount_pct)) / 100;
    const taxable = gross - disc;
    const taxAmt = (taxable * num(it.tax_rate)) / 100;
    subtotal += gross;
    discount += disc;
    tax += taxAmt;
    return { ...it, line_total: Math.round((taxable + taxAmt) * 100) / 100 };
  });
  return {
    lines,
    subtotal: Math.round(subtotal * 100) / 100,
    discount_total: Math.round(discount * 100) / 100,
    tax_total: Math.round(tax * 100) / 100,
    grand_total: Math.round((subtotal - discount + tax) * 100) / 100,
  };
}

export default function QuotationBuilder() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { business } = useAuth();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [date, setDate] = useState(todayISO());
  const [validUntil, setValidUntil] = useState(addDaysISO(15));
  const [status, setStatus] = useState('DRAFT');
  const [terms, setTerms] = useState('');
  const [paymentDetails, setPaymentDetails] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<LineItem[]>([{ ...emptyItem }]);
  const [leadContext, setLeadContext] = useState<Lead | null>(null);

  useEffect(() => {
    const init = async () => {
      try {
        const custRes = await api.get<Paginated<Customer>>('/customers?per_page=100');
        setCustomers(custRes.data);
        if (isEdit && id) {
          const res = await api.get<{ quotation: Quotation }>(`/quotations/${id}`);
          const qt = res.quotation;
          setCustomerId(qt.customer_id ?? '');
          setDate(qt.date);
          setValidUntil(qt.valid_until);
          setStatus(qt.status);
          setTerms(qt.terms);
          setPaymentDetails(qt.payment_details);
          setNotes(qt.notes);
          setItems(
            (qt.items ?? []).map((it: QuotationItem) => ({
              name: it.name,
              description: it.description,
              quantity: String(it.quantity),
              unit_price: String(it.unit_price),
              discount_pct: String(it.discount_pct),
              tax_rate: String(it.tax_rate),
            }))
          );
        } else {
          // Prefill from settings + optional ?lead_id= context.
          setTerms(business?.terms_text ?? '');
          setPaymentDetails(business?.payment_terms ?? '');
          if (business?.default_tax_rate) {
            setItems([{ ...emptyItem, tax_rate: String(business.default_tax_rate) }]);
          }
          const leadId = params.get('lead_id');
          if (leadId) {
            const res = await api.get<{ lead: Lead }>(`/leads/${leadId}`);
            const lead = res.lead;
            setLeadContext(lead);
            setCustomerId(lead.customer_id);
            setItems([
              {
                ...emptyItem,
                name: lead.product,
                quantity: lead.quantity || '1',
                tax_rate: String(business?.default_tax_rate ?? 18),
              },
            ]);
          }
        }
      } catch {
        toast.error('Could not load the quotation.');
        navigate('/quotations');
        return;
      }
      setLoading(false);
    };
    void init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit]);

  const totals = useMemo(() => computeTotals(items), [items]);

  const setItem = (idx: number, key: keyof LineItem, value: string) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [key]: value } : it)));

  const addItem = () => setItems((prev) => [...prev, { ...emptyItem, tax_rate: String(business?.default_tax_rate ?? '') }]);
  const removeItem = (idx: number) => setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));

  const onCustomerSelect = (value: string) => {
    setCustomerId(value);
    if (value) {
      setCustomerName('');
      setCustomerPhone('');
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((it) => it.name.trim());
    if (validItems.length === 0) {
      toast.error('Add at least one item with a name.');
      return;
    }
    if (!customerId && !(customerName.trim() && customerPhone.trim())) {
      toast.error('Select a customer, or enter a name and phone number.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        customer_id: customerId || undefined,
        customer_name: customerName.trim() || undefined,
        customer_phone: customerPhone.trim() || undefined,
        date,
        valid_until: validUntil,
        status,
        terms,
        payment_details: paymentDetails,
        notes,
        items: validItems.map((it) => ({
          name: it.name.trim(),
          description: it.description.trim(),
          quantity: num(it.quantity) || 0,
          unit_price: num(it.unit_price),
          discount_pct: num(it.discount_pct),
          tax_rate: num(it.tax_rate),
        })),
      };
      if (isEdit && id) {
        await api.put(`/quotations/${id}`, payload);
        toast.success('Quotation saved.');
        navigate(`/quotations/${id}`);
      } else {
        const res = await api.post<{ quotation: Quotation }>('/quotations', { ...payload, lead_id: leadContext?.id });
        toast.success('Quotation saved.');
        navigate(`/quotations/${res.quotation.id}`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  if (loading) return <PageSpinner />;

  const selectedCustomer = customers.find((c) => c.id === customerId);

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate(-1)} icon={<ArrowLeft className="h-4 w-4" />}>
          Back
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => setPreviewOpen(true)} icon={<Eye className="h-4 w-4" />}>
            Preview
          </Button>
          <Button type="submit" loading={busy} icon={<Save className="h-4 w-4" />}>
            Save Quotation
          </Button>
        </div>
      </div>

      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">{isEdit ? 'Edit Quotation' : 'New Quotation'}</h1>
        {leadContext && (
          <p className="mt-0.5 text-sm text-violet-600">Linked to lead: {leadContext.customer_name} — {leadContext.product}</p>
        )}
      </div>

      {/* Customer + meta */}
      <Card>
        <CardHeader title="QUOTATION DETAILS" />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Field label="Customer" className="sm:col-span-2">
            <Select value={customerId} onChange={(e) => onCustomerSelect(e.target.value)}>
              <option value="">{leadContext ? `${leadContext.customer_name} (from lead)` : 'Select a customer…'}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.company ? ` — ${c.company}` : ''} · {c.phone}
                </option>
              ))}
            </Select>
          </Field>
          {!customerId && (
            <>
              <Field label="Customer Name" required>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="e.g. Amit Sharma" />
              </Field>
              <Field label="Phone Number" required>
                <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="e.g. 98110 22334" inputMode="tel" />
              </Field>
            </>
          )}
          <Field label="Quotation Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Valid Until">
            <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(QUOTATION_STATUS_LABEL).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      {/* Line items */}
      <Card>
        <CardHeader title="ITEMS" />
        <div className="space-y-3 p-4 sm:p-5">
          {/* Desktop rows */}
          <div className="hidden gap-2 lg:grid lg:grid-cols-[1fr_90px_110px_80px_80px_36px]">
            {['Item', 'Qty', 'Unit Price ₹', 'Disc %', 'GST %', ''].map((h) => (
              <p key={h} className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{h}</p>
            ))}
          </div>
          {items.map((it, idx) => {
            const line = totals.lines[idx];
            return (
              <div key={idx} className="rounded-xl border border-slate-200 p-3 lg:rounded-none lg:border-0 lg:p-0">
                <div className="grid gap-2 lg:grid-cols-[1fr_90px_110px_80px_80px_36px] lg:items-center">
                  <Field label={`Item ${idx + 1}`}>
                    <Input value={it.name} onChange={(e) => setItem(idx, 'name', e.target.value)} placeholder="Product or service" />
                    <Input
                      value={it.description}
                      onChange={(e) => setItem(idx, 'description', e.target.value)}
                      placeholder="Description (optional)"
                      className="mt-2 text-xs"
                    />
                    <p className="mt-1.5 text-right text-xs font-semibold text-slate-500 lg:hidden">
                      Line total: ₹{formatAmount(line?.line_total ?? 0, true)}
                    </p>
                  </Field>
                  <Field label="Qty">
                    <Input type="number" inputMode="decimal" min="0" step="any" value={it.quantity} onChange={(e) => setItem(idx, 'quantity', e.target.value)} />
                  </Field>
                  <Field label="Unit Price ₹">
                    <Input type="number" inputMode="decimal" min="0" step="any" value={it.unit_price} onChange={(e) => setItem(idx, 'unit_price', e.target.value)} placeholder="0" />
                  </Field>
                  <Field label="Disc %">
                    <Input type="number" inputMode="decimal" min="0" max="100" step="any" value={it.discount_pct} onChange={(e) => setItem(idx, 'discount_pct', e.target.value)} placeholder="0" />
                  </Field>
                  <Field label="GST %">
                    <Input type="number" inputMode="decimal" min="0" max="50" step="any" value={it.tax_rate} onChange={(e) => setItem(idx, 'tax_rate', e.target.value)} placeholder="18" />
                  </Field>
                  <div className="flex items-center justify-between gap-2 lg:justify-center">
                    <p className="hidden text-right text-sm font-bold text-slate-700 lg:block" title="Line total">
                      ₹{formatAmount(line?.line_total ?? 0, true)}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-red-400 hover:bg-red-50 hover:text-red-600"
                      onClick={() => removeItem(idx)}
                      disabled={items.length === 1}
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
          <Button type="button" variant="secondary" size="sm" onClick={addItem} icon={<Plus className="h-4 w-4" />}>
            Add Item
          </Button>
        </div>
      </Card>

      {/* Terms + totals */}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="TERMS & PAYMENT" />
          <div className="space-y-4 p-4 sm:p-5">
            <Field label="Terms & Conditions">
              <Textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={5} placeholder="Delivery, payment, warranty terms…" />
            </Field>
            <Field label="Payment Details">
              <Textarea value={paymentDetails} onChange={(e) => setPaymentDetails(e.target.value)} rows={3} placeholder="Bank account / UPI details…" />
            </Field>
            <Field label="Notes (internal + printed)">
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Samples delivered on 20 Sep" />
            </Field>
          </div>
        </Card>
        <Card className="h-fit lg:col-span-2">
          <CardHeader title="TOTALS" />
          <div className="space-y-2 p-4 text-sm sm:p-5">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-800">₹{formatAmount(totals.subtotal, true)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span className="font-semibold text-slate-800">− ₹{formatAmount(totals.discount_total, true)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>GST</span>
              <span className="font-semibold text-slate-800">₹{formatAmount(totals.tax_total, true)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-extrabold text-slate-900">
              <span>Grand Total</span>
              <span>{formatINR(totals.grand_total, { decimals: true })}</span>
            </div>
            <p className="pt-1 text-[11px] text-slate-400">Business: {business?.name || '—'}</p>
          </div>
        </Card>
      </div>

      <PreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        business={business}
        number={isEdit ? '' : 'Preview'}
        date={date}
        validUntil={validUntil}
        customerName={selectedCustomer?.name || customerName}
        customerPhone={selectedCustomer?.phone || customerPhone}
        customerCompany={selectedCustomer?.company ?? ''}
        items={totals.lines}
        totals={totals}
        terms={terms}
        paymentDetails={paymentDetails}
        notes={notes}
      />
    </form>
  );
}

// ── Shared quotation preview (used by builder + detail page) ───────────────
export function PreviewModal(props: {
  open: boolean;
  onClose: () => void;
  business: Business | null | undefined;
  number: string;
  date: string;
  validUntil: string;
  customerName: string;
  customerPhone?: string;
  customerCompany?: string;
  items: Array<LineItem & { line_total: number }>;
  totals: { subtotal: number; discount_total: number; tax_total: number; grand_total: number };
  terms: string;
  paymentDetails: string;
  notes: string;
  footer?: React.ReactNode;
}) {
  const { business, items, totals } = props;
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title="Quotation Preview"
      wide
      footer={props.footer ?? <Button variant="secondary" onClick={props.onClose}>Close</Button>}
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-lg font-extrabold text-slate-900">{business?.name || 'Your Business'}</p>
            <p className="mt-0.5 whitespace-pre-line text-xs text-slate-500">{business?.address}</p>
            <p className="text-xs text-slate-500">{[business?.phone, business?.email].filter(Boolean).join(' · ')}</p>
            {business?.gstin && <p className="text-xs font-semibold text-slate-600">GSTIN: {business.gstin}</p>}
          </div>
          <div className="text-right">
            <p className="text-xl font-extrabold tracking-tight text-brand-700">QUOTATION</p>
            {props.number && props.number !== 'Preview' && <p className="text-xs text-slate-500">No: {props.number}</p>}
            <p className="text-xs text-slate-500">Date: {formatDate(props.date)}</p>
            <p className="text-xs text-slate-500">Valid until: {formatDate(props.validUntil)}</p>
          </div>
        </div>

        <div className="mt-5 border-y border-slate-100 py-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Quotation for</p>
          <p className="mt-0.5 font-bold text-slate-900">{props.customerCompany || props.customerName || 'Customer'}</p>
          {props.customerName && props.customerCompany && <p className="text-xs text-slate-500">{props.customerName}</p>}
          {props.customerPhone && <p className="text-xs text-slate-500">{props.customerPhone}</p>}
        </div>

        <table className="mt-4 w-full text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-[10px] font-bold uppercase tracking-wide text-slate-400">
              <th className="py-2 pr-2">Item</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Rate</th>
              <th className="hidden py-2 text-right sm:table-cell">Disc</th>
              <th className="hidden py-2 text-right sm:table-cell">GST</th>
              <th className="py-2 pl-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {items.map((it, i) => (
              <tr key={i}>
                <td className="py-2 pr-2">
                  <p className="font-semibold text-slate-800">{it.name}</p>
                  {it.description && <p className="text-xs text-slate-400">{it.description}</p>}
                </td>
                <td className="py-2 text-right text-slate-600">{it.quantity}</td>
                <td className="py-2 text-right text-slate-600">{formatAmount(parseFloat(it.unit_price) || 0, true)}</td>
                <td className="hidden py-2 text-right text-slate-600 sm:table-cell">{it.discount_pct ? `${it.discount_pct}%` : '—'}</td>
                <td className="hidden py-2 text-right text-slate-600 sm:table-cell">{it.tax_rate ? `${it.tax_rate}%` : '—'}</td>
                <td className="py-2 pl-2 text-right font-bold text-slate-800">{formatAmount(it.line_total, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <div className="w-full max-w-56 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>₹{formatAmount(totals.subtotal, true)}</span></div>
            {totals.discount_total > 0 && (
              <div className="flex justify-between text-slate-600"><span>Discount</span><span>− ₹{formatAmount(totals.discount_total, true)}</span></div>
            )}
            <div className="flex justify-between text-slate-600"><span>GST</span><span>₹{formatAmount(totals.tax_total, true)}</span></div>
            <div className="flex justify-between rounded-lg bg-brand-600 px-3 py-2 font-extrabold text-white">
              <span>Grand Total</span><span>₹{formatAmount(totals.grand_total, true)}</span>
            </div>
          </div>
        </div>

        {props.terms && (
          <div className="mt-5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Terms & Conditions</p>
            <p className="mt-1 whitespace-pre-line text-xs text-slate-500">{props.terms}</p>
          </div>
        )}
        {props.paymentDetails && (
          <div className="mt-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Payment Details</p>
            <p className="mt-1 whitespace-pre-line text-xs text-slate-500">{props.paymentDetails}</p>
          </div>
        )}
        {props.notes && (
          <div className="mt-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Notes</p>
            <p className="mt-1 text-xs text-slate-500">{props.notes}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
