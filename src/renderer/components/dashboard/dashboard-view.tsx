import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Bot, Building2, CalendarCheck2, Cpu, MessageSquareText, Send } from "lucide-react";
import type { FounderAiConfig, FounderChatMessage, FounderChatResponse, RealtimeMetrics, WorkspaceSnapshot } from "../../../shared/models";
import { answerFounderQuery, getServicePerformance, getSourcePerformance } from "../../app/analytics";
import { LeadCommunicationActions } from "../communication/lead-communication-actions";
import { Card } from "../ui/card";
import { SectionHeading } from "../ui/section-heading";

interface DashboardViewProps {
  snapshot: WorkspaceSnapshot;
  realtimeMetrics: RealtimeMetrics | null;
  onToast?: (message: string) => void;
}

const starterPrompts = [
  "Which source is bringing the best leads right now?",
  "Which service is closest to closing 5 deals this month?",
  "What requirements are showing up most often in replies?",
  "Where is my biggest revenue leak today?",
];

export function DashboardView({ snapshot, realtimeMetrics, onToast }: DashboardViewProps) {
  const [question, setQuestion] = useState("");
  const [chatMessages, setChatMessages] = useState<FounderChatMessage[]>([]);
  const [chatMeta, setChatMeta] = useState<FounderChatResponse | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [aiConfig, setAiConfig] = useState<FounderAiConfig | null>(null);
  const [modelInput, setModelInput] = useState("");
  const [savingModel, setSavingModel] = useState(false);
  const serviceRows = useMemo(() => getServicePerformance(snapshot), [snapshot]);
  const sourceRows = useMemo(() => getSourcePerformance(snapshot), [snapshot]);
  const founderAnswer = useMemo(
    () => answerFounderQuery(question, snapshot, serviceRows, sourceRows),
    [question, serviceRows, snapshot, sourceRows]
  );

  useEffect(() => {
    let cancelled = false;
    void window.vanta.getFounderChatHistory().then((history) => {
      if (!cancelled) {
        setChatMessages(history);
      }
    }).catch(() => {
      // Keep the dashboard usable even if the first history load fails.
    });
    void window.vanta.getFounderAiConfig().then((config) => {
      if (!cancelled) {
        setAiConfig(config);
        setModelInput(config.founderModel);
      }
    }).catch(() => {
      // Non-blocking for the dashboard.
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const headlineKpis = [
    {
      label: "High Value Leads",
      value: String(snapshot.summary.highValueLeadCount),
      hint: "Best-fit accounts likely to buy now",
      icon: Building2,
    },
    {
      label: "Website Opps",
      value: String(snapshot.summary.websiteOpportunityCount),
      hint: "Visible site gaps worth pitching",
      icon: Send,
    },
    {
      label: "CRM Opps",
      value: String(snapshot.summary.crmOpportunityCount),
      hint: "Demand with follow-up leakage",
      icon: MessageSquareText,
    },
    {
      label: "Follow-Ups Due",
      value: String(snapshot.summary.followUpsDue),
      hint: `${snapshot.summary.outreachConversionRate}% outreach-to-meeting conversion`,
      icon: CalendarCheck2,
    },
  ];

  const topService = serviceRows.find((row) => row.generated > 0) ?? serviceRows[0];
  const topSource = sourceRows[0];

  async function submitFounderQuestion(nextQuestion?: string) {
    const prompt = (nextQuestion ?? question).trim();
    if (!prompt || chatLoading) {
      return;
    }

    const optimisticUserMessage: FounderChatMessage = {
      id: `local-user-${Date.now()}`,
      role: "user",
      content: prompt,
      createdAt: new Date().toISOString(),
    };

    setChatLoading(true);
    setQuestion("");
    setChatMessages((current) => [...current, optimisticUserMessage]);

    try {
      const response = await window.vanta.askFounderChat({ question: prompt });
      setChatMeta(response);
      const refreshedHistory = await window.vanta.getFounderChatHistory();
      setChatMessages(refreshedHistory);
      onToast?.(
        response.usedFallback
          ? "Founder chat answered from grounded local fallback because Ollama is unavailable."
          : `Founder chat answered with ${response.usedModel}.`
      );
    } catch (error) {
      setChatMessages((current) => current.filter((item) => item.id !== optimisticUserMessage.id));
      onToast?.(error instanceof Error ? error.message : "Founder chat failed.");
    } finally {
      setChatLoading(false);
    }
  }

  async function saveFounderModel() {
    const nextModel = modelInput.trim();
    if (!nextModel || savingModel) {
      return;
    }

    setSavingModel(true);
    try {
      const nextConfig = await window.vanta.updateFounderAiModel(nextModel);
      setAiConfig(nextConfig);
      setModelInput(nextConfig.founderModel);
      onToast?.(`Founder chat model updated to ${nextConfig.founderModel}.`);
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : "Failed to update founder model.");
    } finally {
      setSavingModel(false);
    }
  }

  return (
    <div className="space-y-8">
      <Card className="overflow-hidden">
        <div className="relative p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(34,197,94,0.18),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(56,189,248,0.18),transparent_28%)]" />
          <div className="relative grid gap-6 xl:grid-cols-[1.35fr_0.9fr]">
            <div className="space-y-4">
              <div className="text-xs uppercase tracking-[0.3em] text-emerald-300">Founder Command Center</div>
              <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-white">
                Run Revanta like a local B2B deal machine, not a demo.
              </h1>
              <p className="max-w-3xl text-sm leading-7 text-slate-300">
                This workspace is reading from your local SQLite pipeline and outreach history so you can see
                exactly how many leads were generated, which source they came from, how many were sent,
                replied, followed up, and pushed into meetings.
              </p>
            </div>

            <div className="grid gap-4 rounded-[28px] border border-white/10 bg-[#08111d]/80 p-5">
              <div>
                <div className="text-xs uppercase tracking-[0.25em] text-slate-500">Monthly closing target</div>
                <div className="mt-3 text-4xl font-semibold text-white">5 deals</div>
                <div className="mt-2 text-sm text-slate-400">
                  Current closed-won count: {snapshot.salesPerformance.dealsWon}. The system should bias toward
                  reply speed, follow-up discipline, and offer focus until that goal is reliable.
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <SignalTile
                  label="Best Service Wedge"
                  value={topService?.service ?? "No service fit yet"}
                  hint={`${topService?.generated ?? 0} aligned leads`}
                />
                <SignalTile
                  label="Best Lead Source"
                  value={topSource?.source ?? "No source yet"}
                  hint={`${topSource?.generated ?? 0} generated leads`}
                />
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {headlineKpis.map((kpi) => (
          <Card key={kpi.label} className="p-5">
            <div className="flex items-center justify-between">
              <div className="text-sm text-slate-400">{kpi.label}</div>
              <kpi.icon className="h-4 w-4 text-primary" />
            </div>
            <div className="mt-4 text-3xl font-semibold text-white">{kpi.value}</div>
            <div className="mt-2 text-sm text-primary">{kpi.hint}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Card className="p-6">
          <SectionHeading
            eyebrow="CEO Chat"
            title="Ask like a founder, answer with Ollama plus live pipeline grounding"
            description="Questions go to your local backend, pull current workspace facts, and use Ollama when available."
          />

          <div className="mt-6 max-h-[360px] space-y-4 overflow-y-auto rounded-[28px] border border-white/8 bg-[#07101a] p-5">
            {chatMessages.length > 0 ? (
              chatMessages.map((message) => (
                <div
                  key={message.id}
                  className={
                    message.role === "user"
                      ? "ml-auto max-w-[85%] rounded-[24px] border border-primary/20 bg-primary/12 px-4 py-3 text-sm leading-7 text-slate-100"
                      : "max-w-[88%] rounded-[24px] border border-white/8 bg-white/[0.03] px-4 py-3 text-sm leading-7 text-slate-200"
                  }
                >
                  <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-500">
                    {message.role === "assistant" ? <Bot className="h-3.5 w-3.5" /> : null}
                    {message.role === "user" ? "Founder" : "Vanta"}
                  </div>
                  <div className="whitespace-pre-wrap">{message.content}</div>
                </div>
              ))
            ) : (
              <div className="rounded-3xl border border-white/8 bg-white/[0.02] p-4 text-sm text-slate-400">
                No founder chat history yet. Ask a revenue, services, source-quality, or pipeline question to start.
              </div>
            )}
          </div>

          <div className="mt-6 rounded-[28px] border border-white/8 bg-black/10 p-5">
            <label className="text-xs uppercase tracking-[0.25em] text-slate-500">Your question</label>
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask which service is converting, which source is strongest, what requirements clients keep showing, or where revenue is leaking."
              className="mt-3 min-h-[120px] w-full resize-none rounded-3xl border border-white/10 bg-white/[0.03] px-5 py-4 text-sm leading-7 text-slate-100 outline-none placeholder:text-slate-500"
            />
            <div className="mt-4 flex flex-wrap gap-3">
              {starterPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    setQuestion(prompt);
                    void submitFounderQuestion(prompt);
                  }}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-slate-300 transition hover:border-primary/30 hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={chatLoading || !question.trim()}
                onClick={() => void submitFounderQuestion()}
                className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-medium text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {chatLoading ? "Thinking..." : "Ask Founder Chat"}
              </button>
            </div>
          </div>

          <div className="mt-6 rounded-[28px] border border-emerald-400/15 bg-emerald-400/8 p-5">
            <div className="text-xs uppercase tracking-[0.25em] text-emerald-300">
              {chatMeta ? "Grounded Facts Used" : founderAnswer.title}
            </div>
            <div className="mt-3 text-lg font-medium leading-8 text-white">
              {chatMeta
                ? `${chatMeta.usedFallback ? "Ollama fallback used." : `Answered with ${chatMeta.usedModel}.`} Every reply is grounded in the current local workspace snapshot.`
                : founderAnswer.answer}
            </div>
            <div className="mt-5 grid gap-3">
              {(chatMeta?.groundedFacts ?? founderAnswer.bullets).map((bullet) => (
                <div key={bullet} className="rounded-2xl border border-white/8 bg-[#08111d]/60 px-4 py-3 text-sm leading-6 text-slate-300">
                  {bullet}
                </div>
              ))}
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-6">
            <SectionHeading
              eyebrow="Founder Model"
              title="Choose the Ollama model from the UI"
              description="This controls which local model answers founder chat prompts."
            />
            <div className="mt-6 rounded-3xl border border-white/8 bg-white/[0.02] p-4">
              <div className="flex items-center gap-3 text-sm text-slate-300">
                <Cpu className="h-4 w-4 text-primary" />
                <span>
                  Ollama status:{" "}
                  <span className={aiConfig?.ollamaRunning ? "text-emerald-300" : "text-amber-300"}>
                    {aiConfig?.ollamaRunning ? "running" : "not detected"}
                  </span>
                </span>
              </div>
              <div className="mt-4 grid gap-3">
                {aiConfig?.availableModels?.length ? (
                  <select
                    value={modelInput}
                    onChange={(event) => setModelInput(event.target.value)}
                    className="rounded-2xl border border-white/10 bg-[#08111d] px-4 py-3 text-sm text-white outline-none"
                  >
                    {aiConfig.availableModels.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                ) : null}
                <input
                  value={modelInput}
                  onChange={(event) => setModelInput(event.target.value)}
                  placeholder="mistral:7b"
                  className="rounded-2xl border border-white/10 bg-[#08111d] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingModel || !modelInput.trim()}
                    onClick={() => void saveFounderModel()}
                    className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-medium text-slate-950 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {savingModel ? "Saving..." : "Save Founder Model"}
                  </button>
                </div>
              </div>
              <div className="mt-4 text-sm text-slate-400">
                Current founder model: <span className="text-white">{aiConfig?.founderModel ?? "mistral:7b"}</span>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <SectionHeading
              eyebrow="Source Scoreboard"
              title="How many were generated from which source"
              description="This is the straight answer table for source volume, sent activity, replies, follow-ups, and meetings."
            />
            <div className="mt-6 space-y-3">
              {sourceRows.length > 0 ? (
                sourceRows.map((row) => (
                  <div key={row.source} className="rounded-3xl border border-white/8 bg-white/[0.02] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-base font-medium text-white">{row.source}</div>
                      <div className="text-sm text-primary">Rs {row.pipelineValue.toLocaleString("en-IN")}</div>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-3">
                      <CompactMetric label="Generated" value={row.generated} />
                      <CompactMetric label="Sent" value={row.contacted} />
                      <CompactMetric label="Replies" value={row.replies} />
                      <CompactMetric label="Follow-Ups" value={row.followUps} />
                      <CompactMetric label="Meetings" value={row.meetings} />
                      <CompactMetric label="Won" value={row.won} />
                    </div>
                  </div>
                ))
              ) : (
                <EmptyState text="No source data exists yet. Start generating or importing leads and the scoreboard will fill itself." />
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <Card className="p-6">
          <SectionHeading
            eyebrow="Service Fit"
            title="Which services are pulling the strongest pipeline"
            description="Each service bucket maps current leads to your actual offer list from the business profile."
          />
          <div className="mt-6 space-y-3">
            {serviceRows.map((row) => (
              <div key={row.service} className="rounded-3xl border border-white/8 bg-white/[0.02] p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-base font-medium text-white">{row.service}</div>
                    <div className="mt-2 text-sm text-slate-400">
                      Top sources: {row.topSources.join(", ") || "No source pattern yet"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-primary">Rs {row.pipelineValue.toLocaleString("en-IN")}</div>
                    <div className="mt-1 text-xs text-slate-400">{row.generated} generated leads</div>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-5">
                  <CompactMetric label="Sent" value={row.contacted} />
                  <CompactMetric label="Replies" value={row.replies} />
                  <CompactMetric label="Follow-Ups" value={row.followUps} />
                  <CompactMetric label="Meetings" value={row.meetings} />
                  <CompactMetric label="Won" value={row.won} />
                </div>
                <div className="mt-4 text-sm leading-6 text-slate-300">
                  Requirements: {row.requirements.join(", ") || "No requirements extracted yet for this service."}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <SectionHeading
            eyebrow="Close Next"
            title="Leads nearest to meetings and money"
            description="Use this shortlist before chasing new cold prospects."
          />
          <div className="mt-6 space-y-4">
            {snapshot.topPriorityLeads.length > 0 ? (
              snapshot.topPriorityLeads.slice(0, 5).map((lead) => {
                const fullLead = snapshot.leads.find((item) => item.id === lead.leadId);
                return (
                  <div key={lead.leadId} className="rounded-3xl border border-white/8 bg-white/[0.02] p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-base font-medium text-white">{lead.name}</div>
                        <div className="mt-2 text-sm text-slate-400">{lead.dealNarrative}</div>
                      </div>
                      <div className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-sm text-primary">
                        {lead.priorityScore}
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-sm text-emerald-300">
                      <ArrowRight className="h-4 w-4" />
                      {lead.recommendedNextStep}
                    </div>
                    {fullLead ? <LeadCommunicationActions lead={fullLead} compact onToast={onToast} /> : null}
                  </div>
                );
              })
            ) : (
              <EmptyState text="No priority leads are ranked yet. Add or enrich leads to activate the queue." />
            )}
          </div>
        </Card>
      </div>

      <Card className="p-6">
        <SectionHeading
          eyebrow="Opportunity Pipeline"
          title="Which businesses are most likely to buy right now"
          description="Google Maps results are ranked by qualification, opportunity type, and next best action."
        />
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {snapshot.opportunityPipeline.slice(0, 6).map((item) => (
            <div key={item.leadId} className="rounded-3xl border border-white/8 bg-white/[0.02] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-base font-medium text-white">{item.companyName}</div>
                  <div className="mt-2 text-xs uppercase tracking-[0.18em] text-primary">
                    {item.opportunityType.replaceAll("_", " ")}
                  </div>
                </div>
                <div className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-sm text-white">
                  {item.qualificationScore}
                </div>
              </div>
              <div className="mt-3 text-sm leading-6 text-slate-300">{item.recommendedPitch}</div>
              <div className="mt-3 text-sm text-emerald-300">{item.nextBestAction}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="p-6">
          <SectionHeading
            eyebrow="Today"
            title="Daily activity"
            description="The live counts that tell you whether the team is moving."
          />
          <div className="mt-6 grid gap-3">
            <CompactMetric label="Added Today" value={snapshot.todaySummary.newLeadsAdded} />
            <CompactMetric label="Outbound Today" value={snapshot.todaySummary.outboundSentToday} />
            <CompactMetric label="Follow-Ups Today" value={snapshot.todaySummary.followUpsToday} />
            <CompactMetric label="Meetings Today" value={snapshot.todaySummary.meetingsBookedToday} />
          </div>
        </Card>

        <Card className="p-6">
          <SectionHeading
            eyebrow="Bottleneck"
            title="Biggest leak"
            description="The one pipeline point most likely to slow your 5-deal goal."
          />
          <div className="mt-6 rounded-3xl border border-amber-400/15 bg-amber-400/8 p-5">
            <div className="text-lg font-medium text-white">{snapshot.pipelineBottleneck.stage}</div>
            <div className="mt-2 text-sm leading-6 text-slate-300">{snapshot.pipelineBottleneck.summary}</div>
            <div className="mt-4 flex items-center justify-between text-sm">
              <span className="text-amber-300">Drop-off {snapshot.pipelineBottleneck.dropOffPercent}%</span>
              <span className="text-slate-400">{snapshot.pipelineBottleneck.averageHours}h avg</span>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <SectionHeading
            eyebrow="Action Bias"
            title="What to do next"
            description="A short operator checklist for this session."
          />
          <div className="mt-6 space-y-3">
            {[
              `${snapshot.summary.overdueFollowUps} overdue follow-ups should be cleared first.`,
              `${snapshot.today.hotLeads.length} hot leads are already warm enough to push toward meetings.`,
              `${snapshot.salesPerformance.proposalsSent} proposals are in motion and need active follow-up, not passive waiting.`,
            ].map((item) => (
              <div key={item} className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3 text-sm leading-6 text-slate-300">
                {item}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function CompactMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-black/10 p-3">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</div>
      <div className="mt-2 text-xl font-semibold text-white">{value}</div>
    </div>
  );
}

function SignalTile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</div>
      <div className="mt-2 text-lg font-medium text-white">{value}</div>
      <div className="mt-1 text-sm text-primary">{hint}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-3xl border border-white/8 bg-white/[0.02] p-4 text-sm text-slate-400">{text}</div>;
}
