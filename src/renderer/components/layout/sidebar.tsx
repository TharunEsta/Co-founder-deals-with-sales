import { Sparkles } from "lucide-react";
import { navigationItems } from "../../app/data";
import type { AppView } from "../../app/types";
import { cn } from "../../lib/cn";

interface SidebarProps {
  currentView: AppView;
  onViewChange: (view: AppView) => void;
}

export function Sidebar({ currentView, onViewChange }: SidebarProps) {
  return (
    <aside className="flex h-full w-[320px] flex-col border-r border-white/6 bg-panel/70 px-5 py-6">
      <div className="mb-8 flex items-start gap-4">
        <div className="rounded-2xl border border-primary/30 bg-primary/10 p-3 text-primary">
          <Sparkles className="h-6 w-6" />
        </div>
        <div>
          <div className="text-lg font-semibold tracking-tight text-white">Vanta</div>
          <div className="text-sm text-slate-400">Local B2B revenue operator for Revanta AI Services</div>
        </div>
      </div>

      <div className="mb-4 text-xs uppercase tracking-[0.25em] text-slate-500">Two Core Views</div>

      <nav className="space-y-2">
        {navigationItems.map((item) => {
          const Icon = item.icon;
          const active = item.id === currentView;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onViewChange(item.id)}
              className={cn(
                "w-full rounded-2xl border px-4 py-3 text-left transition",
                active
                  ? "border-primary/35 bg-primary/12"
                  : "border-transparent bg-white/[0.02] hover:border-white/10 hover:bg-white/[0.045]"
              )}
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "rounded-xl p-2",
                    active ? "bg-primary/15 text-primary" : "bg-white/5 text-slate-300"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-medium text-white">{item.label}</div>
                  <div className="text-xs text-slate-400">{item.description}</div>
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="mt-auto rounded-3xl border border-emerald-400/15 bg-emerald-400/8 p-4">
        <div className="text-xs uppercase tracking-[0.25em] text-emerald-300">Target Outcome</div>
        <div className="mt-2 text-sm font-medium text-white">Build toward 5 closes every month.</div>
        <div className="mt-1 text-sm leading-6 text-slate-400">
          The system should force clarity on lead source quality, service demand, follow-up discipline, and meeting velocity.
        </div>
      </div>
    </aside>
  );
}
