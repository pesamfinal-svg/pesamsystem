// src/lib/ai/gemini-retry.ts
//
// Wspólny helper dla wywołań Vertex AI / Gemini z obsługą ponowień (exponential backoff + jitter)
// przy błędach limitów RPM/TPM (429 RESOURCE_EXHAUSTED) oraz przejściowej niedostępności (503).

import type { GoogleGenAI } from '@google/genai';

export interface GeminiRetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  label?: string;
}

function isRetryableGeminiError(err: any): boolean {
  const status = err?.status ?? err?.code ?? err?.statusCode ?? err?.response?.status;
  if (status === 429 || status === 503 || status === 500 || status === 504) {
    return true;
  }
  const msg = String(err?.message || err || '').toUpperCase();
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
  const maxRetries = options.maxRetries ?? 4;
  const baseDelayMs = options.baseDelayMs ?? 2000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: any) {
      lastError = err;
      if (attempt >= maxRetries || !isRetryableGeminiError(err)) {
        throw err;
      }
      const expDelay = baseDelayMs * Math.pow(2, attempt); // 2s -> 4s -> 8s -> 16s
      const jitter = Math.floor(Math.random() * 500);
      const waitMs = expDelay + jitter;
      console.warn(
        `[GeminiRetry${options.label ? `:${options.label}` : ''}] Attempt ${attempt + 1}/${maxRetries} failed (${err?.status || err?.message || err}). Retrying in ${waitMs}ms...`
      );
      await new Promise(resolve => setTimeout(resolve, waitMs));
    }
  }

  throw lastError;
}
