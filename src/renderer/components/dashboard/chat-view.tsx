import { Card } from "../ui/card";
import { SectionHeading } from "../ui/section-heading";

const starterPrompts = [
  "Audit my pipeline and tell me the fastest path to Rs 10L in monthly revenue.",
  "Create a sharper offer for healthcare clinics using automation + CRM.",
  "Write a recovery strategy for proposals that have gone quiet for 10 days.",
  "Help me choose between productizing services and closing retainers first.",
];

export function ChatView() {
  return (
    <div className="grid gap-6 xl:grid-cols-[1.4fr_0.85fr]">
      <Card className="flex min-h-[720px] flex-col p-6">
        <SectionHeading
          eyebrow="Founder Chat"
          title="Think with an operator, not a chatbot"
          description="Vanta should pressure-test assumptions, reason from context, and push the founder toward leverage."
        />

        <div className="mt-6 flex-1 space-y-4">
          <div className="ml-auto max-w-2xl rounded-3xl border border-primary/15 bg-primary/10 px-5 py-4 text-sm leading-7 text-slate-100">
            I need a growth plan that gets Revanta AI Services from scattered services into a tighter, higher-value sales motion.
          </div>

          <div className="max-w-3xl rounded-3xl border border-white/8 bg-white/[0.03] px-5 py-4 text-sm leading-7 text-slate-300">
            You do not have a lead problem first. You have an offer clarity problem and a follow-up discipline problem.
            Narrow to 2 outbound wedges where automation pain is visible and money is already changing hands:
            healthcare clinics and service businesses with manual intake. Then run outbound around one sentence:
            "We fix lead leakage, follow-up delay, and admin drag with websites, CRM, and AI automation."
            Once that message is sharp, pipeline velocity improves.
          </div>
        </div>

        <div className="mt-6 rounded-3xl border border-white/8 bg-black/10 p-4">
          <div className="mb-3 text-xs uppercase tracking-[0.25em] text-slate-500">Prompt Vanta</div>
          <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-4 text-sm text-slate-500">
            Ask for strategy, pricing, objection handling, lead scoring, product direction, or a brutally honest weekly review.
          </div>
        </div>
      </Card>

      <div className="space-y-6">
        <Card className="p-6">
          <SectionHeading
            eyebrow="Build Focus"
            title="Revenue systems are the active priority"
            description="Founder chat is temporarily deprioritized while Vanta's CRM, outreach, and follow-up engine are being hardened."
          />
          <div className="mt-5 space-y-3">
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4 text-sm leading-6 text-slate-300">
              The current build is optimizing for cash-generating operations first: live CRM persistence, lead intake, follow-up control, and Ollama-based personalized outreach.
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4 text-sm leading-6 text-slate-300">
              Once the revenue engine is stable, founder chat will plug back into the same lead memory and pipeline context rather than staying a detached assistant.
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <SectionHeading
            eyebrow="Quick Starts"
            title="High-value prompts"
            description="These should bias Vanta toward growth, revenue, and execution."
          />
          <div className="mt-5 space-y-3">
            {starterPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="w-full rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-4 text-left text-sm leading-6 text-slate-300 transition hover:border-primary/30 hover:bg-primary/8"
              >
                {prompt}
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
