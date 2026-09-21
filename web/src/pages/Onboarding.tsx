import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, MessageSquare, PartyPopper } from 'lucide-react';
import clsx from 'clsx';
import { Logo } from '../components/layout/AppLayout';
import { Button, Field, Input, Select } from '../components/ui';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../api/client';

const CHANNEL_OPTIONS = ['WhatsApp', 'Phone', 'IndiaMART', 'Website', 'Instagram', 'Other'];
const INDUSTRIES = [
  'Wholesale / Distribution', 'Manufacturing', 'Trading', 'Furniture', 'Garments / Textiles',
  'Electrical / Hardware', 'Food / Agri', 'Agency / Services', 'Retail Shop', 'Other',
];

const STEPS = ['Business type', 'Business name', 'Customer channels', 'Ready'];

export default function Onboarding() {
  const { business, setBusiness } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [industry, setIndustry] = useState(business?.industry || '');
  const [name, setName] = useState('');
  const [channels, setChannels] = useState<string[]>(business?.contact_channels?.length ? business.contact_channels : ['WhatsApp']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleChannel = (c: string) =>
    setChannels((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.put<{ business: typeof business }>('/business', {
        name: name.trim(),
        industry,
        contact_channels: channels,
        onboarded: true,
      });
      if (res.business) setBusiness(res.business);
      toast.success('Your workspace is ready!');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  const canNext = step === 0 ? industry !== '' : step === 1 ? name.trim().length >= 2 : step === 2 ? channels.length > 0 : true;

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <div className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6">
        <div className="mb-8 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <Logo small />
            <span className="font-extrabold tracking-tight text-slate-900">VyaparFollow</span>
          </Link>
          <p className="text-xs font-semibold text-slate-400">
            Step {Math.min(step + 1, 4)} of 4
          </p>
        </div>

        {/* Progress */}
        <div className="mb-8 flex gap-1.5">
          {STEPS.map((s, i) => (
            <div key={s} className={clsx('h-1.5 flex-1 rounded-full', i <= step ? 'bg-brand-600' : 'bg-slate-200')} />
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          {step === 0 && (
            <>
              <StepTitle icon={<Building2 className="h-5 w-5" />} title="What type of business do you run?" subtitle="This helps us tailor suggestions for you." />
              <Field label="Business type">
                <Select value={industry} onChange={(e) => setIndustry(e.target.value)}>
                  <option value="">Select your business type…</option>
                  {INDUSTRIES.map((i) => (
                    <option key={i} value={i}>{i}</option>
                  ))}
                </Select>
              </Field>
            </>
          )}

          {step === 1 && (
            <>
              <StepTitle icon={<Building2 className="h-5 w-5" />} title="What's your business name?" subtitle="This appears on quotations and your dashboard." />
              <Field label="Business name">
                <Input autoFocus placeholder="e.g. Sharma Industrial Supplies" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && canNext && setStep(2)} />
              </Field>
            </>
          )}

          {step === 2 && (
            <>
              <StepTitle icon={<MessageSquare className="h-5 w-5" />} title="How do customers usually contact you?" subtitle="Select all that apply. You can change this later." />
              <div className="flex flex-wrap gap-2">
                {CHANNEL_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleChannel(c)}
                    className={clsx(
                      'rounded-full border px-4 py-2 text-sm font-semibold transition',
                      channels.includes(c)
                        ? 'border-brand-600 bg-brand-50 text-brand-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <div className="text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <PartyPopper className="h-7 w-7" />
              </span>
              <h2 className="mt-4 text-xl font-extrabold text-slate-900">Your workspace is ready!</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
                Add your first enquiry and VyaparFollow's AI will tell you exactly who to call first.
              </p>
            </div>
          )}

          {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{error}</p>}

          <div className="mt-8 flex items-center justify-between">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>
            ) : (
              <span />
            )}
            {step < 3 ? (
              <Button disabled={!canNext} onClick={() => setStep(step + 1)}>
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button loading={busy} onClick={finish}>
                <CheckCircle2 className="h-4 w-4" /> Open Dashboard
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepTitle({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
      <h2 className="mt-3 text-lg font-extrabold tracking-tight text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
    </div>
  );
}
