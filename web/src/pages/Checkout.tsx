import { Link, useSearchParams } from 'react-router-dom';
import { CreditCard, Info } from 'lucide-react';
import { Logo } from '../components/layout/AppLayout';
import { Button } from '../components/ui';
import { PLANS } from './Pricing';

/**
 * Placeholder checkout — clearly separated extension point.
 * No fake payments: this page never pretends money changed hands.
 * A real integration (Razorpay etc.) plugs in here later.
 */
export default function Checkout() {
  const [params] = useSearchParams();
  const plan = PLANS.find((p) => p.id === params.get('plan')) ?? PLANS[1];

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <Logo small />
            <span className="text-base font-extrabold tracking-tight">VyaparFollow</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <CreditCard className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">Checkout — {plan.name} plan</h1>
              <p className="text-sm text-slate-500">{plan.price}/month · cancel anytime</p>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-sm text-amber-800">
              Online payments are not active in this MVP. Nothing will be charged — the full product is free to use while
              payment integration (Razorpay/UPI) is being added.
            </p>
          </div>

          <div className="mt-6 space-y-3">
            <Link to="/register" className="block">
              <Button className="w-full">Create free account & continue</Button>
            </Link>
            <Link to="/login" className="block">
              <Button variant="secondary" className="w-full">I already have an account</Button>
            </Link>
            <Link to="/pricing" className="block">
              <Button variant="ghost" className="w-full">Back to pricing</Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
