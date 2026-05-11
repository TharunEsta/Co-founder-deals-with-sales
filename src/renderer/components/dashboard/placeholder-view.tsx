import type { ReactNode } from "react";
import { Card } from "../ui/card";
import { SectionHeading } from "../ui/section-heading";

interface PlaceholderViewProps {
  eyebrow: string;
  title: string;
  description: string;
  bullets: string[];
  aside?: ReactNode;
}

export function PlaceholderView({
  eyebrow,
  title,
  description,
  bullets,
  aside,
}: PlaceholderViewProps) {
  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_0.9fr]">
      <Card className="p-6">
        <SectionHeading eyebrow={eyebrow} title={title} description={description} />
        <div className="mt-6 space-y-3">
          {bullets.map((bullet) => (
            <div key={bullet} className="rounded-2xl border border-white/8 bg-white/[0.02] p-4 text-sm leading-6 text-slate-300">
              {bullet}
            </div>
          ))}
        </div>
      </Card>
      <Card className="p-6">
        {aside ?? (
          <div className="space-y-3">
            <div className="text-xs uppercase tracking-[0.2em] text-primary">Build Status</div>
            <div className="text-xl font-semibold text-white">Module scaffolded for production expansion</div>
            <div className="text-sm leading-6 text-slate-400">
              The UI shell is in place so we can wire local services, AI flows, and persistence into this surface next without reworking information architecture.
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

