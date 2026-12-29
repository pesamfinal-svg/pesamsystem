'use client';
import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { drawerLabelPl } from '@/lib/fintable/gatekeeperEngine';
import type {
  DocumentGatekeeperClassification,
  GatekeeperDecisionRequiredPayload,
  GatekeeperDrawer,
  GatekeeperResolutionOverride,
} from '@/lib/fintable/types';

interface GatekeeperConfidenceModalProps {
  documentNumber: string;
  classification: DocumentGatekeeperClassification;
  onClose: () => void;
}

export function GatekeeperConfidenceModal({
  documentNumber,
  classification,
  onClose,
}: GatekeeperConfidenceModalProps) {
  const isHigh = classification.confidence >= 80;
  const decidedLabel =
    classification.decidedBy === 'HUMAN_NEW_CATEGORY'
      ? 'Nowa kategoria dodana przez operatora'
      : classification.decidedBy === 'HUMAN_CONFIRMED'
        ? 'Potwierdzono ręcznie przez operatora'
        : 'Automatycznie (Bramkarz Wejściowy Krok 0)';

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 truncate">
              Decyzja Bramkarza · {documentNumber}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Actual document title -> Arrow -> Assigned Category */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Rzeczywista nazwa z dokumentu
            </div>
            <div className="text-sm font-bold text-slate-900 mt-0.5 break-words">
              {classification.rawTitleFromDoc}
            </div>
          </div>

          <div className="flex flex-col items-center gap-0.5 text-indigo-600">
            <ArrowDown className="w-5 h-5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Przypisano do kategorii
            </span>
          </div>

          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              isHigh
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-amber-300 bg-amber-50/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  {classification.categoryLabel}
                </div>
                <div className="text-[11px] font-medium text-slate-700">
                  {drawerLabelPl(classification.drawer)}
                  {classification.mappedSystemDocType
                    ? ` · typ bazowy: ${classification.mappedSystemDocType}`
                    : classification.mappedContextDocType
                      ? ` · typ kontraktowy: ${classification.mappedContextDocType}`
                      : ''}
                </div>
              </div>
              <div
                className={`px-2.5 py-1 rounded-full font-mono text-sm font-extrabold ${
                  isHigh
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-500 text-white'
                }`}
              >
                {classification.confidence}%
              </div>
            </div>

            <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
              <div
                className={`h-full rounded-full ${isHigh ? 'bg-emerald-600' : 'bg-amber-500'}`}
                style={{ width: `${Math.max(4, Math.min(100, classification.confidence))}%` }}
              />
            </div>

            <div className="text-xs text-slate-800 leading-relaxed">
              <span className="font-semibold">Uzasadnienie AI: </span>
              {classification.rationalePl}
            </div>
          </div>

          {classification.secondaryAssignment && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs space-y-1">
              <div className="font-bold text-indigo-950">
                + Drugie przypisanie (niekosztowe): {classification.secondaryAssignment.categoryLabel} (
                {classification.secondaryAssignment.confidence}%)
              </div>
              <div className="text-[11px] text-indigo-900">
                {drawerLabelPl(classification.secondaryAssignment.drawer)} —{' '}
                {classification.secondaryAssignment.rationalePl}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
            <span>{decidedLabel}</span>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white cursor-pointer"
            >
              Zamknij
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface GatekeeperDecisionModalProps {
  payload: GatekeeperDecisionRequiredPayload;
  getAuthToken?: () => Promise<string | null>;
  onConfirm: (override: GatekeeperResolutionOverride) => void;
  onCancel: () => void;
}

export function GatekeeperDecisionModal({
  payload,
  getAuthToken,
  onConfirm,
  onCancel,
}: GatekeeperDecisionModalProps) {
  const [mode, setMode] = useState<'CONFIRM' | 'NEW_CATEGORY'>('CONFIRM');
  const [primaryId, setPrimaryId] = useState(payload.primaryMatch.categoryId);
  const [includeSecondary, setIncludeSecondary] = useState(Boolean(payload.secondaryMatch));
  const [secondaryId, setSecondaryId] = useState(payload.secondaryMatch?.categoryId || '');

  const [newLabel, setNewLabel] = useState(
    payload.lowConfidenceProposal?.proposedLabel || payload.rawTitleFromDoc
  );
  const [newDrawer, setNewDrawer] = useState<GatekeeperDrawer>(
    payload.lowConfidenceProposal?.proposedDrawer || payload.primaryMatch.drawer
  );
  const [newPrompt, setNewPrompt] = useState(
    payload.lowConfidenceProposal?.proposedShortPrompt || payload.primaryMatch.rationalePl
  );
  const [creating, setCreating] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const selectedPrimaryCat = payload.categoriesSnapshot.find((c) => c.id === primaryId);
  const secondaryCandidates = payload.categoriesSnapshot.filter(
    (c) =>
      c.drawer !== selectedPrimaryCat?.drawer &&
      c.drawer !== 'DRAWER_1_SETTLEMENT_COST'
  );

  const handleConfirmExisting = () => {
    onConfirm({
      primaryCategoryId: primaryId,
      secondaryCategoryId: includeSecondary && secondaryId ? secondaryId : null,
      decidedBy: 'HUMAN_CONFIRMED',
      rawTitleFromDoc: payload.rawTitleFromDoc,
      confidence: 100,
    });
  };

  const handleCreateAndContinue = async () => {
    if (!newLabel.trim() || !newPrompt.trim()) {
      setErrMsg('Podaj nazwę kategorii i krótki opis.');
      return;
    }
    setCreating(true);
    setErrMsg(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/gatekeepers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'COMPILE_AND_SAVE',
          label: newLabel.trim(),
          shortUserPrompt: newPrompt.trim(),
          drawer: newDrawer,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        category?: { id: string; label: string };
        error?: string;
      };
      if (!res.ok || !json.success || !json.category) {
        throw new Error(json.error || 'Nie udało się zapisać nowej kategorii.');
      }
      onConfirm({
        primaryCategoryId: json.category.id,
        secondaryCategoryId: includeSecondary && secondaryId ? secondaryId : null,
        decidedBy: 'HUMAN_NEW_CATEGORY',
        rawTitleFromDoc: payload.rawTitleFromDoc,
        rationalePl: `Utworzono nową kategorię „${json.category.label}” (Seria 4 + Google Search).`,
        confidence: 100,
      });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Błąd zapisu kategorii.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 ${
            payload.reason === 'DUAL_DRAWER_PROPOSAL'
              ? 'bg-indigo-50 border-indigo-200'
              : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {payload.reason === 'DUAL_DRAWER_PROPOSAL' ? (
              <CheckCircle2 className="w-5 h-5 text-indigo-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">
                {payload.reason === 'DUAL_DRAWER_PROPOSAL'
                  ? 'Bramkarz wykrył dokument pasujący do 2 szuflad'
                  : `Bramkarz: niska pewność (${payload.primaryMatch.confidence}%)`}
              </h3>
              <p className="text-[11px] text-slate-600 truncate">
                {payload.rawTitleFromDoc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-md text-slate-500 hover:bg-white/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('CONFIRM')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                mode === 'CONFIRM' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Wybierz / zaakceptuj kategorię
            </button>
            <button
              type="button"
              onClick={() => setMode('NEW_CATEGORY')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                mode === 'NEW_CATEGORY' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Dopisz jako nową kategorię
            </button>
          </div>

          {errMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {errMsg}
            </div>
          )}

          {mode === 'CONFIRM' ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-600">
                  Sugestia AI: <strong className="text-slate-900">{payload.primaryMatch.categoryLabel}</strong> (
                  {payload.primaryMatch.confidence}%) — {payload.primaryMatch.rationalePl}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-800">Główna kategoria dokumentu</span>
                <select
                  value={primaryId}
                  onChange={(e) => setPrimaryId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {payload.categoriesSnapshot.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} — {drawerLabelPl(c.drawer)}
                    </option>
                  ))}
                </select>
              </label>

              {secondaryCandidates.length > 0 && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
                  <label className="flex items-center gap-2 font-semibold text-indigo-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSecondary}
                      onChange={(e) => {
                        setIncludeSecondary(e.target.checked);
                        if (e.target.checked && !secondaryId) {
                          setSecondaryId(secondaryCandidates[0].id);
                        }
                      }}
                      className="rounded border-slate-300 accent-indigo-600"
                    />
                    Przypisz równolegle do drugiej szuflady (niekosztowo — bez dublowania kwot)
                  </label>
                  {includeSecondary && (
                    <select
                      value={secondaryId}
                      onChange={(e) => setSecondaryId(e.target.value)}
                      className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                    >
                      {secondaryCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label} — {drawerLabelPl(c.drawer)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  onClick={handleConfirmExisting}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white cursor-pointer"
                >
                  Zatwierdź i kontynuuj odczyt
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-800">Nazwa nowej kategorii</span>
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-800">Szuflada docelowa (sugestia AI)</span>
                <select
                  value={newDrawer}
                  onChange={(e) => setNewDrawer(e.target.value as GatekeeperDrawer)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="DRAWER_1_SETTLEMENT_COST">
                    {drawerLabelPl('DRAWER_1_SETTLEMENT_COST')}
                  </option>
                  <option value="DRAWER_2_CONTRACTS_PROTOCOLS">
                    {drawerLabelPl('DRAWER_2_CONTRACTS_PROTOCOLS')}
                  </option>
                  <option value="DRAWER_3_SITE_KNOWLEDGE">
                    {drawerLabelPl('DRAWER_3_SITE_KNOWLEDGE')}
                  </option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-800">Krótki opis dla AI (Seria 4 + Google Search)</span>
                <textarea
                  rows={2}
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateAndContinue()}
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {creating ? 'Kompilacja i zapis...' : 'Utwórz kategorię i kontynuuj'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
