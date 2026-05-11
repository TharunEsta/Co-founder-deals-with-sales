import type {
  LeadIntelligence,
  MainProblem,
  SolutionRecommendation,
  SupportedIndustry,
} from "../../../shared/models.js";

type CatalogEntry = Record<
  SupportedIndustry,
  {
    systemName: string;
    features: string[];
    serviceLine: string;
    prices: Record<MainProblem, string>;
  }
>;

const catalog: CatalogEntry = {
  real_estate: {
    systemName: "AI Lead Conversion System",
    features: ["CRM setup", "instant lead routing", "WhatsApp follow-ups", "sales dashboard"],
    serviceLine: "CRM + automation",
    prices: {
      "no follow-up system": "Rs 90,000 - 1,80,000",
      "missed calls": "Rs 1,10,000 - 2,20,000",
      "no automation": "Rs 1,25,000 - 2,50,000",
      "poor conversion": "Rs 95,000 - 2,10,000",
    },
  },
  clinic: {
    systemName: "AI Voice Booking System",
    features: ["call capture", "appointment automation", "patient reminder flows", "front-desk dashboard"],
    serviceLine: "voice + booking automation",
    prices: {
      "no follow-up system": "Rs 80,000 - 1,60,000",
      "missed calls": "Rs 1,20,000 - 2,40,000",
      "no automation": "Rs 95,000 - 1,90,000",
      "poor conversion": "Rs 85,000 - 1,75,000",
    },
  },
  logistics: {
    systemName: "Operations Automation System",
    features: ["lead intake routing", "ops workflow automations", "status reporting", "handoff dashboards"],
    serviceLine: "internal automation",
    prices: {
      "no follow-up system": "Rs 1,00,000 - 2,00,000",
      "missed calls": "Rs 1,10,000 - 2,10,000",
      "no automation": "Rs 1,40,000 - 3,00,000",
      "poor conversion": "Rs 1,00,000 - 2,20,000",
    },
  },
  agency: {
    systemName: "Internal Automation System",
    features: ["proposal follow-up", "lead ops dashboard", "task automation", "handoff workflows"],
    serviceLine: "agency ops automation",
    prices: {
      "no follow-up system": "Rs 75,000 - 1,50,000",
      "missed calls": "Rs 85,000 - 1,60,000",
      "no automation": "Rs 1,10,000 - 2,40,000",
      "poor conversion": "Rs 85,000 - 1,80,000",
    },
  },
  saas: {
    systemName: "Revenue Acceleration Stack",
    features: ["demo follow-up automation", "CRM lifecycle setup", "sales alerting", "pipeline reporting"],
    serviceLine: "sales automation",
    prices: {
      "no follow-up system": "Rs 95,000 - 1,90,000",
      "missed calls": "Rs 1,00,000 - 1,95,000",
      "no automation": "Rs 1,20,000 - 2,60,000",
      "poor conversion": "Rs 1,00,000 - 2,00,000",
    },
  },
};

export function buildSolutionRecommendation(intelligence: LeadIntelligence): SolutionRecommendation {
  const industry = (intelligence.industry || "saas") as SupportedIndustry;
  const mainProblem = (intelligence.mainProblem || "poor conversion") as MainProblem;
  const entry = catalog[industry] ?? catalog.saas;

  return {
    systemName: entry.systemName,
    features: entry.features,
    priceRange: entry.prices[mainProblem] ?? entry.prices["poor conversion"],
    serviceLine: entry.serviceLine,
  };
}
