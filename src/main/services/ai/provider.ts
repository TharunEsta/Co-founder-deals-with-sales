export interface ChatCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  model: string;
}

export interface ChatCompletionResponse {
  content: string;
}

export interface LocalAiProvider {
  name: string;
  completeChat(input: ChatCompletionRequest): Promise<ChatCompletionResponse>;
}

