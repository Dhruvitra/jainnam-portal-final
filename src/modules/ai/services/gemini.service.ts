import { Injectable } from '@nestjs/common';
import { createLogger } from '../../../common/services/logger.service';

export interface GeminiMessage {
  role: 'user' | 'model';
  text: string;
}

export interface GeminiGenerateOptions {
  apiKey: string;
  model?: string;
  systemPrompt?: string;
  history?: GeminiMessage[];
  message: string;
  audioData?: { mimeType: string; base64: string };
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface GeminiResponse {
  text: string;
  tokensUsed: number;
  model: string;
  latencyMs: number;
}

@Injectable()
export class GeminiService {
  private readonly logger = createLogger('GeminiService');

  /**
   * Generates a context-aware response using Google Gemini API.
   */
  async generateResponse(options: GeminiGenerateOptions): Promise<GeminiResponse> {
    const startTime = Date.now();
    let apiKey = options.apiKey?.trim() || '';
    // Strip wrapping single/double quotes or backticks if accidentally pasted in Railway or config
    apiKey = apiKey.replace(/^["'`]|["'`]$/g, '').trim();
    if (!apiKey) {
      throw new Error('Gemini API key is not configured');
    }

    const requestedModel = options.model?.trim();
    // Normalize deprecated or invalid model names to official high-speed Google models
    const primaryModel =
      !requestedModel ||
      requestedModel === 'gemini-flash-lite-latest' ||
      requestedModel === 'gemini-3.5-flash-lite'
        ? 'gemini-1.5-flash'
        : requestedModel;

    const candidateModels = Array.from(
      new Set([primaryModel, 'gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash-8b']),
    );
    const temperature = typeof options.temperature === 'number' ? Math.max(0, Math.min(2, options.temperature)) : 0.7;
    const maxOutputTokens = typeof options.maxTokens === 'number' ? Math.max(50, Math.min(4096, options.maxTokens)) : 500;
    const timeoutMs = options.timeoutMs || 12_000;

    // Build multi-turn contents
    const contents: Array<{
      role: 'user' | 'model';
      parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
    }> = [];

    if (options.history && options.history.length > 0) {
      for (const item of options.history) {
        if (!item.text?.trim()) continue;
        contents.push({
          role: item.role === 'model' ? 'model' : 'user',
          parts: [{ text: item.text }],
        });
      }
    }

    // Add current message (with optional inline audio data)
    const currentParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      { text: options.message },
    ];
    if (options.audioData?.base64) {
      currentParts.push({
        inlineData: {
          mimeType: options.audioData.mimeType || 'audio/ogg',
          data: options.audioData.base64,
        },
      });
    }
    contents.push({
      role: 'user',
      parts: currentParts,
    });

    const requestBody: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens,
        topP: 0.95,
      },
    };

    if (options.systemPrompt?.trim()) {
      requestBody.systemInstruction = {
        parts: [{ text: options.systemPrompt.trim() }],
      };
    }

    let lastError: Error | null = null;

    for (const model of candidateModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      let attempts = 0;
      const maxAttempts = model === primaryModel ? 2 : 1;

      while (attempts < maxAttempts) {
        attempts++;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        try {
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody),
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          if (!response.ok) {
            const errText = await response.text().catch(() => '');
            const status = response.status;

            // Retry on 429 or 5xx if more attempts remain for this model
            if ((status === 429 || status >= 500) && attempts < maxAttempts) {
              const backoffMs = Math.pow(2, attempts) * 1000;
              this.logger.warn(`Gemini API returned status ${status} for ${model}, retrying in ${backoffMs}ms...`, {
                attempt: attempts,
                status,
                model,
              });
              await new Promise(resolve => setTimeout(resolve, backoffMs));
              continue;
            }

            if (status === 401) {
              this.logger.error(
                `Gemini API key authentication failed (401 UNAUTHENTICATED). Please verify that GEMINI_API_KEY is a valid Google AI Studio key (starts with 'AIzaSy...') and has no enclosing quotes.`,
                { model, errPreview: errText.slice(0, 200) },
              );
              throw new Error(`Gemini API key is invalid or unauthenticated (401). Verify your key from https://aistudio.google.com/apikey: ${errText.slice(0, 200)}`);
            }

            const modelErr = new Error(`Gemini API error [${status}]: ${errText.slice(0, 300)}`);
            // On quota/rate-limit/unavailable/not-found, fall through to next fallback model
            if (status === 429 || status === 404 || status >= 500) {
              lastError = modelErr;
              this.logger.warn(`Model ${model} failed with status ${status}, trying fallback model if available`, {
                model,
                status,
              });
              break;
            }

            throw modelErr;
          }

          const data = (await response.json()) as {
            candidates?: Array<{
              content?: {
                parts?: Array<{ text?: string }>;
              };
              finishReason?: string;
            }>;
            usageMetadata?: {
              totalTokenCount?: number;
              promptTokenCount?: number;
              candidatesTokenCount?: number;
            };
          };

          const candidate = data.candidates?.[0];
          const text = candidate?.content?.parts?.[0]?.text?.trim() || '';
          const tokensUsed = data.usageMetadata?.totalTokenCount || 0;
          const latencyMs = Date.now() - startTime;

          if (!text) {
            throw new Error('Gemini API returned empty response');
          }

          return {
            text,
            tokensUsed,
            model,
            latencyMs,
          };
        } catch (err: unknown) {
          clearTimeout(timeoutId);
          lastError = err instanceof Error ? err : new Error(String(err));

          if (attempts >= maxAttempts) {
            break;
          }

          const backoffMs = Math.pow(2, attempts) * 1000;
          await new Promise(resolve => setTimeout(resolve, backoffMs));
        }
      }
    }

    throw lastError || new Error('Failed to generate response from Gemini AI');
  }
}
