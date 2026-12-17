import { defaultAIModels } from '../../types/options';
import { BaseAIProvider, type AIProviderConfig, type Message } from './base';

/**
 * OpenAI API response structure
 */
interface OpenAIResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/**
 * OpenAI provider for AI theme generation
 */
export class OpenAIProvider extends BaseAIProvider {
  readonly name = 'openai';
  private baseURL: string;
  private model: string;

  constructor(config: AIProviderConfig) {
    super(config);
    this.baseURL = config.baseURL ?? 'https://api.openai.com/v1';
    this.model = config.model ?? defaultAIModels.openai;
  }

  private get generationOptions() {
    if (this.model.startsWith('gpt-6')) {
      // Leave the output budget for the theme JSON, not reasoning.
      const effort = this.model.endsWith('-luna') || this.model.endsWith('-terra') ? 'none' : 'low';
      return { max_completion_tokens: 2000, reasoning_effort: effort };
    }
    return { temperature: 0.7, max_tokens: 2000 };
  }

  /**
   * Send a completion request to OpenAI
   */
  async complete(messages: Message[]): Promise<string> {
    return this.retry(async () => {
      const response = await this.fetchWithTimeout(`${this.baseURL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          ...this.generationOptions,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenAI API error: ${response.status} - ${error}`);
      }

      const data: OpenAIResponse = await response.json();
      const content = data.choices[0]?.message?.content;

      if (!content) {
        throw new Error('OpenAI returned empty response');
      }

      return content;
    });
  }

  /**
   * Stream a completion request (for real-time updates)
   */
  async *stream(messages: Message[]): AsyncIterable<string> {
    const response = await this.fetchWithTimeout(`${this.baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        ...this.generationOptions,
        stream: true,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Failed to get response reader');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed === 'data: [DONE]') continue;

          if (trimmed.startsWith('data: ')) {
            try {
              const json = JSON.parse(trimmed.slice(6));
              const content = json.choices?.[0]?.delta?.content;
              if (content) {
                yield content;
              }
            } catch {
              // Skip invalid JSON
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}
