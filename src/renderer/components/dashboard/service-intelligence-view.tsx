import { useMemo } from "react";
import { BriefcaseBusiness, Handshake, MessageCircleReply, Radar, Send } from "lucide-react";
import type { WorkspaceSnapshot } from "../../../shared/models";
import { getServicePerformance, getSourcePerformance } from "../../app/analytics";
import { ReviewQueueView } from "../outreach/review-queue-view";
import { Card } from "../ui/card";
import { SectionHeading } from "../ui/section-heading";

interface ServiceIntelligenceViewProps {
  snapshot: WorkspaceSnapshot;
  onToast?: (message: string) => void;
}

export function ServiceIntelligenceView({ snapshot, onToast }: ServiceIntelligenceViewProps) {
  const serviceRows = useMemo(() => getServicePerformance(snapshot), [snapshot]);
  const sourceRows = useMemo(() => getSourcePerformance(snapshot), [snapshot]);
  const activeServices = serviceRows.filter((row) => row.generated > 0);

  return (
    <div className="space-y-8">
      <Card className="overflow-hidden">
        <div className="relative p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.18),transparent_28%),radial-gradient(circle_at_bottom_left,rgba(14,165,233,0.18),transparent_30%)]" />
          <div className="relative grid gap-6 xl:grid-cols-[1.25fr_0.95fr]">
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-orange-300">Service Intelligence</div>
              <h2 className="mt-3 text-4xl font-semibold tracking-tight text-white">
                See which Revanta services are getting traction and what buyers actually need.
              </h2>
              <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-300">
                This page groups current leads by service fit, tracks the source-to-meeting funnel, and
                surfaces the recurring requirements inside account intelligence so you can tighten your B2B offer.
              </p>
            </div>
            <div className="grid gap-4 rounded-[28px] border border-white/10 bg-[#101019]/70 p-5 md:grid-cols-2">
              <HeroMetric label="Active Services" value={activeServices.length} icon={BriefcaseBusiness} />
              <HeroMetric label="Website Opps" value={snapshot.summary.websiteOpportunityCount} icon={Radar} />
              <HeroMetric label="CRM Opps" value={snapshot.summary.crmOpportunityCount} icon={MessageCircleReply} />
              <HeroMetric label="High Value" value={snapshot.summary.highValueLeadCount} icon={Handshake} />
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <SectionHeading
          eyebrow="Opportunity Queue"
          title="Ranked opportunities from Google Maps"
          description="Each result is qualified, categorized, and pushed toward immediate execution."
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

      <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        <Card className="p-6">
          <SectionHeading
            eyebrow="Service Pipeline"
            title="Performance by service"
            description="Generated, sent, replies, follow-ups, meetings, proposals, wins, and the open value attached to each service line."
          />
          <div className="mt-6 space-y-4">
            {serviceRows.map((row) => (
              <div key={row.service} className="rounded-3xl border border-white/8 bg-white/[0.02] p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-base font-medium text-white">{row.service}</div>
                    <div className="mt-2 text-sm text-slate-400">
                      Requirements: {row.requirements.join(", ") || "No requirements extracted yet"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-primary">Rs {row.pipelineValue.toLocaleString("en-IN")}</div>
                    <div className="mt-1 text-xs text-slate-400">{row.topSources.join(", ") || "No source pattern yet"}</div>
                  </div>
                </div>
                <div className="mt-5 grid gap-3 md:grid-cols-4 xl:grid-cols-7">
                  <MiniStat label="Generated" value={row.generated} />
                  <MiniStat label="Sent" value={row.contacted} />
                  <MiniStat label="Replies" value={row.replies} />
                  <MiniStat label="Follow-Ups" value={row.followUps} />
                  <MiniStat label="Meetings" value={row.meetings} />
                  <MiniStat label="Proposals" value={row.proposals} />
                  <MiniStat label="Won" value={row.won} />
                </div>
                <div className="mt-4 text-sm leading-6 text-slate-300">
                  Strongest accounts:{" "}
                  {row.leads
                    .slice()
                    .sort((a, b) => b.priorityScore - a.priorityScore)
                    .slice(0, 3)
                    .map((lead) => lead.companyName)
                    .join(", ") || "No accounts mapped yet"}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-6">
            <SectionHeading
              eyebrow="Source Funnel"
              title="From generated lead to booked meeting"
              description="Use this to decide where to spend your time generating more B2B accounts."
            />
            <div className="mt-6 space-y-3">
              {sourceRows.map((row) => (
                <div key={row.source} className="rounded-3xl border border-white/8 bg-white/[0.02] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm font-medium text-white">{row.source}</div>
                    <div className="text-xs text-primary">
                      {meetingRate(row.generated, row.meetings)} meeting rate
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <MiniStat label="Generated" value={row.generated} />
                    <MiniStat label="Sent" value={row.contacted} />
                    <MiniStat label="Replies" value={row.replies} />
                    <MiniStat label="Meetings" value={row.meetings} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6">
            <SectionHeading
              eyebrow="Requirement Radar"
              title="What buyers keep asking for"
              description="Recurring requirements extracted from lead intelligence and account notes."
            />
            <div className="mt-6 flex flex-wrap gap-3">
              {collectRequirements(activeServices).length > 0 ? (
                collectRequirements(activeServices).map((item) => (
                  <div
                    key={item.label}
                    className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-200"
                  >
                    {item.label} ({item.count})
                  </div>
                ))
              ) : (
                <div className="rounded-3xl border border-white/8 bg-white/[0.02] px-4 py-3 text-sm text-slate-400">
                  Lead intelligence still needs more enrichment before requirement patterns can become reliable.
                </div>
              )}
            </div>
          </Card>

          <Card className="p-6">
            <SectionHeading
              eyebrow="Offer Direction"
              title="Where to focus next"
              description="Simple guidance from the current service and source mix."
            />
            <div className="mt-6 space-y-3">
              {buildOfferDirections(activeServices, sourceRows).map((item) => (
                <div key={item} className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3 text-sm leading-6 text-slate-300">
                  {item}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <ReviewQueueView snapshot={snapshot} onToast={onToast} />
    </div>
  );
}

function HeroMetric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: typeof Send;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center justify-between">
        <div className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</div>
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="mt-3 text-3xl font-semibold text-white">{value}</div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-black/10 p-3">
      <div className="text-xs uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className="mt-2 text-lg font-semibold text-white">{value}</div>
    </div>
  );
}

function meetingRate(generated: number, meetings: number) {
  if (generated === 0) {
    return "0%";
  }
  return `${Math.round((meetings / generated) * 100)}%`;
}

function collectRequirements(rows: ReturnType<typeof getServicePerformance>) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const requirement of row.requirements) {
      counts.set(requirement, (counts.get(requirement) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);
}

function buildOfferDirections(
  serviceRows: ReturnType<typeof getServicePerformance>,
  sourceRows: ReturnType<typeof getSourcePerformance>
) {
  const bestService = serviceRows[0];
  const bestSource = sourceRows[0];
  const secondService = serviceRows[1];

  return [
    bestService
      ? `Lead with ${bestService.service} first because it currently carries the most visible pipeline.`
      : "No service wedge is dominant yet, so keep enriching lead intelligence before broadening the offer.",
    secondService?.generated
      ? `Keep ${secondService.service} as the secondary wedge instead of pitching the full catalog to every account.`
      : "Do not sell every service equally. Tighten to one or two outbound wedges first.",
    bestSource
      ? `Double down on ${bestSource.source} while its meeting yield is strongest.`
      : "No lead source has enough volume yet to declare a winner.",
  ];
}
