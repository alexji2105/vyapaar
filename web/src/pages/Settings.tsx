import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, FileText, LogOut, Save, Sparkles, Upload, UserCog } from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { Business } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Card, CardHeader, Field, Input, Select, Textarea } from '../components/ui';
import { Tabs } from '../components/ui';
import type { Language } from '../api/types';

type Section = 'business' | 'quotation' | 'ai' | 'account';

export default function Settings() {
  const [section, setSection] = useState<Section>('business');

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">Settings</h1>
        <p className="mt-0.5 text-sm text-slate-500">Business profile, quotation defaults and your account.</p>
      </div>

      <Tabs<Section>
        tabs={[
          { value: 'business', label: 'Business' },
          { value: 'quotation', label: 'Quotations' },
          { value: 'ai', label: 'AI' },
          { value: 'account', label: 'Account' },
        ]}
        value={section}
        onChange={setSection}
      />

      {section === 'business' && <BusinessProfile />}
      {section === 'quotation' && <QuotationDefaults />}
      {section === 'ai' && <AISettings />}
      {section === 'account' && <Account />}
    </div>
  );
}

// ── Business Profile ───────────────────────────────────────────────────────
function BusinessProfile() {
  const { business, setBusiness } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    owner_name: '',
    phone: '',
    email: '',
    address: '',
    gstin: '',
    industry: '',
    logo: '',
  });
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (business) {
      setForm({
        name: business.name,
        owner_name: business.owner_name,
        phone: business.phone,
        email: business.email,
        address: business.address,
        gstin: business.gstin,
        industry: business.industry,
        logo: business.logo,
      });
    }
  }, [business]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  // Shrink the logo client-side so it fits comfortably in the DB row.
  const onLogo = (file: File) => {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      toast.error('Please choose a PNG or JPG image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 240 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setForm((f) => ({ ...f, logo: canvas.toDataURL('image/png') }));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setBusy(true);
    try {
      const res = await api.put<{ business: Business }>('/business', form);
      if (res.business) setBusiness(res.business);
      toast.success('Business profile saved.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="BUSINESS PROFILE" />
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <div className="col-span-full flex items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {form.logo ? (
              <img src={form.logo} alt="Business logo" className="h-full w-full object-contain" />
            ) : (
              <Building2 className="h-6 w-6 text-slate-300" />
            )}
          </span>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && onLogo(e.target.files[0])}
            />
            <Button type="button" size="sm" variant="secondary" onClick={() => fileRef.current?.click()} icon={<Upload className="h-3.5 w-3.5" />}>
              Upload logo
            </Button>
            {form.logo && (
              <button className="ml-2 text-xs font-semibold text-red-500 hover:text-red-600" onClick={() => setForm((f) => ({ ...f, logo: '' }))}>
                Remove
              </button>
            )}
            <p className="mt-1 text-[11px] text-slate-400">Shown on quotations. PNG or JPG, under 200 KB.</p>
          </div>
        </div>
        <Field label="Business Name" required>
          <Input value={form.name} onChange={set('name')} placeholder="e.g. Sharma Industrial Supplies" />
        </Field>
        <Field label="Owner Name">
          <Input value={form.owner_name} onChange={set('owner_name')} placeholder="e.g. Ramesh Sharma" />
        </Field>
        <Field label="Phone">
          <Input value={form.phone} onChange={set('phone')} placeholder="+91 98110 10000" inputMode="tel" />
        </Field>
        <Field label="Email">
          <Input type="email" value={form.email} onChange={set('email')} placeholder="sales@business.in" />
        </Field>
        <Field label="GSTIN" hint="Printed on quotations.">
          <Input value={form.gstin} onChange={set('gstin')} placeholder="07ABCDE1234F1Z5" maxLength={15} className="uppercase" />
        </Field>
        <Field label="Industry">
          <Input value={form.industry} onChange={set('industry')} placeholder="e.g. Industrial Supplies" />
        </Field>
        <Field label="Address" className="col-span-full">
          <Textarea value={form.address} onChange={set('address')} rows={2} placeholder="Shop / office address printed on quotations" />
        </Field>
      </div>
      <div className="flex justify-end border-t border-slate-100 px-4 py-3 sm:px-5">
        <Button loading={busy} onClick={save} icon={<Save className="h-4 w-4" />}>Save Profile</Button>
      </div>
    </Card>
  );
}

