import type {
  CsvImportResult,
  DailyLeadGenerationResult,
  ExecutionResult,
  GeneratedMessageInput,
  GeneratedMessagePreview,
  FounderChatMessage,
  FounderChatRequest,
  FounderChatResponse,
  FounderAiConfig,
  LeadEnrichmentInput,
  LeadExecutionInput,
  LeadFollowUpInput,
  LeadGenerationInput,
  LeadInput,
  LeadPitchGenerationInput,
  LeadReplyInput,
  LeadStageUpdateInput,
  LeadRecord,
  OutreachDraft,
  OutreachGenerationInput,
  OutreachStatusUpdateInput,
  RealtimeConnectionInfo,
  ReviewQueueBuildInput,
  ReviewQueueItem,
  UpdateLeadInput,
  WorkspaceSnapshot,
} from "./models.js";

export const IPC_CHANNELS = {
  workspaceSnapshot: "workspace:snapshot",
  createLead: "lead:create",
  updateLead: "lead:update",
  deleteLead: "lead:delete",
  importLeadsCsv: "lead:importCsv",
  generateDailyLeads: "lead:generateDaily",
  enrichLead: "lead:enrich",
  generateLeadPitch: "lead:generatePitch",
  sendLeadMessage: "lead:sendMessage",
  generateLeadFollowUp: "lead:followUp",
  markLeadReplied: "lead:markReplied",
  updateLeadStage: "lead:updateStage",
  generateOutreach: "outreach:generate",
  updateOutreachStatus: "outreach:updateStatus",
  realtimeConnection: "realtime:connection",
  generateMessage: "message:generate",
  founderChatAsk: "founder:chat:ask",
  founderChatHistory: "founder:chat:history",
  founderAiConfig: "founder:ai:config",
  founderAiModelUpdate: "founder:ai:model:update",
  openExternalUrl: "external:openUrl",
  buildReviewQueue: "outreach:buildReviewQueue",
} as const;

export type { WorkspaceSnapshot };

export interface VantaApi {
  getWorkspaceSnapshot: () => Promise<WorkspaceSnapshot>;
  createLead: (input: LeadInput) => Promise<LeadRecord>;
  updateLead: (input: UpdateLeadInput) => Promise<LeadRecord>;
  deleteLead: (leadId: string) => Promise<void>;
  importLeadsCsv: (csvContent: string) => Promise<CsvImportResult>;
  generateDailyLeads: (input?: LeadGenerationInput) => Promise<DailyLeadGenerationResult>;
  enrichLead: (input: LeadEnrichmentInput) => Promise<LeadRecord>;
  generateLeadPitch: (input: LeadPitchGenerationInput) => Promise<OutreachDraft>;
  sendLeadMessage: (input: LeadExecutionInput) => Promise<ExecutionResult>;
  generateLeadFollowUp: (input: LeadFollowUpInput) => Promise<OutreachDraft>;
  markLeadReplied: (input: LeadReplyInput) => Promise<LeadRecord>;
  updateLeadStage: (input: LeadStageUpdateInput) => Promise<LeadRecord>;
  generateOutreach: (input: OutreachGenerationInput) => Promise<OutreachDraft>;
  updateOutreachStatus: (input: OutreachStatusUpdateInput) => Promise<LeadRecord>;
  getRealtimeConnection: () => Promise<RealtimeConnectionInfo>;
  generateMessage: (input: GeneratedMessageInput) => Promise<GeneratedMessagePreview>;
  askFounderChat: (input: FounderChatRequest) => Promise<FounderChatResponse>;
  getFounderChatHistory: () => Promise<FounderChatMessage[]>;
  getFounderAiConfig: () => Promise<FounderAiConfig>;
  updateFounderAiModel: (model: string) => Promise<FounderAiConfig>;
  openExternalUrl: (url: string) => Promise<void>;
  buildReviewQueue: (input?: ReviewQueueBuildInput) => Promise<ReviewQueueItem[]>;
}
