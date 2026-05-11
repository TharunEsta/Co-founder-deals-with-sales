export type ToneMode =
  | "aggressive-growth"
  | "calm-coo"
  | "billionaire-strategist"
  | "sales-killer"
  | "technical-cto";

export type DealStatus =
  | "new"
  | "contacted"
  | "replied"
  | "meeting-booked"
  | "proposal-sent"
  | "won"
  | "lost"
  | "follow-up-later";

export type LeadStatus = DealStatus;

export type OutreachChannel = "email" | "linkedin" | "whatsapp";
export type OutreachStatus = "draft" | "approved" | "sent" | "replied";
export type SupportedIndustry = "real_estate" | "clinic" | "logistics" | "agency" | "saas";
export type LeadPriority = "HIGH" | "MEDIUM" | "LOW";
export type LeadTemperature = "HOT" | "WARM" | "COLD";
export type LeadPotential = "HOT" | "WARM" | "LOW PRIORITY";
export type UrgencyLevel = "high" | "medium" | "low";
export type EscalationLevel = "normal" | "attention" | "high" | "critical";
export type OpportunityType =
  | "website_opportunity"
  | "crm_follow_up_opportunity"
  | "automation_opportunity"
  | "high_value_lead";
export type OpportunityFlag =
  | "outdated_website"
  | "no_cta"
  | "weak_conversion_flow"
  | "low_trust_design"
  | "no_website_opportunity";
export type LeadFlag =
  | "needs_followup"
  | "stale_lead"
  | "high_priority"
  | "overdue"
  | "stuck_in_stage"
  | "at_risk";
export type DealStage =
  | "new"
  | "contacted"
  | "replied"
  | "meeting_scheduled"
  | "proposal_sent"
  | "negotiation"
  | "won"
  | "lost";
export type MainProblem =
  | "no follow-up system"
  | "missed calls"
  | "no automation"
  | "poor conversion";

export interface FounderProfile {
  founderName: string;
  companyName: string;
  website: string;
  emails: string[];
  phone: string;
  services: string[];
}

export interface RiskAlert {
  id: string;
  title: string;
  description: string;
  severity: "low" | "medium" | "high";
}

export interface DashboardPipelineItem {
  id: string;
  company: string;
  contact: string;
  value: number;
  status: LeadStatus;
  nextAction: string;
  dueDate: string;
}

export interface OutreachDraft {
  id: string;
  leadId: string;
  channel: OutreachChannel;
  subject: string;
  body: string;
  status: OutreachStatus;
  createdAt: string;
  generatedBy: "ollama" | "fallback";
  sentAt?: string;
  personalizationSummary?: string;
  workbookSyncedAt?: string;
}

export interface LeadIntelligence {
  industry: SupportedIndustry | string;
  companySummary: string;
  mainProblem: MainProblem | string;
  needs: string[];
  growthSignals: string[];
  techPainIndicators: string[];
  pitchRecommendation: string;
  proposalRecommendation: string;
  websiteQualityScore: number;
  budgetFit: string;
  nextBestAction: string;
  source: "website-analysis" | "manual" | "csv" | "seed" | "fallback";
  analyzedAt: string;
  hasWebsite: boolean;
  websiteUrl: string;
  hasPhone: boolean;
  hasEmail: boolean;
  reviewCount: number;
  rating: number;
  businessCategory: string;
  location: string;
  leadPotential: LeadPotential;
  opportunityType: OpportunityType;
  qualificationScore: number;
  recommendedPitch: string;
  websiteFlags: OpportunityFlag[];
  websiteFindings: string[];
  opportunitySignals: string[];
  buyingSignals: string[];
  operationalSignals: string[];
  recommendedActions: string[];
}

export interface SolutionRecommendation {
  systemName: string;
  features: string[];
  priceRange: string;
  serviceLine: string;
}

export interface WorkbookSyncStatus {
  path: string;
  initialized: boolean;
  lastSyncedAt?: string;
}

export interface LeadScoreResult {
  score: number;
  priority: LeadPriority;
  priorityScore: number;
  intentScore: number;
  relevanceScore: number;
  responsivenessScore: number;
}

export interface LeadRecord {
  id: string;
  companyId: string;
  ownerId: string;
  companyName: string;
  source: string;
  contactName: string;
  role: string;
  email: string;
  phone: string;
  niche: string;
  website: string;
  location: string;
  contactPath: string;
  status: LeadStatus;
  score: number;
  priority: LeadPriority;
  temperature: LeadTemperature;
  priorityScore: number;
  escalationLevel: EscalationLevel;
  dealNarrative: string;
  flags: LeadFlag[];
  dealStage: DealStage;
  expectedValue: number;
  dealValue: number;
  winProbability: number;
  pipelineValue: number;
  followUpDueDate: string;
  followUpDueAt: string;
  nextAction: string;
  nextActionDueAt: string;
  founderNotes: string;
  pitchAngle: string;
  pitchText: string;
  whyRelevant: string;
  signalSummary: string;
  lastContactedAt: string;
  createdAt: string;
  stageEnteredAt: string;
  meetingScheduledAt: string;
  proposalSentAt: string;
  closedAt: string;
  followUpCount: number;
  outboundCount: number;
  stuckReason: string;
  recommendedNextStep: string;
  recommendedMessage: string;
  suggestedSolution: SolutionRecommendation | null;
  primaryChannel: OutreachChannel | "";
  updatedAt: string;
  latestOutreach: OutreachDraft | null;
  outreachHistory: OutreachDraft[];
  intelligence: LeadIntelligence | null;
}

