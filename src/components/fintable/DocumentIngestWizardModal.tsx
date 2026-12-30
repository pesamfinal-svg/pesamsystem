'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  FileJson,
  Loader2,
  Mail,
  PenLine,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { getTemplateSchemaVersion } from '@/lib/fintable/incomingRouter';
import { normalizeSiteText } from '@/lib/fintable/siteMatcher';
import type {
  ConstructionSite,
  ContractorTemplate,
  DocumentType,
  IncomingDocumentRecord,
} from '@/lib/fintable/types';

export type IngestWizardSignatureChoice = 'SEND_TO_MANAGER' | 'PAPER_SIGNED' | 'NOT_REQUIRED';
export type IngestWizardTemplateAction = 'APPROVE_ACTIVE' | 'SEND_TO_ACCOUNTING' | 'KEEP_DRAFT';

const NOT_REQUIRED_REASONS = [
  'Dokument rozliczony umową / rezerwacją',
  'Faktura KSeF do podpisanych WZ',
  'Media / abonament / telekom',
  'Opłata bankowa / stały koszt biura',
  'Inny powód…',
];

const DOC_TYPE_OPTIONS: Array<{ value: DocumentType; label: string }> = [
  { value: 'FAKTURA_VAT', label: 'Faktura VAT' },
  { value: 'FAKTURA_ZALICZKOWA', label: 'Faktura zaliczkowa' },
  { value: 'WZ', label: 'WZ (wydanie zewnętrzne)' },
  { value: 'PROFORMA', label: 'Proforma' },
  { value: 'PARAGON', label: 'Paragon' },
  { value: 'KOREKTA', label: 'Korekta' },
  { value: 'RACHUNEK', label: 'Rachunek' },
  { value: 'INNY', label: 'Inny (np. Rezerwacja / Zamówienie)' },
];

export interface DocumentIngestWizardSession {
  documentRecord: IncomingDocumentRecord;
  template: ContractorTemplate | null;
  mathVerified: boolean;
  mathSummary: string;
  isFieldOnly: boolean;
  initialSiteId: string;
  needsSiteSelection: boolean;
  siteAliasHint?: {
    rawText: string;
    sourceLabel: string;
    aiSuggestedSiteId?: string;
    aiSuggestedSiteName?: string;
    isConflict: boolean;
  } | null;
  draftTemplateInfo?: {
    isAmbiguous: boolean;
    reason?: string;
  } | null;
  needsSignaturePolicy: boolean;
}

export interface DocumentIngestWizardResult {
  siteId: string;
  siteName: string;
  addSiteAliasText?: string;
  sendSiteAliasToMessenger?: boolean;
  templateAction?: IngestWizardTemplateAction;
  correctedDocumentType?: DocumentType;
  signatureDecision?: {
    decision: IngestWizardSignatureChoice;
    reason?: string;
    paperSignerName?: string;
    saveToTemplate: boolean;
    templateManagerSignature: 'REQUIRED' | 'NOT_REQUIRED';
  };
}

interface DocumentIngestWizardModalProps {
  session: DocumentIngestWizardSession | null;
  constructionSites: ConstructionSite[];
  canManageTemplates: boolean;
  saving?: boolean;
  onComplete: (result: DocumentIngestWizardResult) => Promise<void> | void;
  onClose: () => void;
}

type WizardStepId = 'SITE' | 'TEMPLATE' | 'SIGNATURE';