// ── Quotation Defaults ─────────────────────────────────────────────────────
function QuotationDefaults() {
  const { business, setBusiness } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ default_tax_rate: '18', quotation_validity_days: '15', payment_terms: '', terms_text: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (business) {
      setForm({
        default_tax_rate: String(business.default_tax_rate),
        quotation_validity_days: String(business.quotation_validity_days),
        payment_terms: business.payment_terms,
        terms_text: business.terms_text,
      });
    }
  }, [business]);

  const save = async () => {
    setBusy(true);
    try {
      const res = await api.put<{ business: Business }>('/business', {
        default_tax_rate: Number(form.default_tax_rate) || 0,
        quotation_validity_days: Number(form.quotation_validity_days) || 15,
        payment_terms: form.payment_terms,
        terms_text: form.terms_text,
      });
      if (res.business) setBusiness(res.business);
      toast.success('Quotation defaults saved.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="QUOTATION DEFAULTS" />
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <Field label="Default Tax / GST %">
          <Input type="number" min="0" max="50" step="any" value={form.default_tax_rate} onChange={(e) => setForm((f) => ({ ...f, default_tax_rate: e.target.value }))} />
        </Field>
        <Field label="Quotation Validity (days)">
          <Input type="number" min="1" max="365" value={form.quotation_validity_days} onChange={(e) => setForm((f) => ({ ...f, quotation_validity_days: e.target.value }))} />
        </Field>
        <Field label="Payment Details" className="col-span-full" hint="Bank / UPI details printed on every quotation.">
          <Textarea rows={3} value={form.payment_terms} onChange={(e) => setForm((f) => ({ ...f, payment_terms: e.target.value }))} />
        </Field>
        <Field label="Terms & Conditions" className="col-span-full" hint="Applied to new quotations — you can still edit per quotation.">
          <Textarea rows={5} value={form.terms_text} onChange={(e) => setForm((f) => ({ ...f, terms_text: e.target.value }))} />
        </Field>
      </div>
      <div className="flex justify-end border-t border-slate-100 px-4 py-3 sm:px-5">
        <Button loading={busy} onClick={save} icon={<Save className="h-4 w-4" />}>Save Defaults</Button>
      </div>
    </Card>
  );
}

// ── AI Settings ────────────────────────────────────────────────────────────
function AISettings() {
  const { business, setBusiness } = useAuth();
  const toast = useToast();
  const [language, setLanguage] = useState<Language>('hinglish');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (business) setLanguage(business.ai_language);
  }, [business]);

  const save = async () => {
    setBusy(true);
    try {
      const res = await api.put<{ business: Business }>('/business', { ai_language: language });
      if (res.business) setBusiness(res.business);
      toast.success('AI preference saved.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="AI PREFERENCES" />
        <div className="p-4 sm:p-5">
          <Field label="Default message language" hint="Used first when AI drafts follow-up messages. Customers can always switch tabs.">
            <Select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
              <option value="hinglish">Hinglish (recommended)</option>
              <option value="hindi">हिंदी (Hindi)</option>
              <option value="english">English</option>
            </Select>
          </Field>
          <div className="mt-4 flex justify-end">
            <Button loading={busy} onClick={save} icon={<Save className="h-4 w-4" />}>Save Preference</Button>
          </div>
        </div>
      </Card>
      <Card className="p-4 sm:p-5">
        <p className="flex items-center gap-2 text-sm font-bold text-slate-700">
          <Sparkles className="h-4 w-4 text-violet-500" /> AI provider configuration
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          The AI model is configured securely on the server through environment variables (<code className="rounded bg-slate-100 px-1 py-0.5 text-xs">AI_API_KEY</code>,{' '}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">AI_MODEL</code>, <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">AI_BASE_URL</code>).
          Keys are never exposed to this browser. When no key is configured, VyaparFollow uses its built-in deterministic
          demo AI so every feature keeps working — lead analyses are then labelled <strong>demo AI</strong>.
        </p>
      </Card>
    </div>
  );
}

// ── Account ────────────────────────────────────────────────────────────────
function Account() {
  const { user, business, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await api.put('/auth/password', { current_password: current, new_password: next });
      toast.success('Password updated.');
      setCurrent('');
      setNext('');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not update the password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="ACCOUNT" />
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <UserCog className="h-5 w-5 text-slate-400" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-800">{user?.email}</p>
              <p className="text-xs text-slate-400">{business?.name || 'Business'}</p>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="CHANGE PASSWORD" />
        <form onSubmit={changePassword} className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Field label="Current password">
            <Input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="New password" hint="At least 8 characters.">
            <Input type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" loading={busy} icon={<FileText className="h-4 w-4" />}>Update Password</Button>
          </div>
        </form>
      </Card>

      <Card className="p-4 sm:p-5">
        <Button
          variant="danger"
          className="w-full sm:w-auto"
          icon={<LogOut className="h-4 w-4" />}
          onClick={() => {
            logout();
            navigate('/login');
          }}
        >
          Logout
        </Button>
      </Card>
    </div>
  );
}
