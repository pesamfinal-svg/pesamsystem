// src/lib/ai/gemini-retry.ts
//
// Wspólny helper dla wywołań Vertex AI / Gemini z obsługą ponowień (exponential backoff + jitter)
// przy błędach limitów RPM/TPM (429 RESOURCE_EXHAUSTED) oraz przejściowej niedostępności (503),
// a także z głośnym, kontrolowanym fallbackiem modelu przy 404 NOT_FOUND lub trwałym 429.

import type { GoogleGenAI } from '@google/genai';

export interface GeminiRetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  label?: string;
  /** Opcjonalna lista zapasowych modeli, gdy główny model zwróci 404/NOT_FOUND lub wyczerpie próby 429 */
  fallbackModels?: string[];
}

function getErrorStatus(err: unknown): number | string | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as Record<string, unknown>;
  const resp = e.response as Record<string, unknown> | undefined;
  return (e.status ?? e.code ?? e.statusCode ?? resp?.status) as number | string | undefined;
}

function isModelNotFoundError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 404 || status === '404') return true;
  const msg = String((err as { message?: unknown })?.message || err || '').toUpperCase();
  return msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('MODEL NOT FOUND');
}

function isRetryableGeminiError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 429 || status === 503 || status === 500 || status === 504) {
    return true;
  }
  const msg = String((err as { message?: unknown })?.message || err || '').toUpperCase();
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RATE LIMIT') ||
    msg.includes('TOO MANY REQUESTS') ||
    msg.includes('QUOTA')
  );
}

export async function generateContentWithRetry<
  TParams extends Parameters<GoogleGenAI['models']['generateContent']>[0]
>(
  ai: GoogleGenAI,
  params: TParams,
  options: GeminiRetryOptions = {}
) {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1800;
  const modelQueue = Array.from(
    new Set([params.model, ...(options.fallbackModels || [])].filter(Boolean))
  );

  let lastError: unknown;

  for (let mIdx = 0; mIdx < modelQueue.length; mIdx++) {
    const activeModel = modelQueue[mIdx];
    const hasNextModel = mIdx < modelQueue.length - 1;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await ai.models.generateContent({
          ...params,
          model: activeModel,
        });
      } catch (err: unknown) {
        lastError = err;

        if (isModelNotFoundError(err)) {
          console.error(
            `[GeminiRetry${options.label ? `:${options.label}` : ''}] Model "${activeModel}" zwrócił 404 NOT_FOUND.${
              hasNextModel ? ` Przełączam na fallback "${modelQueue[mIdx + 1]}".` : ''
            }`
          );
          if (hasNextModel) break;
          throw err;
        }

        if (attempt >= maxRetries || !isRetryableGeminiError(err)) {
          if (hasNextModel && isRetryableGeminiError(err)) {
            console.warn(
              `[GeminiRetry${options.label ? `:${options.label}` : ''}] Model "${activeModel}" wyczerpał próby (${getErrorStatus(err) || 'ERR'}). Przełączam na fallback "${modelQueue[mIdx + 1]}".`
            );
            break;
          }
          throw err;
        }

        const expDelay = baseDelayMs * Math.pow(2, attempt);
        const jitter = Math.floor(Math.random() * 450);
        const waitMs = expDelay + jitter;
        console.warn(
          `[GeminiRetry${options.label ? `:${options.label}` : ''}] Model "${activeModel}" attempt ${attempt + 1}/${maxRetries} failed (${getErrorStatus(err) || (err as Error)?.message || err}). Retrying in ${waitMs}ms...`
        );
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }
    }
  }

  throw lastError;
}
