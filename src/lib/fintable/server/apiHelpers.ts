export function formatGeminiErrorMessage(error: unknown, fallback: string): string {
  const rawMessage = error instanceof Error ? error.message : fallback;
  if (rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')) {
    return 'Usługa modelu AI jest chwilowo przeciążona (503). Spróbuj ponownie za kilka sekund.';
  }
  if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return 'Przekroczono limit zapytań API Gemini (429). Spróbuj ponownie za chwilę.';
  }
  return rawMessage;
}