export interface DashboardStat {
  label: string;
  value: string;
  hint: string;
}

export interface DashboardSummary {
  totalLeads: number;
  newLeads: number;
  hotReplies: number;
  contacted: number;
  replied: number;
  meetingsBooked: number;
  proposalsSent: number;
  dealsWon: number;
  dealsLost: number;
  totalRevenue: number;
  pipelineValue: number;
  overdueFollowUps: number;
  websiteOpportunityCount: number;
  crmOpportunityCount: number;
  automationOpportunityCount: number;
  highValueLeadCount: number;
  focusQueueCount: number;
  followUpsDue: number;
  outreachConversionRate: number;
}

export interface SalesPerformanceMetrics {
  totalLeads: number;
  outboundSent: number;
  followUpsSent: number;
  meetingsBooked: number;
  proposalsSent: number;
  dealsWon: number;
  dealsLost: number;
  totalRevenue: number;
  weightedPipelineValue: number;
  expectedRevenue30Days: number;
}

export interface ConversionMetrics {
  leadToMeeting: number;
  meetingToProposal: number;
  proposalToClose: number;
}

export interface ActionSummaryItem {
  leadId: string;
  companyName: string;
  recommendedAction: string;
  urgency: UrgencyLevel;
  reason: string;
  dealStage: DealStage;
}

export interface FocusLeadItem {
  leadId: string;
  name: string;
  temperature: LeadTemperature;
  priorityScore: number;
  escalationLevel: EscalationLevel;
  opportunityType: OpportunityType | "";
  qualificationScore: number;
  recommendedPitch: string;
  nextBestAction: string;
  dealNarrative: string;
  recommendedNextStep: string;
  nextActionDeadline: string;
}

export interface FocusDashboard {
  topLeadsToContact: FocusLeadItem[];
  followUpsDueToday: FocusLeadItem[];
  meetingsToSchedule: FocusLeadItem[];
  dealsAtRisk: FocusLeadItem[];
  highPriorityOpportunities: FocusLeadItem[];
}

export interface ConversionInsight {
  id: string;
  title: string;
  detail: string;
  recommendation: string;
}

export interface ActionDrivenTodaySummary {
  leadsToContactNow: ActionSummaryItem[];
  followUpsDueNow: ActionSummaryItem[];
  hotLeadsWaiting: ActionSummaryItem[];
  proposalsPending: ActionSummaryItem[];
  overdueTasks: ActionSummaryItem[];
}

export interface TodayTasks {
  newLeads: LeadRecord[];
  followUps: LeadRecord[];
  hotLeads: LeadRecord[];
}

export interface TodaySummary {
  newLeadsAdded: number;
  outboundSentToday: number;
  followUpsToday: number;
  meetingsBookedToday: number;
}

export interface StageVelocityMetrics {
  contactedToMeetingHours: number;
  meetingToProposalHours: number;
  proposalToCloseHours: number;
}

export interface PipelineBottleneck {
  stage: string;
  dropOffPercent: number;
  averageHours: number;
  summary: string;
}

export interface RevenueForecast {
  weightedPipelineValue: number;
  expectedRevenue30Days: number;
}

export interface RealtimeMetricPoint {
  date: string;
  value: number;
}

export interface RealtimePipelineStage {
  stage: string;
  count: number;
}

export interface RealtimeConversionDatum {
  label: string;
  value: number;
}

export interface RealtimeMetrics {
  totalLeads: number;
  contacted: number;
  meetings: number;
  proposals: number;
  revenue: number;
  conversionRate: number;
  timeline: RealtimeMetricPoint[];
  pipeline: RealtimePipelineStage[];
  conversions: RealtimeConversionDatum[];
}

export interface RealtimeWorkspacePayload {
  snapshot: WorkspaceSnapshot;
  metrics: RealtimeMetrics;
  updatedAt: string;
}

export interface RealtimeConnectionInfo {
  metricsUrl: string;
  websocketUrl: string;
}

export interface GeneratedMessageInput {
  leadId: string;
  channel: Extract<OutreachChannel, "email" | "whatsapp">;
  context?: string;
}

export interface GeneratedMessagePreview {
  leadId: string;
  channel: Extract<OutreachChannel, "email" | "whatsapp">;
  message: string;
  subject: string;
  url: string;
}

export interface FounderChatRequest {
  question: string;
}

export interface FounderChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface FounderChatResponse {
  reply: string;
  groundedFacts: string[];
  usedModel: string;
  usedFallback: boolean;
  generatedAt: string;
}

