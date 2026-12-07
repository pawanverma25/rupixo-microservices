import Link from "next/link";
import { ArrowRight, Lock, ShieldCheck, Terminal, Webhook, Zap } from "lucide-react";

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
              GATEWAY
            </span>
          </div>

          <div className="flex items-center gap-3">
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

      <main className="flex-1 max-w-6xl mx-auto px-6 py-20 w-full space-y-20">
        <section className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-xs font-mono text-indigo-300">
            <Zap className="w-3.5 h-3.5" />
            <span>Spring Boot 4 · Kafka Outbox · PCI AES-GCM Vault</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-zinc-50 leading-[1.1]">
            Developer-first payment infrastructure & command center.
          </h1>
          <p className="text-base sm:text-lg text-zinc-400 leading-relaxed">
            Orchestrate orders, hosted checkout links, tokenized cards, UPI/NetBanking
            rails, state-machine payment transitions, T+1 settlements, and HMAC-signed
            webhooks from a single dark-first console.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/signup"
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center gap-2 transition"
            >
              Create Sandbox Merchant
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-sm font-medium transition"
            >
              Sign in to Console
            </Link>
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
    </div>
  );
}
