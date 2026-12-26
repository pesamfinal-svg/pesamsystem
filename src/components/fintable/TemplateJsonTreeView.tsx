'use client';
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { MATH_AUDIT_SKILLS_BY_ID } from '@/lib/fintable/mathAuditSkills';
import { buildCategorizedTemplateTree } from '@/lib/fintable/templateSynthesizer';
import type { ContractorTemplate } from '@/lib/fintable/types';

interface TemplateJsonTreeViewProps {
  template: ContractorTemplate;
}

type BranchKey =
  | 'dostawca'
  | 'dokument'
  | 'tabela'
  | 'kolumnyWydruku'
  | 'kolumnyWirtualne'
  | 'podsumowanie'
  | 'matematyka'
  | 'polaDodatkoweLupaAi';

const ALL_BRANCH_KEYS: BranchKey[] = [
  'dostawca',
  'dokument',
  'tabela',
  'kolumnyWydruku',
  'kolumnyWirtualne',
  'podsumowanie',
  'matematyka',
  'polaDodatkoweLupaAi',
];

function LeafRow({
  jsonKey,
  label,
  value,
  monoValue = false,
}: {
  jsonKey: string;
  label: string;
  value: React.ReactNode;
  monoValue?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 py-1.5 px-3 text-xs border-t border-slate-100 first:border-t-0">
      <div className="sm:col-span-4 flex flex-col">
        <span className="font-mono text-[11px] text-slate-500">{jsonKey}</span>
        <span className="text-[11px] text-slate-600">{label}</span>
      </div>
      <div
        className={`sm:col-span-8 text-slate-900 break-words ${
          monoValue ? 'font-mono text-[11px]' : ''
        }`}
      >
        {value}
      </div>
    </div>
  );
}

