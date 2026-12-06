// src/lib/biuro/ingestion/workers/site-repeater.agent.ts
//
// Warunkowy Agent Repeater lokalizacji (II przebieg).
// Uruchamiany WYŁĄCZNIE wtedy, gdy główny odczyt nie znalazł żadnego dopisku budowy (`target_site_hint`).
// Ignoruje tabele towarów i skupia się na komentarzach, uwagach, dopiskach ręcznych i pieczątkach.

import { GoogleGenAI, Type } from '@google/genai';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import type { SiteAliasRule, SiteRecord } from '@/lib/biuro/site-matcher';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export interface SiteRepeaterParams {
  buffer?: Buffer;
  mimeType?: string;
  extractedText?: string;
  documentNumber?: string | null;
  documentType?: string;
  activeSites: SiteRecord[];
  siteAliases?: SiteAliasRule[];
}

export interface SiteRepeaterResult {
  found: boolean;
  target_site_hint: string | null;
  evidence: string | null;
  confidence: number;
}

export class SiteRepeaterAgent {
  static async findSiteHint(params: SiteRepeaterParams): Promise<SiteRepeaterResult> {
    const {
      buffer,
      mimeType,
      extractedText,
      documentNumber,
      documentType,
      activeSites,
      siteAliases = [],
    } = params;

    if (!buffer && (!extractedText || !extractedText.trim())) {
      return { found: false, target_site_hint: null, evidence: null, confidence: 0 };
    }

    const sitesListText = activeSites.length > 0
      ? activeSites.map(s => (s.location ? `- ${s.name} (${s.location})` : `- ${s.name}`)).join('\n')
      : '- (brak aktywnych budów na liście)';

    const aliasesText = siteAliases.length > 0
      ? siteAliases.map(a => `- "${a.raw_hint}" -> ${a.target_site_name}`).join('\n')
      : '- (brak zapamiętanych aliasów)';

    const prompt = `Jesteś wyspecjalizowanym Agentem Repeater lokalizacji (II przebieg) w systemie budowlanym PESAM.
Główny odczyt dokumentu ${documentType || 'WZ/FV'} (${documentNumber || 'brak numeru'}) nie znalazł miejsca dostawy / budowy.
Twoim JEDYNYM zadaniem jest przeszukanie dokumentu pod kątem przeoczonej nazwy budowy, kodu lub dopisku miejsca dostawy.

LISTA AKTYWNYCH BUDÓW PESAM:
${sitesListText}

ZNANE ALIASOWE SKRÓTY BUDÓW:
${aliasesText}

INSTRUKCJE KRYTYCZNE:
1. CAŁKOWICIE ZIGNORUJ tabelę towarów, ilości, jednostki i ceny!
2. Skup się wyłącznie na:
   - polach: "Komentarz:", "Dodatkowy opis", "Treść informacji", "Uwagi:", "Opis:", "Budowa:", "Miejsce dostawy:", "Odbiorca / Adres dostawy",
   - odręcznych dopiskach długopisem (np. na górze, z boku, przy podpisie odbiorcy),
   - pieczątkach oraz krótkich kodach literowych/liczbowych pasujących do listy budów PESAM (np. "TC", "H400", "RYGLICE", "TUCHÓW", "MAGAZYN").
3. ZASADA ANTY-HALUCYNACYJNA: Jeśli na dokumencie naprawdę nie ma ŻADNEJ wzmianki o miejscu dostawy ani żadnego dopisku, zwróć found: false, target_site_hint: null, confidence: 0. NIE zgaduj budowy po samych materiałach!
4. Jeśli znajdziesz dopisek, zwróć dokładnie przepisany fragment w target_site_hint oraz krótkie uzasadnienie w evidence (np. "Pole Komentarz: TC" lub "Dopisek ręczny przy podpisie: na Magazyn").`;

    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{ text: prompt }];
    if (extractedText && extractedText.trim()) {
      parts.push({ text: `\nTEKST DOKUMENTU:\n---\n${extractedText.slice(0, 12000)}\n---` });
    } else if (buffer) {
      const effectiveMime =
        mimeType === 'application/pdf' || mimeType?.startsWith('image/')
          ? mimeType
          : 'application/pdf';
      parts.push({
        inlineData: {
          mimeType: effectiveMime,
          data: buffer.toString('base64'),
        },
      });
    }

    try {
      const response = await generateContentWithRetry(
        ai,
        {
          model: 'gemini-2.5-flash',
          contents: [{ role: 'user', parts }],
          config: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                found: { type: Type.BOOLEAN },
                target_site_hint: { type: Type.STRING, nullable: true },
                evidence: { type: Type.STRING, nullable: true },
                confidence: { type: Type.NUMBER, description: 'Pewność od 0 do 1 (np. 0.72)' },
              },
              required: ['found', 'confidence'],
            },
          },
        },
        { label: `SiteRepeaterAgent(${documentNumber || 'doc'})` }
      );

      const parsed = JSON.parse(response.text || '{}');
      const hint = typeof parsed.target_site_hint === 'string' ? parsed.target_site_hint.trim() : '';
      if (!parsed.found || !hint || hint.toUpperCase() === 'NIE PRZYPISANO') {
        return { found: false, target_site_hint: null, evidence: parsed.evidence || null, confidence: 0 };
      }

      const rawConf = typeof parsed.confidence === 'number' ? parsed.confidence : 0.7;
      const normalizedConf = rawConf > 1 ? Math.min(1, rawConf / 100) : Math.max(0, Math.min(1, rawConf));

      return {
        found: true,
        target_site_hint: hint,
        evidence: typeof parsed.evidence === 'string' ? parsed.evidence.trim() : null,
        confidence: normalizedConf,
      };
    } catch (err) {
      console.warn('[SiteRepeaterAgent] Błąd II przebiegu:', err);
      return { found: false, target_site_hint: null, evidence: null, confidence: 0 };
    }
  }
}
