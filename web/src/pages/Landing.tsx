import { Link } from 'react-router-dom';
import {
  ArrowRight, AlarmClock, BellRing, FileText, IndianRupee, MessageSquareText, Search, Sparkles, Star, Target,
} from 'lucide-react';
import { Logo } from '../components/layout/AppLayout';
import { Button } from '../components/ui';
import { PricingCards } from './Pricing';

export default function Landing() {
  return (
    <div className="min-h-dvh bg-white">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <Logo small />
            <span className="text-base font-extrabold tracking-tight">VyaparFollow</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-semibold text-slate-600 md:flex">
            <a href="#how" className="hover:text-slate-900">How it works</a>
            <a href="#ai" className="hover:text-slate-900">AI Assistant</a>
            <Link to="/pricing" className="hover:text-slate-900">Pricing</Link>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login"><Button variant="ghost" size="sm">Sign in</Button></Link>
            <Link to="/register"><Button size="sm">Start Free</Button></Link>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 10%, rgba(69,83,227,0.07), transparent 40%), radial-gradient(circle at 85% 20%, rgba(16,185,129,0.06), transparent 45%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage: 'linear-gradient(to right, rgb(241 245 249) 1px, transparent 1px), linear-gradient(to bottom, rgb(241 245 249) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse 80% 60% at 50% 0%, black, transparent)',
          }}
        />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:px-6 sm:pb-24 sm:pt-24">
          <p className="mx-auto mb-5 inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-3.5 py-1 text-xs font-bold text-brand-700">
            <Sparkles className="h-3.5 w-3.5" />
            Har enquiry ka follow-up. Koi customer miss nahi.
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Never lose a customer enquiry again.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-slate-500 sm:text-lg">
            VyaparFollow helps Indian businesses track leads, prioritize hot customers, create quotations and follow up at
            the right time.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/register" className="w-full sm:w-auto">
              <Button className="w-full px-7 py-3 text-base sm:w-auto">Start Free <ArrowRight className="h-4 w-4" /></Button>
            </Link>
            <Link to="/login?demo=1" className="w-full sm:w-auto">
              <Button variant="secondary" className="w-full px-7 py-3 text-base sm:w-auto">See Demo</Button>
            </Link>
          </div>
          <p className="mt-3 text-xs text-slate-400">Free to use · No credit card needed · Works on your phone</p>

          {/* Dashboard mockup */}
          <div className="relative mx-auto mt-12 max-w-4xl rounded-2xl border border-slate-200 bg-white p-2 text-left shadow-pop sm:mt-16 sm:p-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-extrabold text-slate-900">Good morning, Sharma Industrial Supplies</p>
                  <p className="text-xs text-slate-400">Here's what needs your attention today.</p>
                </div>
                <span className="hidden rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600 ring-1 ring-inset ring-red-200 sm:block">🔥 2 hot leads today</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: 'Total Leads', value: '128', tone: 'text-slate-900' },
                  { label: 'Hot Leads', value: '17', tone: 'text-red-600' },
                  { label: 'Follow-ups Due', value: '12', tone: 'text-amber-600' },
                  { label: 'Pipeline', value: '₹4,85,000', tone: 'text-emerald-600' },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-slate-100 bg-white p-3">
                    <p className="text-[11px] font-semibold text-slate-400">{k.label}</p>
                    <p className={`mt-0.5 text-lg font-extrabold ${k.tone}`}>{k.value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 hidden rounded-xl border border-slate-100 bg-white p-3 sm:block">
                {[
                  { name: 'Rajesh Furniture', product: 'Sofa Set', value: '₹45,000', tag: 'HOT', due: 'Today' },
                  { name: 'Amit Electricals', product: 'LED Lights ×500', value: '₹1,20,000', tag: 'HOT', due: 'Today' },
                  { name: 'Meena Traders', product: 'Exhaust Fans ×25', value: '₹95,000', tag: 'WARM', due: 'Tomorrow' },
                ].map((r) => (
                  <div key={r.name} className="flex items-center justify-between border-b border-slate-50 py-2 last:border-0">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">{r.name.slice(0, 1)}</span>
                      <div>
                        <p className="text-xs font-bold text-slate-800">{r.name}</p>
                        <p className="text-[11px] text-slate-400">{r.product}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="hidden text-xs font-semibold text-slate-600 sm:block">{r.value}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.tag === 'HOT' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'}`}>{r.tag}</span>
                      <span className="w-14 text-right text-[11px] font-semibold text-slate-400">{r.due}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Problem ── */}
      <section className="border-y border-slate-100 bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-red-500">The problem</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Enquiries are coming from WhatsApp, calls, IndiaMART and Instagram — but follow-ups are getting lost.
            </h2>
            <p className="mt-4 text-base text-slate-500">
              Every missed follow-up is a lost order. Notebooks, phone memory and spreadsheets were never designed to track
              dozens of daily enquiries.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { icon: MessageSquareText, title: 'Enquiries scattered', text: 'WhatsApp chats, missed calls, IndiaMART messages — enquiries live in ten different places.' },
              { icon: AlarmClock, title: 'Follow-ups forgotten', text: 'You meant to call back on Tuesday. It is Friday. The customer already bought from someone else.' },
              { icon: IndianRupee, title: 'No idea what is hot', text: 'Which enquiry is worth ₹2 lakh and needs a call today? Nobody has time to guess.' },
            ].map((c) => (
              <div key={c.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-500">
                  <c.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">{c.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{c.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Solution ── */}
      <section id="how" className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">The solution</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">One simple place for every enquiry</h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { n: '1', icon: Target, title: 'Know which leads matter', text: 'AI reads every enquiry and marks it HOT, WARM or COLD — so you call the ₹2 lakh customer before the ₹5,000 one.' },
              { n: '2', icon: BellRing, title: 'Follow up at the right time', text: 'Every lead gets a follow-up date and a ready-to-send WhatsApp message in Hindi, English or Hinglish.' },
              { n: '3', icon: FileText, title: 'Send professional quotations', text: 'Build a GST-ready quotation in minutes and download a clean PDF with your business name and GSTIN.' },
            ].map((c) => (
              <div key={c.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <c.icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-bold text-slate-300">STEP {c.n}</span>
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{c.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{c.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── AI section ── */}
      <section id="ai" className="border-y border-slate-100 bg-slate-900 py-16 text-white sm:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-300">Your AI sales assistant</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">AI reads lead information and recommends the next action.</h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Add an enquiry the way you noted it on a paper slip — name, phone, product, budget. VyaparFollow classifies
              the lead, tells you what to do next, and drafts the follow-up message for you.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-200">
              {[
                'HOT / WARM / COLD classification with a clear reason',
                'Recommended next action — call today, send quotation, wait a week',
                'Follow-up messages in Hindi, English and Hinglish',
                'Never invents facts — it only uses what you entered',
              ].map((li) => (
                <li key={li} className="flex items-start gap-2.5">
                  <Star className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  {li}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-700 bg-slate-800/80 p-5 shadow-pop sm:p-6">
            <div className="rounded-xl bg-slate-900 p-4 ring-1 ring-slate-700">
              <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">New enquiry</p>
              <div className="mt-2 space-y-1.5 text-sm">
                <p><span className="text-slate-400">Customer:</span> <span className="font-semibold">Amit Sharma</span></p>
                <p><span className="text-slate-400">Product:</span> <span className="font-semibold">Industrial LED lights</span></p>
                <p><span className="text-slate-400">Quantity:</span> <span className="font-semibold">500</span> · <span className="text-slate-400">Budget:</span> <span className="font-semibold">₹1,20,000</span></p>
                <p><span className="text-slate-400">Source:</span> <span className="font-semibold">IndiaMART</span></p>
                <p><span className="text-slate-400">Notes:</span> <span className="italic text-slate-300">Asked for final price and delivery time.</span></p>
              </div>
            </div>
            <div className="mt-3 rounded-xl bg-gradient-to-br from-brand-600/20 to-emerald-500/10 p-4 ring-1 ring-brand-500/30">
              <p className="flex items-center gap-2 text-sm font-bold">
                <Sparkles className="h-4 w-4 text-brand-300" /> AI analysis
                <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-bold text-red-300">🔥 HOT</span>
              </p>
              <p className="mt-2 text-sm text-slate-200">Customer has specified quantity and requested final pricing and delivery details.</p>
              <p className="mt-2 text-sm text-slate-300"><span className="font-semibold text-white">Next action:</span> Call the customer today and send the final quotation.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Quotation section ── */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <div className="mx-auto max-w-sm rotate-[-1deg] rounded-2xl border border-slate-200 bg-white p-6 shadow-pop">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-base font-extrabold text-slate-900">Sharma Industrial Supplies</p>
                  <p className="text-[11px] text-slate-400">Gandhi Nagar, Delhi · GSTIN 07ABC…</p>
                </div>
                <span className="rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-bold text-white">QUOTATION</span>
              </div>
              <div className="mt-4 space-y-2 text-xs">
                {[
                  ['Industrial LED Light 150W × 500', '₹90,000'],
                  ['Bulk discount 5%', '− ₹4,500'],
                  ['GST 18%', '₹15,390'],
                ].map(([l, v]) => (
                  <div key={l} className="flex justify-between text-slate-500">
                    <span>{l}</span><span className="font-semibold text-slate-700">{v}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-dashed border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
                  <span>Grand Total</span><span>₹1,00,890</span>
                </div>
              </div>
              <p className="mt-3 text-[10px] italic text-slate-400">Rupees One Lakh Eight Hundred Ninety Only</p>
            </div>
          </div>
          <div className="order-1 lg:order-2">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">Professional quotations</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">From enquiry to quotation PDF in two minutes</h2>
            <p className="mt-4 text-base leading-relaxed text-slate-500">
              Your business name, GSTIN, payment terms and T&C are saved once. Every quotation is auto-numbered, calculated
              with GST, and downloadable as a clean PDF you can WhatsApp to the customer.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-600">
              {['Line items with discount & GST', 'Automatic totals & amount in words', 'Valid-until reminders built in'].map((li) => (
                <li key={li} className="flex items-center gap-2.5">
                  <Search className="h-4 w-4 text-emerald-500" /> {li}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section id="pricing" className="border-t border-slate-100 bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Priced like a tool, not a treat</h2>
            <p className="mt-3 text-base text-slate-500">Start free. Upgrade when your enquiries outgrow the notebook.</p>
          </div>
          <div className="mt-10">
            <PricingCards />
          </div>
          <p className="mt-6 text-center text-xs text-slate-400">Prices are indicative for this MVP preview. No payment is collected and no results are guaranteed.</p>
        </div>
      </section>

      {/* ── Final CTA ── */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Har enquiry ka follow-up. Koi customer miss nahi.</h2>
          <p className="mt-3 text-base text-slate-500">Set up your workspace in under two minutes.</p>
          <Link to="/register" className="mt-7 inline-block">
            <Button className="px-8 py-3 text-base">Start Free <ArrowRight className="h-4 w-4" /></Button>
          </Link>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-100 bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row">
          <Link to="/" className="flex items-center gap-2">
            <Logo small />
            <span className="text-sm font-extrabold">VyaparFollow</span>
          </Link>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium text-slate-500">
            <Link to="/" className="hover:text-slate-800">Product</Link>
            <Link to="/pricing" className="hover:text-slate-800">Pricing</Link>
            <Link to="/privacy" className="hover:text-slate-800">Privacy</Link>
            <Link to="/terms" className="hover:text-slate-800">Terms</Link>
            <a href="mailto:hello@vyaparfollow.in" className="hover:text-slate-800">Contact</a>
          </nav>
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} VyaparFollow · Made for Indian businesses</p>
        </div>
      </footer>
    </div>
  );
}
