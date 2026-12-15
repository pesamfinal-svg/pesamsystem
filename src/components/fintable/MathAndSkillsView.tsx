'use client';
import React from 'react';
import { Calculator, Layers, ShieldCheck, Wrench } from 'lucide-react';
import { MATH_AUDIT_SKILLS_CATALOG } from '@/lib/fintable/mathAuditSkills';

const MATH_INVARIANTS = [
  {
    docType: 'Wydanie WZ (wycenione) / Faktura VAT (Netto)',
    mode: 'NETTO_DRIVEN',
    lineEquation: 'Wartość_netto_i = round2(Ilość_i × Cena_netto_i × (1 - Rabat_i / 100))',
    verticalEquation: 'Razem_Netto = Σ Wartość_netto_i · VAT_stawki = round2(Σ Netto_stawki × Stawka) · Brutto = Netto + VAT',
    notes: 'Obsługuje jednostki zbiorcze (np. S100), wiele stawek VAT (23%, 8%, 5%, 0%, zw) oraz oba tryby zaokrąglenia VAT (zbiorczo wg stawek Art. 106e lub od pozycji).',
  },
  {
    docType: 'Paragon Fiskalny / Faktura Detaliczna (Brutto)',
    mode: 'BRUTTO_DRIVEN',
    lineEquation: 'Wartość_brutto_i = round2(Ilość_i × Cena_brutto_i × (1 - Rabat_i / 100))',
    verticalEquation: 'VAT_stawki = round2(Brutto_stawki × Stawka / (1 + Stawka)) · Netto_stawki = Brutto_stawki - VAT_stawki',
    notes: 'Wylicza podatek VAT metodą „w stu” w dokładnej arytmetyce dziesiętnej big.js (bez błędów zmiennoprzecinkowych IEEE 754).',
  },
  {
    docType: 'Faktura Korygująca (Korekta)',
    mode: 'NETTO_DRIVEN / BRUTTO_DRIVEN',
    lineEquation: 'ΔWartość_i = round2(ΔIlość_i × Cena_i) (dopuszczalne wartości ujemne)',
    verticalEquation: 'Razem_Korekta_Brutto = Razem_Korekta_Netto + Razem_Korekta_VAT',
    notes: 'Sprawdza spójność algebraiczną ze znakami ujemnymi przy zwrotach towaru oraz korektach cen.',
  },
  {
    docType: 'Dokument Magazynowy WZ (Ilościowy)',
    mode: 'QUANTITY_ONLY',
    lineEquation: 'Ilość_i ≠ 0 ∧ Nazwa_i ≠ ∅ ∧ Jednostka_i ≠ ∅',
    verticalEquation: 'Brak sum walutowych — weryfikowana jest kompletność pozycji i jednostek',
    notes: 'Gdy dokument magazynowy nie zawiera cen, predykat sprawdza integralność ilościową.',
  },
];

const AGENT_SKILLS = [
  {
    skill: 'document-triage',
    model: 'gemini-3.5-flash-lite',
    tool: 'detect_document_metadata',
    purpose: 'Ekspresowa i najtańsza kosztowo klasyfikacja typu dokumentu (WZ, Faktura VAT, Paragon, Korekta), wykrycie NIP sprzedawcy oraz podstawy liczenia (Netto vs Brutto).',
  },
  {
    skill: 'contractor-memory',
    model: 'gemini-4-hydrogen + gemini-embedding-2',
    tool: 'lookup_contractor_template',
    purpose: 'Wyszukuje zapisany wzorzec JSON tabeli dla danego kontrahenta po NIP lub semantycznym podobieństwie nagłówków kolumn.',
  },
  {
    skill: 'table-extraction',
    model: 'gemini-3.5-flash-lite / gemini-4-hydrogen',
    tool: 'parse_polish_numbers_and_units / extract_virtual_cost_table',
    purpose: 'Odczytuje wyłącznie wydrukowane kolumny skanu zgodnie z mapą wzorca (bez liczenia w głowie); kolumny wirtualne materializuje następnie deterministycznie kod JS.',
  },
  {
    skill: 'audit-skill-selection',
    model: 'gemini-4-hydrogen (pierwszy skan)',
    tool: 'propose_calculation_pattern',
    purpose: 'Wybiera z katalogu przetestowanych funkcji audytowych zestaw testów (auditSkillIds) dopasowany do ERP dostawcy oraz mapuje kolumny wydruku i kolumny wirtualne.',
  },
  {
    skill: 'math-audit',
    model: 'Deterministyczny silnik big.js',
    tool: 'verify_document_math',
    purpose: 'Wykonuje 100% wybranych skilli audytowych dla kontrahenta w arytmetyce groszowej (Half-Up) — oblanie choć jednego testu oznacza BŁĄD_DO_WERYFIKACJI.',
  },
  {
    skill: 'template-synthesis',
    model: 'Silnik Zod + Reguły Kontrahenta',
    tool: 'synthesize_contractor_json_pattern',
    purpose: 'Zapisuje w JSON-ie kolumny PRINTED/VIRTUAL, aktywną listę auditSkillIds oraz wzory kolumn wirtualnych dla szybkich przyszłych skanów Flashem.',
  },
];

