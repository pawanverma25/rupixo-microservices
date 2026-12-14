import Link from "next/link";
import { ArrowRight, Building2, CreditCard, Lock, ShieldCheck, Terminal, Webhook, Zap } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center font-mono font-bold text-white">
              R
            </div>
            <span className="font-semibold tracking-tight text-zinc-100">Rupixo</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
              PAYMENTS
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/pay"
              className="text-sm text-zinc-400 hover:text-zinc-100 px-3 py-1.5 transition"
            >
              Customer Pay
            </Link>
            <Link
              href="/login"
              className="text-sm text-zinc-400 hover:text-zinc-100 px-3 py-1.5 transition"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg transition inline-flex items-center gap-1.5"
            >
              Merchant Console
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-16 sm:py-20 w-full space-y-16">
        <section className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-xs font-mono text-indigo-300">
            <Zap className="w-3.5 h-3.5" />
            <span>Hosted Checkout · Card Vault · Automated Settlements</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-zinc-50 leading-[1.1]">
            Payment infrastructure built for merchants and seamless customer checkouts.
          </h1>
          <p className="text-base sm:text-lg text-zinc-400 leading-relaxed">
            Accept Card, UPI, and NetBanking payments with signed checkout links, tokenized card
            storage, real-time state telemetry, T+1 payouts, and HMAC-verified webhooks.
          </p>
        </section>

        {/* 2 Public Entry Portals */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-indigo-500/30 bg-[#111115] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <Building2 className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/25 text-indigo-300">
                  BUSINESS &amp; DEVELOPERS
                </span>
              </div>
              <h2 className="text-xl font-semibold text-zinc-50">Merchant Console</h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Create orders, issue hosted payment links, manage API keys, review settlements, and
                inspect webhooks &amp; dead-letter replays.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/signup"
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center gap-2 transition"
              >
                Create Sandbox Merchant
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-sm font-medium transition"
              >
                Sign in
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/25 bg-[#111115] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <CreditCard className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
                  PUBLIC PAYER PORTAL
                </span>
              </div>
              <h2 className="text-xl font-semibold text-zinc-50">Customer Checkout</h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Paying an invoice or testing a hosted link? Open any signed payment link directly
                with Card, UPI, or NetBanking—no account required.
              </p>
            </div>
            <div>
              <Link
                href="/pay"
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium inline-flex items-center gap-2 transition"
              >
                Open Customer Checkout
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Lock,
              title: "Envelope Card Vault",
              desc: "AES-256-GCM DEK/KEK tokenization with non-sensitive token listing and zero PAN exposure.",
            },
            {
              icon: Terminal,
              title: "State Machine Telemetry",
              desc: "Inspect every PaymentTransitionLog step, idempotency key, and gateway latency in real time.",
            },
            {
              icon: Webhook,
              title: "Webhooks & DLQ Replay",
              desc: "Track delivery attempts, verify HMAC-SHA256 signatures, and replay dead-lettered events.",
            },
            {
              icon: ShieldCheck,
              title: "Hosted Checkout Links",
              desc: "Generate HMAC-signed customer checkout URLs for Card, UPI, and NetBanking payments.",
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-xl border border-zinc-800/90 bg-[#111115] p-5 space-y-2.5"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-400">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-semibold text-zinc-100">{feat.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-zinc-800/80 py-6 text-center text-xs font-mono text-zinc-500">
        Rupixo Payment Gateway · Merchant Console &amp; Hosted Customer Checkout
      </footer>
    </div>
  );
}
