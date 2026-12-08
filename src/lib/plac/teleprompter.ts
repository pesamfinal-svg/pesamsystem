export type TeleprompterCardId = 'VENDOR' | 'ITEMS' | 'REPAIR_OR_NOTE';

export interface TeleprompterSegment {
  cardId: TeleprompterCardId;
  cardIndex: number;
  label: string;
  startSec: number;
  endSec: number | null;
}

const VALID_CARD_IDS = new Set<TeleprompterCardId>(['VENDOR', 'ITEMS', 'REPAIR_OR_NOTE']);

export function parseTeleprompterSegments(raw: unknown): TeleprompterSegment[] {
  let arr: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      arr = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(arr)) return [];

  const result: TeleprompterSegment[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawCardId = String(obj.cardId || '').toUpperCase() as TeleprompterCardId;
    const cardId: TeleprompterCardId = VALID_CARD_IDS.has(rawCardId) ? rawCardId : 'ITEMS';
    const cardIndex =
      typeof obj.cardIndex === 'number' && Number.isFinite(obj.cardIndex)
        ? Math.max(0, Math.floor(obj.cardIndex))
        : result.length;
    const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : cardId;
    const startSec =
      typeof obj.startSec === 'number' && Number.isFinite(obj.startSec) && obj.startSec >= 0
        ? Math.round(obj.startSec * 10) / 10
        : 0;
    const endSec =
      typeof obj.endSec === 'number' && Number.isFinite(obj.endSec) && obj.endSec >= startSec
        ? Math.round(obj.endSec * 10) / 10
        : null;

    result.push({
      cardId,
      cardIndex,
      label,
      startSec,
      endSec,
    });
  }

  return result.sort((a, b) => a.startSec - b.startSec);
}

export function finalizeTeleprompterSegments(
  segments: TeleprompterSegment[],
  totalDurationSec: number
): TeleprompterSegment[] {
  if (!segments || segments.length === 0) return [];
  const safeDuration =
    typeof totalDurationSec === 'number' && Number.isFinite(totalDurationSec) && totalDurationSec >= 0
      ? Math.round(totalDurationSec * 10) / 10
      : 0;

  return segments.map((seg, idx) => {
    const nextSeg = segments[idx + 1];
    const fallbackEnd = nextSeg ? nextSeg.startSec : Math.max(seg.startSec, safeDuration);
    const endSec = seg.endSec !== null ? Math.max(seg.startSec, seg.endSec) : fallbackEnd;
    return {
      ...seg,
      endSec,
    };
  });
}

export function formatTeleprompterSegmentsForPrompt(segments: TeleprompterSegment[]): string {
  if (!segments || segments.length === 0) return '';
  const lines = segments.map(seg => {
    const endPart = seg.endSec !== null ? `${seg.endSec}s` : 'koniec';
    return `- [${seg.startSec}s–${endPart}] Karta ${seg.cardIndex + 1} (${seg.label})`;
  });
  return `Znaczniki czasu kart telepromptera w nagraniu (wykorzystaj je do przypisania fragmentów wypowiedzi do sklepu, pozycji i ewentualnej naprawy/uwagi):\n${lines.join('\n')}`;
}