export function MathAndSkillsView() {
  return (
    <div className="space-y-6">
      {/* Universal Math Predicate Section */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
          <Calculator className="w-4 h-4 text-blue-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Uniwersalna funkcja matematycznej prawdziwości dokumentu (big.js)
          </h2>
        </div>

        <div className="p-4 text-xs text-slate-700 border-b border-slate-200 bg-slate-50 leading-relaxed space-y-1.5">
          <div>
            Predykat <span className="font-mono font-semibold text-slate-900">verifyDocumentMath(doc, template)</span> wymaga{' '}
            <span className="font-semibold text-slate-900">100% zaliczonych testów</span> (nigdy „3 z 4”): dokument otrzymuje status{' '}
            <span className="font-mono font-semibold text-emerald-700">SPÓJNY_MATEMATYCZNIE</span> wyłącznie wtedy, gdy wszystkie obowiązkowe twarde niezmienniki (
            <span className="font-mono">Netto_i + VAT_i == Brutto_i</span>,{' '}
            <span className="font-mono">ΣNetto == Razem_Netto</span>,{' '}
            <span className="font-mono">ΣVAT == Razem_VAT</span>,{' '}
            <span className="font-mono">ΣBrutto == Razem_Brutto</span>,{' '}
            <span className="font-mono">Razem_Netto + Razem_VAT == Razem_Brutto</span>) oraz wszystkie wybrane dla kontrahenta skille cenowe przechodzą bezbłędnie.
          </div>
          <div>
            Dla dostawców drukujących jednocześnie zaokrąglone ceny netto i brutto (<span className="font-mono">LINE_VAT_ROUNDED_UNIT_GROSS_PAIR</span>) silnik uruchamia test przyczyny:{' '}
            <span className="font-mono">round2(Netto_i / Ilość_i) == round2(round2(Brutto_i / Ilość_i) / (1 + Stawka))</span> oraz dokładną granicę algebraiczną{' '}
            <span className="font-mono">|ΔVAT| ≤ 0,005 × (1 + Stawka) × |Ilość_i| + 0,005</span>.
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {MATH_INVARIANTS.map((item) => (
            <div key={item.docType} className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
              <div className="lg:col-span-3">
                <div className="font-semibold text-slate-900">{item.docType}</div>
                <div className="font-mono text-blue-700 mt-0.5">{item.mode}</div>
              </div>
              <div className="lg:col-span-5 space-y-1.5 font-mono text-[11px]">
                <div className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-slate-800">
                  {item.lineEquation}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-slate-800">
                  {item.verticalEquation}
                </div>
              </div>
              <div className="lg:col-span-4 text-slate-600 leading-relaxed">{item.notes}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Deterministic Math Audit Skills Catalog */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Katalog deterministycznych funkcji audytowych ({MATH_AUDIT_SKILLS_CATALOG.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Wybierane przez pierwszy skaner AI i zapisywane w JSON-ie kontrahenta (wymagane 100% PASS)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-medium">Identyfikator funkcji</th>
                <th className="py-2.5 px-3 font-medium">Zakres</th>
                <th className="py-2.5 px-4 font-medium">Wzór (big.js)</th>
                <th className="py-2.5 px-4 font-medium">Kiedy stosowana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {MATH_AUDIT_SKILLS_CATALOG.map((skill) => (
                <tr key={skill.id}>
                  <td className="py-2.5 px-4 align-top">
                    <div className="font-mono font-semibold text-slate-900 text-[11px]">{skill.id}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{skill.toleranceRule}</div>
                  </td>
                  <td className="py-2.5 px-3 align-top font-mono text-[11px] text-slate-600 whitespace-nowrap">
                    {skill.scope}
                  </td>
                  <td className="py-2.5 px-4 align-top font-mono text-[11px] text-slate-800">
                    {skill.formula}
                  </td>
                  <td className="py-2.5 px-4 align-top text-slate-600 leading-relaxed">
                    {skill.whenToUse}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Agent Skills & Tools Catalog */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Skille, narzędzia (Function Calling) i dobór modeli AI pod kątem kosztów
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>Wykonywane bezpiecznie po stronie serwera</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-medium">Skill agenta</th>
                <th className="py-2.5 px-4 font-medium">Model / Silnik</th>
                <th className="py-2.5 px-4 font-medium">Narzędzie (Tool)</th>
                <th className="py-2.5 px-4 font-medium">Rola w procesie ekstrakcji i audytu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {AGENT_SKILLS.map((row) => (
                <tr key={row.skill}>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {row.skill}
                  </td>
                  <td className="py-3 px-4 font-mono text-blue-700 whitespace-nowrap">
                    {row.model}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700">{row.tool}</td>
                  <td className="py-3 px-4 text-slate-600 leading-relaxed">{row.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
          <Layers className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <p>
            Architektura dwuetapowa minimalizuje koszty API: lekki model <span className="font-mono text-slate-800">gemini-3.5-flash-lite</span> wykonuje wstępny triage dokumentu, a główny model multimodalny <span className="font-mono text-slate-800">gemini-4-hydrogen</span> z niskim poziomem myślenia (ThinkingLevel.LOW) uruchamia pętlę narzędziową i weryfikuje liczby przy użyciu deterministycznej biblioteki <span className="font-mono text-slate-800">big.js</span> oraz schematów <span className="font-mono text-slate-800">zod</span>.
          </p>
        </div>
      </section>
    </div>
  );
}