export function TemplateJsonTreeView({ template }: TemplateJsonTreeViewProps) {
  const tree = useMemo(() => buildCategorizedTemplateTree(template), [template]);

  const [openBranches, setOpenBranches] = useState<Record<BranchKey, boolean>>({
    dostawca: true,
    dokument: true,
    tabela: true,
    kolumnyWydruku: true,
    kolumnyWirtualne: true,
    podsumowanie: false,
    matematyka: false,
    polaDodatkoweLupaAi: true,
  });

  const toggle = (key: BranchKey) =>
    setOpenBranches((prev) => ({ ...prev, [key]: !prev[key] }));

  const setAll = (open: boolean) => {
    const next = {} as Record<BranchKey, boolean>;
    for (const k of ALL_BRANCH_KEYS) next[k] = open;
    setOpenBranches(next);
  };

  const renderBranchHeader = (
    key: BranchKey,
    jsonKey: string,
    title: string,
    summary: string,
    nested = false
  ) => {
    const isOpen = openBranches[key];
    return (
      <button
        type="button"
        onClick={() => toggle(key)}
        className={`w-full flex items-center justify-between gap-2 text-left transition-colors ${
          nested
            ? 'px-3 py-2 bg-slate-50/70 hover:bg-slate-100/70 border-t border-slate-200'
            : 'px-3 py-2 bg-slate-50 hover:bg-slate-100/80'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          )}
          <span className="font-mono text-xs font-semibold text-blue-700 shrink-0">
            {jsonKey}
          </span>
          <span className="text-xs font-medium text-slate-800 truncate">{title}</span>
        </div>
        <span className="text-[11px] font-mono text-slate-500 shrink-0">{summary}</span>
      </button>
    );
  };

  return (
    <div className="space-y-2.5" data-testid="template-json-tree">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="font-mono">
          id: <span className="text-slate-800 font-medium">{tree.id}</span>
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAll(true)}
            className="text-blue-700 hover:underline font-medium"
          >
            Rozwiń drzewo
          </button>
          <span className="text-slate-300">·</span>
          <button
            type="button"
            onClick={() => setAll(false)}
            className="text-slate-600 hover:underline font-medium"
          >
            Zwiń wszystko
          </button>
        </div>
      </div>

      {/* 1. DOSTAWCA */}
      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        {renderBranchHeader(
          'dostawca',
          'dostawca',
          'Identyfikacja dostawcy',
          `NIP: ${tree.dostawca.nip}`
        )}
        {openBranches.dostawca && (
          <div className="border-t border-slate-200">
            <LeafRow jsonKey="dostawca.nazwa" label="Nazwa firmy" value={tree.dostawca.nazwa} />
            <LeafRow jsonKey="dostawca.nip" label="Numer NIP" value={tree.dostawca.nip} monoValue />
            <LeafRow
              jsonKey="dostawca.systemErp"
              label="Wykryty system ERP"
              value={tree.dostawca.systemErp}
            />
          </div>
        )}
      </div>

      {/* 2. DOKUMENT */}
      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        {renderBranchHeader(
          'dokument',
          'dokument',
          'Typ, klasyfikacja i wersjonowanie dokumentu',
          `${tree.dokument.typ} · v${tree.dokument.wersjonowanie.wersjaSchematu} · ${
            tree.dokument.wersjonowanie.statusCykluZycia === 'ACTIVE'
              ? 'Aktywny'
              : tree.dokument.wersjonowanie.statusCykluZycia === 'DRAFT'
                ? 'Roboczy'
                : 'Archiwalny'
          }`
        )}
        {openBranches.dokument && (
          <div className="border-t border-slate-200">
            <LeafRow jsonKey="dokument.typ" label="Typ dokumentu" value={tree.dokument.typ} monoValue />
            <LeafRow jsonKey="dokument.podtyp" label="Podtyp / nazwa formularza" value={tree.dokument.podtyp} />
            <LeafRow jsonKey="dokument.waluta" label="Domyślna waluta" value={tree.dokument.waluta} monoValue />
            <LeafRow
              jsonKey="dokument.wersjonowanie"
              label="Wersja i cykl życia"
              value={`v${tree.dokument.wersjonowanie.wersjaSchematu} · ${tree.dokument.wersjonowanie.statusCykluZycia} · zweryfikowano na ${tree.dokument.wersjonowanie.liczbaZweryfikowanychDokumentow} dok.${tree.dokument.wersjonowanie.zatwierdzonyPrzezCzlowieka ? ' · zatwierdzony ręcznie' : ''}${tree.dokument.wersjonowanie.zastapionyPrzezWersje ? ` · zastąpiony przez v${tree.dokument.wersjonowanie.zastapionyPrzezWersje}` : ''}`}
              monoValue
            />
            {tree.dokument.wersjonowanie.wzorceTytulu.length > 0 && (
              <LeafRow
                jsonKey="dokument.wersjonowanie.wzorceTytulu"
                label="Sygnatura tytułu (Levenshtein)"
                value={tree.dokument.wersjonowanie.wzorceTytulu.join(' · ')}
                monoValue
              />
            )}
            {tree.dokument.wersjonowanie.prefiksyNumerow.length > 0 && (
              <LeafRow
                jsonKey="dokument.wersjonowanie.prefiksyNumerow"
                label="Prefiksy numerów (mapa OCR)"
                value={tree.dokument.wersjonowanie.prefiksyNumerow.join(', ')}
                monoValue
              />
            )}
            <LeafRow
              jsonKey="dokument.wersjonowanie.odciskKolumn"
              label="Odcisk układu kolumn (detekcja driftu)"
              value={tree.dokument.wersjonowanie.odciskKolumn}
              monoValue
            />
            {(() => {
              const sigPolicy =
                template.signaturePolicy ??
                template.extractionRules?.versioning?.signaturePolicy ??
                null;
              const statusText =
                sigPolicy?.managerSignature === 'NOT_REQUIRED'
                  ? 'Niewymagany (auto-akceptacja bez podpisu kierownika)'
                  : sigPolicy?.managerSignature === 'REQUIRED'
                    ? 'Wymagany podpis kierownika budowy'
                    : 'Nieustalona (czeka na decyzję przy wgraniu)';
              const detailParts = sigPolicy
                ? [
                    sigPolicy.reason ? `Powód: ${sigPolicy.reason}` : null,
                    sigPolicy.decidedByName ? `Ustalił(a): ${sigPolicy.decidedByName}` : null,
                    sigPolicy.decidedAtIso ? sigPolicy.decidedAtIso.slice(0, 10) : null,
                    `v${sigPolicy.decidedOnVersion}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : null;
              return (
                <LeafRow
                  jsonKey="dokument.politykaPodpisu"
                  label="Wymóg podpisu kierownika"
                  value={
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          sigPolicy?.managerSignature === 'NOT_REQUIRED'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : sigPolicy?.managerSignature === 'REQUIRED'
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {statusText}
                      </span>
                      {detailParts && (
                        <span className="text-[11px] text-slate-500">{detailParts}</span>
                      )}
                    </div>
                  }
                />
              );
            })()}
            {tree.dokument.cechyRozpoznawcze.length > 0 && (
              <LeafRow
                jsonKey="dokument.cechyRozpoznawcze"
                label="Stałe cechy formularza"
                value={tree.dokument.cechyRozpoznawcze.join(' · ')}
              />
            )}
            {tree.dokument.znaczenieKsiegowe && (
              <LeafRow
                jsonKey="dokument.znaczenieKsiegowe"
                label="Znaczenie księgowe"
                value={tree.dokument.znaczenieKsiegowe}
              />
            )}
          </div>
        )}
      </div>

      {/* 3. TABELA I KOLUMNY */}
      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        {renderBranchHeader(
          'tabela',
          'tabela',
          'Struktura tabeli i mapowanie kolumn',
          `${tree.tabela.liczbaKolumnNaWydruku} wydruk + ${tree.tabela.liczbaKolumnWirtualnych} wirtualnych`
        )}
        {openBranches.tabela && (
          <div className="border-t border-slate-200">
            <LeafRow
              jsonKey="tabela.liczbaKolumnNaWydruku"
              label="Liczba kolumn na dokumencie"
              value={String(tree.tabela.liczbaKolumnNaWydruku)}
              monoValue
            />
            <LeafRow
              jsonKey="tabela.liczbaKolumnWirtualnych"
              label="Liczba kolumn wirtualnych (wyliczanych w JS)"
              value={String(tree.tabela.liczbaKolumnWirtualnych)}
              monoValue
            />
            <LeafRow
              jsonKey="tabela.kotwicaStartu"
              label="Nagłówek startowy tabeli"
              value={tree.tabela.kotwicaStartu}
              monoValue
            />
            <LeafRow
              jsonKey="tabela.kotwicaKonca"
              label="Kotwica końca tabeli"
              value={tree.tabela.kotwicaKonca}
              monoValue
            />
            <LeafRow
              jsonKey="tabela.jednostkiMiary"
              label="Jednostki miary i mnożniki"
              value={Object.entries(tree.tabela.jednostkiMiary)
                .map(([u, m]) => `${u} (×${m})`)
                .join(', ')}
              monoValue
            />

            {/* Nested branch: kolumnyWydruku */}
            <div>
              {renderBranchHeader(
                'kolumnyWydruku',
                'tabela.kolumnyWydruku',
                'Kolumny z wydruku -> przypisane kategorie',
                `${tree.tabela.kolumnyWydruku.length} kolumn`,
                true
              )}
              {openBranches.kolumnyWydruku && (
                <div className="border-t border-slate-200 divide-y divide-slate-100">
                  {tree.tabela.kolumnyWydruku.map((col) => (
                    <div
                      key={`${col.pozycja}-${col.nazwaNaDokumencie}`}
                      className="px-4 py-2 text-xs bg-white space-y-0.5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="font-mono text-[11px] text-slate-400">
                            #{col.pozycja}
                          </span>
                          <span className="font-semibold text-slate-900">
                            „{col.nazwaNaDokumencie}”
                          </span>
                          <span className="text-slate-400">→</span>
                          <span className="font-medium text-slate-800">
                            {col.etykietaKategorii}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-blue-700">
                          {col.przypisanePole} · {col.typDanych}
                          {col.wymagana ? ' · wymagana' : ''}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 pl-5">{col.regulaOdczytu}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Nested branch: kolumnyWirtualne */}
            <div>
              {renderBranchHeader(
                'kolumnyWirtualne',
                'tabela.kolumnyWirtualne',
                'Kolumny wirtualne (wyliczane przez JS, Flash ich nie liczy)',
                `${tree.tabela.kolumnyWirtualne.length} kolumn`,
                true
              )}
              {openBranches.kolumnyWirtualne && (
                <div className="border-t border-slate-200 divide-y divide-slate-100">
                  {tree.tabela.kolumnyWirtualne.length === 0 ? (
                    <div className="px-4 py-2 text-xs text-slate-500">
                      Brak kolumn wirtualnych — wszystkie wymagane kolumny są wydrukowane na dokumencie.
                    </div>
                  ) : (
                    tree.tabela.kolumnyWirtualne.map((col, idx) => (
                      <div
                        key={`${col.przypisanePole}-${idx}`}
                        className="px-4 py-2 text-xs bg-slate-50/50 space-y-0.5"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="font-mono text-[11px] text-slate-500">fx</span>
                            <span className="font-semibold text-slate-900">{col.nazwa}</span>
                            <span className="text-slate-400">→</span>
                            <span className="font-medium text-slate-800">
                              {col.etykietaKategorii}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-blue-700">
                            {col.przypisanePole} · {col.typDanych}
                          </span>
                        </div>
                        {col.wzorWyliczenia && (
                          <div className="font-mono text-[11px] text-slate-700 pl-5">
                            wzór: {col.wzorWyliczenia}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 pl-5">{col.regula}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. PODSUMOWANIE */}
      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        {renderBranchHeader(
          'podsumowanie',
          'podsumowanie',
          'Podsumowanie i rabaty',
          `rabaty: ${tree.podsumowanie.obslugaRabatow}`
        )}
        {openBranches.podsumowanie && (
          <div className="border-t border-slate-200">
            <LeafRow
              jsonKey="podsumowanie.gdzieSzukacSum"
              label="Instrukcja odczytu sum"
              value={tree.podsumowanie.gdzieSzukacSum || 'Brak dodatkowej instrukcji'}
            />
            <LeafRow
              jsonKey="podsumowanie.slowaKluczowe"
              label="Słowa kluczowe podsumowania"
              value={tree.podsumowanie.slowaKluczowe.join(', ')}
              monoValue
            />
            <LeafRow
              jsonKey="podsumowanie.obslugaRabatow"
              label="Tryb obsługi rabatów"
              value={tree.podsumowanie.obslugaRabatow}
              monoValue
            />
          </div>
        )}
      </div>

      {/* 5. MATEMATYKA */}
      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        {renderBranchHeader(
          'matematyka',
          'matematyka',
          'Reguły matematyczne i skille (100% PASS)',
          `${tree.matematyka.trybLiczenia} · ${tree.matematyka.wymaganeSkilleAudytu100Proc.length} skilli`
        )}
        {openBranches.matematyka && (
          <div className="border-t border-slate-200">
            <LeafRow
              jsonKey="matematyka.trybLiczenia"
              label="Tryb liczenia"
              value={`${tree.matematyka.trybLiczenia} · VAT: ${tree.matematyka.agregacjaVat} · ${tree.matematyka.politykaZaokraglen}`}
              monoValue
            />
            <LeafRow
              jsonKey="matematyka.wymaganeSkilleAudytu100Proc"
              label="Aktywne skille audytu (100% PASS)"
              value={
                <div className="space-y-1">
                  {tree.matematyka.wymaganeSkilleAudytu100Proc.map((skillId) => {
                    const def = MATH_AUDIT_SKILLS_BY_ID[skillId];
                    return (
                      <div key={skillId} className="text-[11px]">
                        <span className="font-mono font-medium text-slate-900">{skillId}</span>
                        {def && <span className="text-slate-500"> — {def.name}</span>}
                      </div>
                    );
                  })}
                </div>
              }
            />
            {tree.matematyka.wzoryPozycji.length > 0 && (
              <LeafRow
                jsonKey="matematyka.wzoryPozycji"
                label="Wzory dla pozycji"
                value={
                  <div className="space-y-1 font-mono text-[11px]">
                    {tree.matematyka.wzoryPozycji.map((f, idx) => (
                      <div key={`${f.targetField}-${idx}`}>
                        <span className="text-blue-700">{f.targetField}</span> = {f.expression}
                      </div>
                    ))}
                  </div>
                }
              />
            )}
            {tree.matematyka.wzoryPodsumowania.length > 0 && (
              <LeafRow
                jsonKey="matematyka.wzoryPodsumowania"
                label="Wzory podsumowania"
                value={
                  <div className="space-y-1 font-mono text-[11px]">
                    {tree.matematyka.wzoryPodsumowania.map((f, idx) => (
                      <div key={`${f.targetField}-${idx}`}>
                        <span className="text-blue-700">{f.targetField}</span> = {f.expression}
                      </div>
                    ))}
                  </div>
                }
              />
            )}
            {tree.matematyka.wyjasnienieAi && (
              <LeafRow
                jsonKey="matematyka.wyjasnienieAi"
                label="Opis logiki ERP"
                value={tree.matematyka.wyjasnienieAi}
              />
            )}
          </div>
        )}
      </div>

      {/* 6. POLA DODATKOWE / LUPA AI */}
      <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
        {renderBranchHeader(
          'polaDodatkoweLupaAi',
          'polaDodatkoweLupaAi',
          'Dodatkowe pola (Lupa AI / lokalizacja budowy)',
          `${tree.polaDodatkoweLupaAi.length} reguł`
        )}
        {openBranches.polaDodatkoweLupaAi && (
          <div className="border-t border-slate-200">
            {tree.polaDodatkoweLupaAi.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-500">
                Brak zapisanych dodatkowych reguł Lupy AI. Jeśli wskażesz na dokumencie np. pole budowy lub podpis, reguła pojawi się w tej gałęzi.
              </div>
            ) : (
              tree.polaDodatkoweLupaAi.map((rule) => (
                <LeafRow
                  key={rule.klucz}
                  jsonKey={`polaDodatkoweLupaAi.${rule.klucz}`}
                  label={`${rule.etykieta} (${rule.typDanych})`}
                  value={
                    <div>
                      <div>{rule.instrukcjaOdczytu}</div>
                      {rule.obszarNaSkanie && (
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          obszar: {JSON.stringify(rule.obszarNaSkanie)}
                        </div>
                      )}
                    </div>
                  }
                />
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