export interface FounderAiConfig {
  provider: string;
  founderModel: string;
  researchModel: string;
  availableModels: string[];
  ollamaRunning: boolean;
}

export interface ReviewQueueBuildInput {
  targetCount?: number;
  fetchFreshLeads?: boolean;
}

export interface ReviewQueueItem {
  lead: LeadRecord;
  emailDraft: GeneratedMessagePreview;
  whatsappDraft: GeneratedMessagePreview;
  recommendedChannel: Extract<OutreachChannel, "email" | "whatsapp">;
  rationale: string;
  nextBestAction: string;
  opportunityType: OpportunityType | "";
}

export interface OwnerPerformance {
  ownerId: string;
  assignedLeads: number;
  avgResponseHours: number;
  conversionRate: number;
  followUpConsistency: number;
}

export interface DashboardInsight {
  id: string;
  title: string;
  description: string;
  actionLabel: string;
}

export interface OpportunityPipelineItem {
  leadId: string;
  companyName: string;
  opportunityType: OpportunityType | "";
  qualificationScore: number;
  leadPotential: LeadPotential;
  recommendedPitch: string;
  nextBestAction: string;
}

export interface LeadInput {
  ownerId: string;
  companyName: string;
  source?: string;
  contactName: string;
  role: string;
  email: string;
  phone: string;
  niche: string;
  website: string;
  city: string;
  country: string;
  contactPath: string;
  status: LeadStatus;
  score: number;
  priority: LeadPriority;
  priorityScore: number;
  escalationLevel: EscalationLevel;
  dealNarrative: string;
  flags: LeadFlag[];
  dealStage: DealStage;
  expectedValue: number;
  dealValue: number;
  winProbability: number;
  pipelineValue: number;
  followUpDueDate: string;
  followUpDueAt: string;
  nextAction: string;
  nextActionDueAt: string;
  founderNotes: string;
  pitchAngle: string;
  pitchText: string;
  whyRelevant: string;
  signalSummary: string;
  stageEnteredAt: string;
  meetingScheduledAt: string;
  proposalSentAt: string;
  closedAt: string;
  followUpCount: number;
  outboundCount: number;
  stuckReason: string;
  recommendedNextStep: string;
}

export interface UpdateLeadInput extends LeadInput {
  id: string;
  companyId: string;
}

export interface CsvImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

export interface GeneratedLeadCandidate {
  company: string;
  website: string;
  location: string;
  source: "google_maps";
  category?: string;
  rating?: number;
  reviewCount?: number;
  phone?: string;
  email?: string;
  isPermanentlyClosed?: boolean;
}

export interface DailyLeadGenerationResult {
  fetched: number;
  inserted: number;
  skipped: number;
  leads: LeadRecord[];
  queries: string[];
}

export interface OutreachGenerationInput {
  leadId: string;
  channel: OutreachChannel;
}

export interface OutreachStatusUpdateInput {
  outreachId: string;
  status: OutreachStatus;
}

export interface LeadEnrichmentInput {
  leadId: string;
}

export interface LeadPitchGenerationInput {
  leadId: string;
  channel: Extract<OutreachChannel, "email" | "whatsapp">;
}

export interface LeadFollowUpInput {
  leadId: string;
  channel?: Extract<OutreachChannel, "email" | "whatsapp">;
}

export interface LeadExecutionInput {
  leadId: string;
  channel: Extract<OutreachChannel, "email" | "whatsapp">;
  outreachId?: string;
}

export interface LeadReplyInput {
  leadId: string;
}

export interface LeadStageUpdateInput {
  leadId: string;
  dealStage: DealStage;
  nextAction?: string;
  founderNotes?: string;
  nextActionDueAt?: string;
}

export interface LeadGenerationInput {
  queries?: string[];
}

export interface ExecutionResult {
  lead: LeadRecord;
  draft: OutreachDraft;
  targetUrl: string;
}

export interface WorkspaceSnapshot {
  founderProfile: FounderProfile;
  summary: DashboardSummary;
  salesPerformance: SalesPerformanceMetrics;
  conversions: ConversionMetrics;
  todaySummary: TodaySummary;
  actionSummary: ActionDrivenTodaySummary;
  stageVelocity: StageVelocityMetrics;
  pipelineBottleneck: PipelineBottleneck;
  revenueForecast: RevenueForecast;
  ownerPerformance: OwnerPerformance[];
  topPriorityLeads: FocusLeadItem[];
  focusDashboard: FocusDashboard;
  needsAttentionNow: FocusLeadItem[];
  conversionInsights: ConversionInsight[];
  stuckDeals: LeadRecord[];
  metrics: DashboardStat[];
  risks: RiskAlert[];
  insights: DashboardInsight[];
  opportunityPipeline: OpportunityPipelineItem[];
  overdueLeads: LeadRecord[];
  hotLeads: LeadRecord[];
  pipeline: DashboardPipelineItem[];
  leads: LeadRecord[];
  today: TodayTasks;
  motivationalNote: string;
  workbook: WorkbookSyncStatus;
}
