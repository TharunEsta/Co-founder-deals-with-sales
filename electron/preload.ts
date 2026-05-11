import { contextBridge, ipcRenderer } from "electron";
import { IPC_CHANNELS, type VantaApi, type WorkspaceSnapshot } from "../src/shared/ipc.js";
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
} from "../src/shared/models.js";

const api: VantaApi = {
  getWorkspaceSnapshot: (): Promise<WorkspaceSnapshot> =>
    ipcRenderer.invoke(IPC_CHANNELS.workspaceSnapshot),
  createLead: (input: LeadInput): Promise<LeadRecord> =>
    ipcRenderer.invoke(IPC_CHANNELS.createLead, input),
  updateLead: (input: UpdateLeadInput): Promise<LeadRecord> =>
    ipcRenderer.invoke(IPC_CHANNELS.updateLead, input),
  deleteLead: (leadId: string): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.deleteLead, leadId),
  importLeadsCsv: (csvContent: string): Promise<CsvImportResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.importLeadsCsv, csvContent),
  generateDailyLeads: (input?: LeadGenerationInput): Promise<DailyLeadGenerationResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.generateDailyLeads, input),
  enrichLead: (input: LeadEnrichmentInput): Promise<LeadRecord> =>
    ipcRenderer.invoke(IPC_CHANNELS.enrichLead, input),
  generateLeadPitch: (input: LeadPitchGenerationInput): Promise<OutreachDraft> =>
    ipcRenderer.invoke(IPC_CHANNELS.generateLeadPitch, input),
  sendLeadMessage: (input: LeadExecutionInput): Promise<ExecutionResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.sendLeadMessage, input),
  generateLeadFollowUp: (input: LeadFollowUpInput): Promise<OutreachDraft> =>
    ipcRenderer.invoke(IPC_CHANNELS.generateLeadFollowUp, input),
  markLeadReplied: (input: LeadReplyInput): Promise<LeadRecord> =>
    ipcRenderer.invoke(IPC_CHANNELS.markLeadReplied, input),
  updateLeadStage: (input: LeadStageUpdateInput): Promise<LeadRecord> =>
    ipcRenderer.invoke(IPC_CHANNELS.updateLeadStage, input),
  generateOutreach: (input: OutreachGenerationInput): Promise<OutreachDraft> =>
    ipcRenderer.invoke(IPC_CHANNELS.generateOutreach, input),
  updateOutreachStatus: (input: OutreachStatusUpdateInput): Promise<LeadRecord> =>
    ipcRenderer.invoke(IPC_CHANNELS.updateOutreachStatus, input),
  getRealtimeConnection: (): Promise<RealtimeConnectionInfo> =>
    ipcRenderer.invoke(IPC_CHANNELS.realtimeConnection),
  generateMessage: (input: GeneratedMessageInput): Promise<GeneratedMessagePreview> =>
    ipcRenderer.invoke(IPC_CHANNELS.generateMessage, input),
  askFounderChat: (input: FounderChatRequest): Promise<FounderChatResponse> =>
    ipcRenderer.invoke(IPC_CHANNELS.founderChatAsk, input),
  getFounderChatHistory: (): Promise<FounderChatMessage[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.founderChatHistory),
  getFounderAiConfig: (): Promise<FounderAiConfig> =>
    ipcRenderer.invoke(IPC_CHANNELS.founderAiConfig),
  updateFounderAiModel: (model: string): Promise<FounderAiConfig> =>
    ipcRenderer.invoke(IPC_CHANNELS.founderAiModelUpdate, model),
  openExternalUrl: (url: string): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.openExternalUrl, url),
  buildReviewQueue: (input?: ReviewQueueBuildInput): Promise<ReviewQueueItem[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.buildReviewQueue, input),
};

contextBridge.exposeInMainWorld("vanta", api);

declare global {
  interface Window {
    vanta: typeof api;
  }
}
