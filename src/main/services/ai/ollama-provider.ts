import ollama from "ollama";
import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  LocalAiProvider,
} from "./provider.js";

export class OllamaProvider implements LocalAiProvider {
  name = "ollama";

  async completeChat(input: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const response = await ollama.chat({
      model: input.model,
      messages: [
        { role: "system", content: input.systemPrompt },
        { role: "user", content: input.userPrompt },
      ],
    });

    return {
      content: response.message.content,
    };
  }
}

