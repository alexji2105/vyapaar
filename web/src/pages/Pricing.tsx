import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import clsx from 'clsx';
import { Logo } from '../components/layout/AppLayout';
import { Button } from '../components/ui';

export interface Plan {
  id: string;
  name: string;
  price: string;
  tagline: string;
  features: string[];
  highlight?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: '₹499',
    tagline: 'For shops getting organised',
    features: ['100 leads', 'AI lead analysis', 'Follow-up reminders', 'Quotation generator'],
  },
  {
    id: 'growth',
    name: 'Growth',
    price: '₹999',
    tagline: 'For growing sales teams',
    highlight: true,
    features: ['Unlimited leads', 'AI lead analysis', 'AI follow-up messages', 'Quotations', 'Analytics', 'Customer database'],
  },
  {
    id: 'business',
    name: 'Business',
    price: '₹1,999',
    tagline: 'For larger businesses',
    features: ['Everything in Growth', 'Multiple users', 'Advanced analytics', 'Priority support'],
  },
];

export function PricingCards({ cta }: { cta?: (plan: Plan) => string }) {
  return (
    <div className="grid gap-4 md:grid-cols-3 md:gap-5">
      {PLANS.map((plan) => (
        <div
          key={plan.id}
          className={clsx(
            'relative flex flex-col rounded-2xl border bg-white p-6 shadow-card',
            plan.highlight ? 'border-brand-600 ring-2 ring-brand-600/20' : 'border-slate-200'
          )}
        >
          {plan.highlight && (
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-600 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
              Most popular
            </span>
          )}
          <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
          <p className="mt-0.5 text-sm text-slate-500">{plan.tagline}</p>
          <p className="mt-4 flex items-baseline gap-1">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900">{plan.price}</span>
            <span className="text-sm font-medium text-slate-400">/month</span>
          </p>
          <ul className="mt-5 flex-1 space-y-2.5">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm text-slate-600">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                {f}
              </li>
            ))}
          </ul>
          <Link to={cta ? cta(plan) : `/checkout?plan=${plan.id}`} className="mt-6">
            <Button variant={plan.highlight ? 'primary' : 'secondary'} className="w-full">
              Choose {plan.name}
            </Button>
          </Link>
        </div>
      ))}
    </div>
  );
}

export default function PricingPage() {
  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <Logo small />
            <span className="text-base font-extrabold tracking-tight">VyaparFollow</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/login"><Button variant="ghost" size="sm">Sign in</Button></Link>
            <Link to="/register"><Button size="sm">Start Free</Button></Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
        <h1 className="text-center text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Simple pricing, built for Indian businesses</h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-base text-slate-500">
          Start free while we set up your workspace. Choose a plan whenever you are ready — no payment is collected in this MVP.
        </p>
        <div className="mt-10">
          <PricingCards />
        </div>
        <p className="mx-auto mt-8 max-w-xl text-center text-xs text-slate-400">
          Plans and prices are indicative for this MVP preview and do not guarantee any business results. Payment integration is a planned extension.
        </p>
      </main>
    </div>
  );
}
