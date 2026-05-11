import { Goal, MonitorDot } from "lucide-react";
import type { FounderProfile } from "../../../shared/models";

interface TopbarProps {
  founder: FounderProfile;
}

export function Topbar({ founder }: TopbarProps) {
  return (
    <header className="flex items-center justify-between border-b border-white/6 px-8 py-5">
      <div>
        <div className="text-xs uppercase tracking-[0.25em] text-slate-500">Founder Workspace</div>
        <div className="mt-1 text-2xl font-semibold tracking-tight text-white">
          {founder.companyName}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-slate-300">
          <MonitorDot className="h-4 w-4 text-emerald-300" />
          <span className="text-sm">Local SQLite + local outreach workflow active</span>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/10 px-4 py-3 text-slate-200">
          <Goal className="h-4 w-4 text-primary" />
          <span className="text-sm">Monthly goal: 5 closed deals</span>
        </div>
        <div className="rounded-2xl border border-primary/20 bg-primary/10 px-4 py-3">
          <div className="text-sm font-medium text-white">{founder.founderName}</div>
          <div className="text-xs text-primary">{founder.companyName}</div>
        </div>
      </div>
    </header>
  );
}