export function DocumentIngestWizardModal({
  session,
  constructionSites,
  canManageTemplates,
  saving = false,
  onComplete,
  onClose,
}: DocumentIngestWizardModalProps) {
  const steps = useMemo<WizardStepId[]>(() => {
    if (!session) return [];
    if (session.isFieldOnly) {
      return ['SITE'];
    }
    const list: WizardStepId[] = [];
    if (session.needsSiteSelection || session.siteAliasHint) {
      list.push('SITE');
    }
    if (session.draftTemplateInfo && session.template && canManageTemplates) {
      list.push('TEMPLATE');
    }
    if (session.needsSignaturePolicy) {
      list.push('SIGNATURE');
    }
    return list;
  }, [session, canManageTemplates]);

  const [stepIdx, setStepIdx] = useState(0);
  const [selectedSiteId, setSelectedSiteId] = useState<string>(session?.initialSiteId || '');
  const [addAliasChecked, setAddAliasChecked] = useState<boolean>(
    Boolean(session?.siteAliasHint && !session.siteAliasHint.isConflict && canManageTemplates)
  );
  const [sendAliasMessenger, setSendAliasMessenger] = useState<boolean>(
    Boolean(session?.siteAliasHint && !canManageTemplates)
  );

  const [templateAction, setTemplateAction] = useState<IngestWizardTemplateAction>(
    session?.mathVerified ? 'APPROVE_ACTIVE' : 'KEEP_DRAFT'
  );
  const [correctedDocType, setCorrectedDocType] = useState<DocumentType>(
    session?.template?.documentType || session?.documentRecord.dokument.typ || 'INNY'
  );

  const defaultSigChoice = useMemo<IngestWizardSignatureChoice>(() => {
    const docType = correctedDocType || session?.documentRecord.dokument.typ;
    if (docType === 'WZ' || docType === 'PARAGON') return 'SEND_TO_MANAGER';
    return 'SEND_TO_MANAGER';
  }, [correctedDocType, session?.documentRecord.dokument.typ]);

  const [sigChoice, setSigChoice] = useState<IngestWizardSignatureChoice>(defaultSigChoice);
  const [selectedReason, setSelectedReason] = useState<string>(NOT_REQUIRED_REASONS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [paperSignerName, setPaperSignerName] = useState<string>('');
  const [savePolicyToTemplate, setSavePolicyToTemplate] = useState<boolean>(true);
  const [paperDefaultTemplatePolicy, setPaperDefaultTemplatePolicy] = useState<
    'REQUIRED' | 'NOT_REQUIRED'
  >('REQUIRED');

  if (!session || steps.length === 0) return null;

  const safeStepIdx = Math.min(stepIdx, steps.length - 1);
  const currentStep = steps[safeStepIdx];
  const isLastStep = safeStepIdx === steps.length - 1;

  const rec = session.documentRecord;
  const tpl = session.template;
  const isDriverDoc = rec.polaDodatkowe?.zrodloTerenowe === 'DRIVER_APP';
  const selectedSite = constructionSites.find((s) => s.id === selectedSiteId) ?? null;
  const isAliasAlreadyKnownForSelectedSite = (() => {
    const raw = session.siteAliasHint?.rawText?.trim();
    if (!raw || !selectedSite) return false;
    const norm = normalizeSiteText(raw);
    if (!norm) return false;
    return [selectedSite.name, ...(selectedSite.aliases ?? [])]
      .map(normalizeSiteText)
      .includes(norm);
  })();
  const docNum = rec.dokument?.numer || rec.meta.documentId;
  const supplierName = rec.dostawca?.nazwa || 'Nieznany dostawca';
  const tplVersion = tpl ? getTemplateSchemaVersion(tpl) : 1;

  const effectiveReason =
    sigChoice === 'NOT_REQUIRED'
      ? selectedReason === 'Inny powód…'
        ? customReason.trim() || 'Inny powód'
        : selectedReason
      : undefined;

  const effectiveTemplatePolicy: 'REQUIRED' | 'NOT_REQUIRED' =
    sigChoice === 'NOT_REQUIRED'
      ? 'NOT_REQUIRED'
      : sigChoice === 'PAPER_SIGNED'
        ? paperDefaultTemplatePolicy
        : 'REQUIRED';

  const canAdvanceFromSite = Boolean(selectedSiteId);

  const stepLabel = (s: WizardStepId): string => {
    switch (s) {
      case 'SITE':
        return 'Budowa i alias';
      case 'TEMPLATE':
        return 'Wzorzec JSON';
      case 'SIGNATURE':
        return 'Podpis i reguła';
    }
  };

  const handleSubmit = async () => {
    if (!selectedSite && !session.isFieldOnly && steps.includes('SITE')) return;
    const finalSiteId = selectedSiteId || session.initialSiteId;
    const finalSiteObj = constructionSites.find((s) => s.id === finalSiteId);
    const finalSiteName =
      finalSiteObj?.name ||
      (typeof rec.polaDodatkowe?.przypisanaBudowa === 'string'
        ? rec.polaDodatkowe.przypisanaBudowa
        : '');

    const result: DocumentIngestWizardResult = {
      siteId: finalSiteId,
      siteName: finalSiteName,
      ...(session.siteAliasHint?.rawText &&
      !session.isFieldOnly &&
      !isAliasAlreadyKnownForSelectedSite
        ? {
            ...(canManageTemplates && addAliasChecked
              ? { addSiteAliasText: session.siteAliasHint.rawText }
              : {}),
            ...(!canManageTemplates && sendAliasMessenger
              ? { sendSiteAliasToMessenger: true }
              : {}),
          }
        : {}),
      ...(steps.includes('TEMPLATE')
        ? {
            templateAction,
            correctedDocumentType: correctedDocType,
          }
        : {}),
      ...(steps.includes('SIGNATURE')
        ? {
            signatureDecision: {
              decision: sigChoice,
              ...(effectiveReason ? { reason: effectiveReason } : {}),
              ...(sigChoice === 'PAPER_SIGNED' && paperSignerName.trim()
                ? { paperSignerName: paperSignerName.trim() }
                : {}),
              saveToTemplate: Boolean(savePolicyToTemplate && tpl?.id && !isDriverDoc),
              templateManagerSignature: effectiveTemplatePolicy,
            },
          }
        : {}),
    };

    await onComplete(result);
  };

  const handleNext = () => {
    if (currentStep === 'SITE' && !canAdvanceFromSite) return;
    if (isLastStep) {
      void handleSubmit();
    } else {
      setStepIdx((prev) => Math.min(prev + 1, steps.length - 1));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !session.needsSiteSelection) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <header className="px-5 py-3.5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-indigo-600 text-white shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">
                {session.isFieldOnly
                  ? 'Przypisz dokument do budowy'
                  : 'Kreator wprowadzenia dokumentu'}
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {supplierName} · <span className="font-mono">{docNum}</span>
                {steps.length > 1 ? ` · Krok ${safeStepIdx + 1} z ${steps.length}` : ''}
              </p>
            </div>
          </div>
          {!session.needsSiteSelection && (
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Zamknij (zapiszemy bez dodatkowych zmian)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </header>

        {/* Stepper pills */}
        {steps.length > 1 && (
          <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center gap-2 shrink-0 overflow-x-auto">
            {steps.map((st, idx) => {
              const active = idx === safeStepIdx;
              const done = idx < safeStepIdx;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={saving || (idx > safeStepIdx && currentStep === 'SITE' && !canAdvanceFromSite)}
                  onClick={() => setStepIdx(idx)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : done
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-white border border-slate-200 text-slate-500'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">
                    {done ? '✓' : idx + 1}
                  </span>
                  {stepLabel(st)}
                </button>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs flex-1">
          {/* Document compact summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold text-slate-900 truncate">{supplierName}</div>
              <div className="text-[11px] text-slate-500 font-mono">
                {docNum} · {rec.dokument?.dataWystawienia || 'brak daty'}
                {typeof rec.podsumowanie?.razemNetto === 'number'
                  ? ` · ${rec.podsumowanie.razemNetto.toLocaleString('pl-PL', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} zł netto`
                  : ''}
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                session.mathVerified
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {session.mathVerified ? 'SPÓJNY_MATEMATYCZNIE' : 'DO_WERYFIKACJI'}
            </span>
          </div>

          {/* STEP 1: SITE */}
          {currentStep === 'SITE' && (
            <div className="space-y-3.5">
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                <div>
                  <div className="font-extrabold text-slate-900 text-sm">
                    Do której budowy przypisać ten dokument?
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Każdy dokument w systemie musi przynależeć do konkretnej budowy.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Budowa (wymagane)
                </label>
                <select
                  value={selectedSiteId}
                  onChange={(e) => setSelectedSiteId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">— Wybierz budowę —</option>
                  {constructionSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {session.siteAliasHint &&
                !session.isFieldOnly &&
                !isAliasAlreadyKnownForSelectedSite && (
                <div
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    session.siteAliasHint.isConflict
                      ? 'border-rose-300 bg-rose-50/70 text-rose-950'
                      : 'border-amber-300 bg-amber-50/70 text-amber-950'
                  }`}
                >
                  <div className="flex items-start gap-2 text-[11px]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold">
                        {session.siteAliasHint.isConflict
                          ? `Wykryto konflikt nazwy budowy na dokumencie (${session.siteAliasHint.sourceLabel})`
                          : `Nowa fraza lokalizacji na dokumencie (${session.siteAliasHint.sourceLabel})`}
                      </div>
                      <p>
                        Odczytano frazę:{' '}
                        <strong className="font-mono">„{session.siteAliasHint.rawText}”</strong>
                        {session.siteAliasHint.aiSuggestedSiteName
                          ? ` (AI kojarzy ją z budową „${session.siteAliasHint.aiSuggestedSiteName}”)`
                          : ''}.
                      </p>
                    </div>
                  </div>

                  {session.siteAliasHint.isConflict &&
                    session.siteAliasHint.aiSuggestedSiteId &&
                    session.siteAliasHint.aiSuggestedSiteName &&
                    selectedSiteId !== session.siteAliasHint.aiSuggestedSiteId && (
                      <button
                        type="button"
                        onClick={() => setSelectedSiteId(session.siteAliasHint!.aiSuggestedSiteId!)}
                        className="px-2.5 py-1 rounded-lg border border-rose-300 bg-white hover:bg-rose-100 text-rose-900 text-[11px] font-bold cursor-pointer"
                      >
                        Przepisz na sugerowaną: „{session.siteAliasHint.aiSuggestedSiteName}”
                      </button>
                    )}

                  {canManageTemplates ? (
                    <label className="flex items-start gap-2 cursor-pointer text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={addAliasChecked}
                        onChange={(e) => setAddAliasChecked(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700"
                      />
                      <span>
                        Dopisz „{session.siteAliasHint.rawText}” jako nowy alias wybranej budowy (
                        {selectedSite?.name || 'wybierz wyżej'})
                      </span>
                    </label>
                  ) : (
                    <label className="flex items-start gap-2 cursor-pointer text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={sendAliasMessenger}
                        onChange={(e) => setSendAliasMessenger(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700"
                      />
                      <span>
                        Wyślij propozycję aliasu „{session.siteAliasHint.rawText}” na OS Messenger do
                        Księgowości
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 2: TEMPLATE */}
          {currentStep === 'TEMPLATE' && tpl && (
            <div className="space-y-3.5">
              <div className="flex items-start gap-2.5">
                <FileJson className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                <div>
                  <div className="font-extrabold text-slate-900 text-sm">
                    {session.draftTemplateInfo?.isAmbiguous
                      ? 'Kolizja aktywnych wzorców dostawcy'
                      : `Nowy wzorzec JSON: v${tplVersion} (DRAFT)`}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {session.draftTemplateInfo?.reason ||
                      'Sprawdź typ dokumentu i zatwierdź wzorzec, aby odblokować szybką ścieżkę odczytu.'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2.5 text-[11px]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-500 block">Nazwa wzorca:</span>
                    <strong className="text-slate-900">{tpl.templateName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Rozpoznany NIP:</span>
                    <strong className="font-mono text-slate-900">{tpl.contractorNip || '—'}</strong>
                  </div>
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">
                    Typ dokumentu we wzorcu (możesz skorygować przed zatwierdzeniem):
                  </label>
                  <select
                    value={correctedDocType}
                    onChange={(e) => setCorrectedDocType(e.target.value as DocumentType)}
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    {DOC_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">
                    Rozpoznane kolumny ({tpl.columns.filter((c) => c.columnSource !== 'VIRTUAL').length}):
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {tpl.columns
                      .filter((c) => c.columnSource !== 'VIRTUAL')
                      .slice(0, 10)
                      .map((c, i) => (
                        <span
                          key={`${c.sourceHeader}-${i}`}
                          className="px-2 py-0.5 rounded bg-white border border-indigo-100 text-[10px] font-mono text-slate-700"
                        >
                          {c.sourceHeader}
                        </span>
                      ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setTemplateAction('APPROVE_ACTIVE')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                    templateAction === 'APPROVE_ACTIVE'
                      ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-400'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-extrabold text-slate-900">
                      Zatwierdź wzorzec jako ACTIVE
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Kolejne dokumenty tego dostawcy i typu przejdą szybką ścieżką odczytu.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTemplateAction('SEND_TO_ACCOUNTING')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                    templateAction === 'SEND_TO_ACCOUNTING'
                      ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-400'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <Send className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-extrabold text-slate-900">
                      Wyślij do Księgowej (OS Messenger)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Wzorzec pozostaje jako DRAFT, a Księgowość dostanie wiadomość do akceptacji.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTemplateAction('KEEP_DRAFT')}
                  className={`w-full text-left px-3 py-2 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                    templateAction === 'KEEP_DRAFT'
                      ? 'border-slate-600 bg-slate-100 ring-1 ring-slate-500'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <FileJson className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900">Zostaw tymczasowo jako DRAFT</div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: SIGNATURE */}
          {currentStep === 'SIGNATURE' && (
            <div className="space-y-3.5">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                <div>
                  <div className="font-extrabold text-slate-900 text-sm">
                    Czy ten wzorzec wymaga podpisu kierownika budowy?
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Zdecyduj dla bieżącego dokumentu oraz dopisz regułę do JSON-a wzorca{' '}
                    <strong>{tpl?.templateName || supplierName}</strong>.
                  </p>
                </div>
              </div>

              {isDriverDoc && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900 font-semibold">
                  Dokument pochodzi z dostawy kierowcy (Android) — opcja „Nie wymaga podpisu” jest
                  zablokowana.
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setSigChoice('SEND_TO_MANAGER')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                    sigChoice === 'SEND_TO_MANAGER'
                      ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-400'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <Mail className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-extrabold text-slate-900">
                      Wyślij do podpisu kierownika
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Dokument trafi do kolejki kierownika budowy (WWW i Android).
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSigChoice('PAPER_SIGNED')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                    sigChoice === 'PAPER_SIGNED'
                      ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-400'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <PenLine className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-extrabold text-slate-900">
                      Ma już podpis kierownika na papierze
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Zapiszemy potwierdzenie podpisu z papieru dla tego dokumentu.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isDriverDoc}
                  onClick={() => setSigChoice('NOT_REQUIRED')}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-start gap-2.5 ${
                    isDriverDoc
                      ? 'opacity-45 cursor-not-allowed border-slate-200 bg-slate-50'
                      : sigChoice === 'NOT_REQUIRED'
                        ? 'border-slate-700 bg-slate-100 ring-1 ring-slate-600 cursor-pointer'
                        : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                  }`}
                >
                  <Ban className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-extrabold text-slate-900">
                      Nie wymaga podpisu kierownika
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Np. faktura KSeF do podpisanych WZ, rezerwacja, media lub opłata stała.
                    </div>
                  </div>
                </button>
              </div>

              {sigChoice === 'PAPER_SIGNED' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Kto podpisał na papierze (opcjonalnie)
                  </label>
                  <input
                    type="text"
                    value={paperSignerName}
                    onChange={(e) => setPaperSignerName(e.target.value)}
                    placeholder={
                      rec.obiegPodpisow?.przypisanyKierownikBudowy || 'Np. Jan Kowalski'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>
              )}

              {sigChoice === 'NOT_REQUIRED' && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-700">Powód</label>
                  <select
                    value={selectedReason}
                    onChange={(e) => setSelectedReason(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
                  >
                    {NOT_REQUIRED_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  {selectedReason === 'Inny powód…' && (
                    <input
                      type="text"
                      value={customReason}
                      onChange={(e) => setCustomReason(e.target.value)}
                      placeholder="Wpisz krótki powód…"
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  )}
                </div>
              )}

              {tpl?.id && !isDriverDoc && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2.5">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savePolicyToTemplate}
                      onChange={(e) => setSavePolicyToTemplate(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700"
                    />
                    <span className="text-[11px] text-slate-800">
                      <strong>
                        Dopisz regułę podpisu do JSON-a wzorca ({supplierName} ·{' '}
                        {correctedDocType})
                      </strong>{' '}
                      — kolejne dokumenty i nowe wersje tego wzorca zastosują ją automatycznie.
                    </span>
                  </label>

                  {savePolicyToTemplate && sigChoice === 'PAPER_SIGNED' && (
                    <div className="pl-6 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-900">
                        Domyślna reguła dla kolejnych dokumentów wg tego wzorca:
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setPaperDefaultTemplatePolicy('REQUIRED')}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            paperDefaultTemplatePolicy === 'REQUIRED'
                              ? 'bg-amber-100 border-amber-500 text-amber-950'
                              : 'bg-white border-slate-300 text-slate-600'
                          }`}
                        >
                          Wymagaj podpisu (REQUIRED)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaperDefaultTemplatePolicy('NOT_REQUIRED')}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            paperDefaultTemplatePolicy === 'NOT_REQUIRED'
                              ? 'bg-slate-800 border-slate-800 text-white'
                              : 'bg-white border-slate-300 text-slate-600'
                          }`}
                        >
                          Nie wymagaj podpisu (NOT_REQUIRED)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {safeStepIdx > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                ← Wstecz
              </button>
            )}
            {!session.needsSiteSelection && (
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer"
              >
                Później
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={saving || (currentStep === 'SITE' && !canAdvanceFromSite)}
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {!isLastStep
              ? 'Dalej →'
              : session.isFieldOnly
                ? 'Zapisz na budowie'
                : 'Zapisz wszystko i zakończ'}
          </button>
        </footer>
      </div>
    </div>
  );
}
