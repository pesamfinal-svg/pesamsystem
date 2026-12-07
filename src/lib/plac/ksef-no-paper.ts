import type { ParsedItem } from '@/components/plac/meldunek/types';

const KNOWN_UNITS = new Set([
  'szt', 'szt.', 'op', 'opak', 'opak.', 'kg', 'g', 'l', 'ml',
  'm', 'mb', 'm2', 'mkw', 'm3', 'rol', 'rol.', 'par', 'pacz', 'pal', 'kpl', 'godz', 'h',
]);

function cleanUnit(raw: string): string {
  return raw.toLowerCase().replace(/\.$/, '');
}

export function parseQuickItemInput(rawInput: string): ParsedItem[] {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return [];

  const chunks = trimmed
    .split(/[,;\n]+/)
    .map(c => c.trim())
    .filter(Boolean);

  const items: ParsedItem[] = [];

  for (const chunk of chunks) {
    const prefixMatch = chunk.match(/^(\d+(?:[.,]\d+)?)\s+([a-ząćęłńóśźż0-9.]+)\s+(.+)$/i);
    if (prefixMatch) {
      const qty = Number(prefixMatch[1].replace(',', '.'));
      const maybeUnit = cleanUnit(prefixMatch[2]);
      if (Number.isFinite(qty) && qty > 0 && KNOWN_UNITS.has(prefixMatch[2].toLowerCase())) {
        items.push({ name: prefixMatch[3].trim(), quantity: qty, unit: maybeUnit });
        continue;
      }
      if (Number.isFinite(qty) && qty > 0) {
        items.push({ name: `${prefixMatch[2]} ${prefixMatch[3]}`.trim(), quantity: qty, unit: null });
        continue;
      }
    }

    const shortPrefixMatch = chunk.match(/^(\d+(?:[.,]\d+)?)\s+([^\d\s].+)$/);
    if (shortPrefixMatch) {
      const qty = Number(shortPrefixMatch[1].replace(',', '.'));
      if (Number.isFinite(qty) && qty > 0) {
        items.push({ name: shortPrefixMatch[2].trim(), quantity: qty, unit: null });
        continue;
      }
    }

    const suffixUnitMatch = chunk.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*([a-ząćęłńóśźż0-9.]+)?$/i);
    if (suffixUnitMatch) {
      const baseName = suffixUnitMatch[1].trim();
      const qty = Number(suffixUnitMatch[2].replace(',', '.'));
      const rawUnit = suffixUnitMatch[3] ? cleanUnit(suffixUnitMatch[3]) : null;
      if (
        baseName.length >= 2 &&
        Number.isFinite(qty) &&
        qty > 0 &&
        (!suffixUnitMatch[3] || KNOWN_UNITS.has(suffixUnitMatch[3].toLowerCase()))
      ) {
        items.push({ name: baseName, quantity: qty, unit: rawUnit });
        continue;
      }
    }

    items.push({ name: chunk, quantity: null, unit: null });
  }

  return items;
}

export interface KsefNoPaperDraftValidation {
  valid: boolean;
  errors: string[];
  effectiveItems: ParsedItem[];
}

export function validateKsefNoPaperDraft(params: {
  siteId: string;
  vendorHint: string;
  items: ParsedItem[];
  draftItemText?: string;
}): KsefNoPaperDraftValidation {
  const errors: string[] = [];
  if (!params.siteId || !params.siteId.trim()) {
    errors.push('Wybierz budowę.');
  }
  if (!params.vendorHint || !params.vendorHint.trim()) {
    errors.push('Podaj nazwę sklepu lub hurtowni.');
  }

  const pendingParsed = params.draftItemText ? parseQuickItemInput(params.draftItemText) : [];
  const effectiveItems = [...(params.items || []), ...pendingParsed].filter(
    it => it && it.name && it.name.trim().length >= 2
  );

  if (effectiveItems.length === 0) {
    errors.push('Podaj minimum jedną kupioną pozycję (np. „5 wiader” lub „wkręty”), żeby system spiął zakup z KSeF.');
  }

  return { valid: errors.length === 0, errors, effectiveItems };
}

export function buildKsefNoPaperRawText(params: {
  siteName: string;
  vendorHint: string;
  items: ParsedItem[];
  extraNote?: string;
}): string {
  const itemsLabel = params.items
    .map(it => {
      if (typeof it.quantity === 'number' && Number.isFinite(it.quantity)) {
        return it.unit ? `${it.quantity} ${it.unit} ${it.name}` : `${it.quantity} ${it.name}`;
      }
      return it.name;
    })
    .join(', ');

  const base = `${params.vendorHint.trim()}, budowa ${params.siteName.trim()}, faktura na KSeF (bez wydruku): ${itemsLabel}`;
  const note = (params.extraNote || '').trim();
  return note ? `${base} • ${note}` : base;
}
