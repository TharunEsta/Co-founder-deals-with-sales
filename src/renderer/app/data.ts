import { LayoutDashboard, Radar } from "lucide-react";
import type { AppView } from "./types";

export const navigationItems: Array<{
  id: AppView;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: "dashboard",
    label: "Founder Dashboard",
    description: "CEO chat, KPIs, and daily revenue control",
    icon: LayoutDashboard,
  },
  {
    id: "intelligence",
    label: "Service Intelligence",
    description: "Services, sources, requirements, and funnel quality",
    icon: Radar,
  },
];
