import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Download, FileDown, Pencil, Trash2, X } from 'lucide-react';
import { api, downloadFile } from '../api/client';
import type { Quotation, QuotationStatus } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Card, PageSpinner, QuotationStatusBadge } from '../components/ui';
import { ConfirmDialog } from '../components/Modal';
import type { ConfirmOptions } from '../components/Modal';
import { PreviewModal } from './QuotationBuilder';
import { formatAmount, formatDate } from '../lib/format';
import { QUOTATION_STATUS_LABEL } from '../lib/status';

export default function QuotationDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { business } = useAuth();
  const [quotation, setQuotation] = useState<Quotation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      const res = await api.get<{ quotation: Quotation }>(`/quotations/${id}`);
      setQuotation(res.quotation);
    } catch {
      setError('This quotation does not exist.');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error)
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/quotations')} icon={<ArrowLeft className="h-4 w-4" />}>Back</Button>
        <Card><div className="py-10 text-center text-sm text-slate-500">{error}</div></Card>
      </div>
    );
  if (!quotation) return <PageSpinner />;

  const items = quotation.items ?? [];
  const totals = {
    subtotal: quotation.subtotal,
    discount_total: quotation.discount_total,
    tax_total: quotation.tax_total,
    grand_total: quotation.grand_total,
  };

  const setStatus = async (status: QuotationStatus) => {
    try {
      await api.put(`/quotations/${quotation.id}`, { status });
      toast.success(`Quotation marked ${QUOTATION_STATUS_LABEL[status]}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the quotation.');
    }
  };

  const downloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadFile(`/quotations/${quotation.id}/pdf`, `${quotation.number}.pdf`);
      toast.success('PDF downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not generate the PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const remove = () =>
    setConfirm({
      title: 'Delete this quotation?',
      message: `${quotation.number} will be permanently deleted.`,
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        await api.del(`/quotations/${quotation.id}`);
        toast.success('Quotation deleted.');
        navigate('/quotations');
      },
    });

  const previewLines = items.map((it) => ({
    name: it.name,
    description: it.description,
    quantity: String(it.quantity),
    unit_price: String(it.unit_price),
    discount_pct: String(it.discount_pct),
    tax_rate: String(it.tax_rate),
    line_total: it.line_total,
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/quotations')} icon={<ArrowLeft className="h-4 w-4" />}>
          Quotations
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setPreviewOpen(true)} icon={<EyeIcon />}>
            Preview
          </Button>
          <Button size="sm" loading={downloading} onClick={downloadPdf} icon={<FileDown className="h-4 w-4" />}>
            Download PDF
          </Button>
          <Link to={`/quotations/${quotation.id}/edit`}>
            <Button size="sm" variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />}>Edit</Button>
          </Link>
          <Button size="sm" variant="ghost" className="text-red-500 hover:bg-red-50" onClick={remove} icon={<Trash2 className="h-3.5 w-3.5" />}>
            Delete
          </Button>
        </div>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">{quotation.number}</h1>
              <QuotationStatusBadge status={quotation.status} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              For{' '}
              {quotation.customer_id ? (
                <Link to={`/customers/${quotation.customer_id}`} className="font-semibold text-brand-600 hover:text-brand-700">
                  {quotation.customer_name}
                </Link>
              ) : (
                <span className="font-semibold text-slate-700">{quotation.customer_name}</span>
              )}
              {quotation.customer_phone && <span className="text-slate-400"> · {quotation.customer_phone}</span>}
            </p>
            {quotation.lead && (
              <p className="mt-0.5 text-xs text-violet-600">
                Linked to lead:{' '}
                <Link to={`/leads/${quotation.lead.id}`} className="font-semibold hover:underline">
                  {quotation.lead.product}
                </Link>
              </p>
            )}
          </div>
          <div className="text-right text-sm">
            <p className="text-2xl font-extrabold text-slate-900">{formatAmount(quotation.grand_total, true)}</p>
            <p className="text-xs text-slate-400">incl. GST · {formatAmount(quotation.tax_total, true)}</p>
            <p className="mt-1 text-xs text-slate-500">Date: {formatDate(quotation.date)} · Valid: {formatDate(quotation.valid_until)}</p>
          </div>
        </div>

        {/* Status actions */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {(['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'] as QuotationStatus[])
            .filter((s) => s !== quotation.status)
            .map((s) => (
              <Button key={s} size="sm" variant={s === 'ACCEPTED' ? 'success' : s === 'REJECTED' ? 'danger' : 'secondary'} onClick={() => setStatus(s)}>
                {s === 'ACCEPTED' && <Check className="h-3.5 w-3.5" />}
                {s === 'REJECTED' && <X className="h-3.5 w-3.5" />}
                Mark {QUOTATION_STATUS_LABEL[s]}
              </Button>
            ))}
        </div>
      </Card>

      {/* Items summary */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-112 text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-bold uppercase tracking-wide text-slate-400">
                <th className="px-4 py-3 sm:px-5">Item</th>
                <th className="px-3 py-3 text-right">Qty</th>
                <th className="px-3 py-3 text-right">Rate</th>
                <th className="px-3 py-3 text-right">Disc</th>
                <th className="px-3 py-3 text-right">GST</th>
                <th className="px-4 py-3 text-right sm:px-5">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {items.map((it) => (
                <tr key={it.id ?? it.name}>
                  <td className="px-4 py-3 sm:px-5">
                    <p className="font-semibold text-slate-800">{it.name}</p>
                    {it.description && <p className="text-xs text-slate-400">{it.description}</p>}
                  </td>
                  <td className="px-3 py-3 text-right text-slate-600">{it.quantity}</td>
                  <td className="px-3 py-3 text-right text-slate-600">{formatAmount(it.unit_price, true)}</td>
                  <td className="px-3 py-3 text-right text-slate-600">{it.discount_pct ? `${it.discount_pct}%` : '—'}</td>
                  <td className="px-3 py-3 text-right text-slate-600">{it.tax_rate ? `${it.tax_rate}%` : '—'}</td>
                  <td className="px-4 py-3 text-right font-bold text-slate-800 sm:px-5">{formatAmount(it.line_total, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end border-t border-slate-100 px-4 py-4 sm:px-5">
          <div className="w-full max-w-56 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>₹{formatAmount(totals.subtotal, true)}</span></div>
            {totals.discount_total > 0 && (
              <div className="flex justify-between text-slate-600"><span>Discount</span><span>− ₹{formatAmount(totals.discount_total, true)}</span></div>
            )}
            <div className="flex justify-between text-slate-600"><span>GST</span><span>₹{formatAmount(totals.tax_total, true)}</span></div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
              <span>Grand Total</span><span>{formatAmount(totals.grand_total, true)}</span>
            </div>
          </div>
        </div>
      </Card>

      {(quotation.terms || quotation.payment_details) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {quotation.terms && (
            <Card className="p-4 sm:p-5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Terms & Conditions</p>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{quotation.terms}</p>
            </Card>
          )}
          {quotation.payment_details && (
            <Card className="p-4 sm:p-5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Payment Details</p>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{quotation.payment_details}</p>
            </Card>
          )}
        </div>
      )}

      <Button variant="secondary" className="w-full sm:hidden" loading={downloading} onClick={downloadPdf} icon={<Download className="h-4 w-4" />}>
        Download PDF
      </Button>

      <PreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        business={business}
        number={quotation.number}
        date={quotation.date}
        validUntil={quotation.valid_until}
        customerName={quotation.customer_name ?? ''}
        customerPhone={quotation.customer_phone}
        customerCompany={quotation.customer_company}
        items={previewLines}
        totals={totals}
        terms={quotation.terms}
        paymentDetails={quotation.payment_details}
        notes={quotation.notes}
      />

      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function EyeIcon() {
  return <Download className="h-3.5 w-3.5 rotate-90" />;
}
