import { Link } from 'react-router-dom';
import { Logo } from '../components/layout/AppLayout';

function StaticShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-white">
      <header className="border-b border-slate-100">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <Logo small />
            <span className="text-base font-extrabold tracking-tight">VyaparFollow</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-600">{children}</div>
        <Link to="/" className="mt-10 inline-block text-sm font-semibold text-brand-600 hover:text-brand-700">← Back to home</Link>
      </main>
    </div>
  );
}

export function Privacy() {
  return (
    <StaticShell title="Privacy Policy">
      <p>
        VyaparFollow stores only the business information you enter — your profile, customer details, leads, follow-ups
        and quotations. Your data is scoped to your account and is never shared with other users.
      </p>
      <p>
        Passwords are stored as secure hashes. If you connect an external AI provider, only the enquiry details you enter
        are sent to that provider for analysis; no passwords or payment information are ever shared.
      </p>
      <p>
        This is an MVP preview page — a complete, lawyer-reviewed policy will replace it before any paid launch. Questions?
        Write to <span className="font-semibold">privacy@vyaparfollow.in</span>.
      </p>
    </StaticShell>
  );
}

export function Terms() {
  return (
    <StaticShell title="Terms of Service">
      <p>
        VyaparFollow is provided as a software tool to help you organise your own sales follow-ups. You are responsible
        for the accuracy of the data you enter and for the messages you choose to send to your customers.
      </p>
      <p>
        AI-generated suggestions (lead classification, recommended actions and draft messages) are assistive only — please
        review them before sending anything to a customer. VyaparFollow does not send messages on your behalf.
      </p>
      <p>
        Pricing shown on the site is indicative for this MVP preview; no payment is collected at this stage and no
        business results are guaranteed. This is an MVP preview page — full terms will replace it before any paid launch.
      </p>
    </StaticShell>
  );
}
