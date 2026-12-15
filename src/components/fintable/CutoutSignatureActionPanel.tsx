'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  Loader2,
  PenTool,
  RefreshCw,
  Scissors,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  buildSignatureVectorFromDataUrl,
  DEFAULT_MIN_AREA_FRAC,
  matchReferenceAgainstCandidateVector,
  type BuiltSignatureVector,
  type SignatureAlignmentMetrics,
} from '@/lib/fintable/signatureEngine';
import { DEFAULT_SIGNATURE_POLICY } from '@/lib/fintable/osCapabilityManual';
import {
  buildNextEmployeeSignatureVersion,
  classifySignatureScore,
} from '@/lib/fintable/osDesktopEngine';
import type {
  EmployeeProfile,
  EmployeeSignatureReference,
  OperatorRole,
  PhysicalSignatureVerification,
  SignaturePolicyConfig,
  VisualCropRegion,
} from '@/lib/fintable/types';

interface CutoutSignatureActionPanelProps {
  documentId: string;
  documentNumber: string;
  activeRegion: VisualCropRegion;
  cropDataUrl: string;
  employees: EmployeeProfile[];
  existingVerification?: PhysicalSignatureVerification;
  signaturePolicy?: SignaturePolicyConfig;
  canApproveSignatures?: boolean;
  activeOperatorName?: string;
  onAddEmployee?: (
    employee: Omit<EmployeeProfile, 'id' | 'signatureReferences' | 'createdAtIso'>
  ) => EmployeeProfile;
  onAddSignatureToEmployee?: (employeeId: string, ref: EmployeeSignatureReference) => void;
  onVerifyPhysicalSignature?: (
    documentId: string,
    verification: PhysicalSignatureVerification
  ) => void;
  onNotify?: (message: string) => void;
}

interface RankedSignatureMatch {
  employee: EmployeeProfile;
  reference: EmployeeSignatureReference;
  metrics: SignatureAlignmentMetrics;
}

const ROLE_OPTIONS: { value: OperatorRole; label: string }[] = [
  { value: 'KIEROWNIK', label: 'Kierownik budowy' },
  { value: 'PRACOWNIK', label: 'Pracownik / Odbiorca' },
  { value: 'ZAOPATRZENIE', label: 'Zaopatrzenie / Magazyn' },
  { value: 'BIURO', label: 'Biuro / Rozliczenia' },
  { value: 'SZEF', label: 'Szef / Właściciel' },
];

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function slugifyName(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'podpis'
  );
}

function scoreClassification(
  score: number,
  policy: SignaturePolicyConfig
): { label: string; colorClass: string; zone: 'AUTO_MATCHED' | 'NEEDS_APPROVAL' | 'LOW_MATCH' } {
  const res = classifySignatureScore(score, policy);
  if (res.zone === 'AUTO_MATCHED') {
    return { label: res.label, colorClass: 'text-emerald-700', zone: res.zone };
  }
  if (res.zone === 'NEEDS_APPROVAL') {
    return { label: res.label, colorClass: 'text-amber-700', zone: res.zone };
  }
  return { label: res.label, colorClass: 'text-slate-500', zone: res.zone };
}

export const CutoutSignatureActionPanel: React.FC<CutoutSignatureActionPanelProps> = ({
  documentId,
  documentNumber,
  activeRegion,
  cropDataUrl,
  employees,
  existingVerification,
  signaturePolicy = DEFAULT_SIGNATURE_POLICY,
  canApproveSignatures = true,
  activeOperatorName,
  onAddEmployee,
  onAddSignatureToEmployee,
  onVerifyPhysicalSignature,
  onNotify,
}) => {
  const totalSavedReferences = useMemo(
    () => employees.reduce((sum, emp) => sum + emp.signatureReferences.length, 0),
    [employees]
  );

  // Smart auto-mode: if 0 patterns exist, go straight to 1-step enrollment; otherwise auto-match immediately
  const [viewMode, setViewMode] = useState<'match' | 'save'>(() =>
    totalSavedReferences > 0 ? 'match' : 'save'
  );

  const [trimTopPercent, setTrimTopPercent] = useState<number>(0);
  const [minAreaPercent, setMinAreaPercent] = useState<number>(
    Number((DEFAULT_MIN_AREA_FRAC * 100).toFixed(2))
  );
  const [showAdvancedTuning, setShowAdvancedTuning] = useState(false);

  const [vectorData, setVectorData] = useState<BuiltSignatureVector | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Match state
  const [matches, setMatches] = useState<RankedSignatureMatch[]>([]);
  const [selectedMatchKey, setSelectedMatchKey] = useState<string | null>(null);

  // 1-step enrollment state (existing employee OR create new employee inline)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(employees[0]?.id ?? '');
  const [signatureLabel, setSignatureLabel] = useState<string>(
    `${activeRegion.label} (${documentNumber})`
  );
  const [createNewEmployee, setCreateNewEmployee] = useState<boolean>(employees.length === 0);
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpRole, setNewEmpRole] = useState<OperatorRole>('PRACOWNIK');
  const [newEmpPhone, setNewEmpPhone] = useState('');
  const [alsoMarkVerified, setAlsoMarkVerified] = useState(true);

  useEffect(() => {
    setSignatureLabel(`${activeRegion.label} (${documentNumber})`);
  }, [activeRegion.id, activeRegion.label, documentNumber]);

  useEffect(() => {
    if (!selectedEmployeeId && employees.length > 0) {
      setSelectedEmployeeId(employees[0].id);
    }
  }, [employees, selectedEmployeeId]);

  // If DB becomes empty, always land on enrollment (never show a dead-end empty-state warning)
  useEffect(() => {
    if (totalSavedReferences === 0 && viewMode === 'match') {
      setViewMode('save');
    }
  }, [totalSavedReferences, viewMode]);

  const computeVectorAndMatches = useCallback(
    async (targetMode: 'match' | 'save', trimPct: number, areaPct: number) => {
      setIsProcessing(true);
      setErrorMsg(null);
      try {
        const vec = await buildSignatureVectorFromDataUrl(cropDataUrl, {
          trimTopFraction: trimPct / 100,
          minAreaFrac: areaPct / 100,
        });
        setVectorData(vec);

        if (vec.points.length < 12) {
          setErrorMsg(
            'Wykryto zbyt mało atramentu. Zmniejsz przycięcie góry lub filtr kropek w opcji Maska.'
          );
          setMatches([]);
          return;
        }

        if (targetMode === 'match' && totalSavedReferences > 0) {
          const allMatches: RankedSignatureMatch[] = [];
          for (const emp of employees) {
            for (const ref of emp.signatureReferences) {
              if (!ref.points || ref.points.length < 8) continue;
              const metrics = matchReferenceAgainstCandidateVector(
                { svgPath: ref.svgPath, points: ref.points },
                vec
              );
              allMatches.push({ employee: emp, reference: ref, metrics });
            }
          }
          allMatches.sort((a, b) => b.metrics.score - a.metrics.score);
          setMatches(allMatches);
          if (allMatches.length > 0) {
            setSelectedMatchKey(`${allMatches[0].employee.id}::${allMatches[0].reference.id}`);
          } else {
            setSelectedMatchKey(null);
          }
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Nie udało się zwektoryzować wycinka podpisu.'
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [cropDataUrl, employees, totalSavedReferences]
  );

  useEffect(() => {
    void computeVectorAndMatches(viewMode, trimTopPercent, minAreaPercent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, cropDataUrl, totalSavedReferences]);

  const handleSaveSignatureReference = () => {
    if (!vectorData || vectorData.points.length < 10 || !onAddSignatureToEmployee) return;

    let targetEmpId = selectedEmployeeId;
    let targetEmpName = employees.find((e) => e.id === targetEmpId)?.name ?? '';
    let targetEmpPhone = employees.find((e) => e.id === targetEmpId)?.phone;

    if (createNewEmployee) {
      const cleanName = newEmpName.trim();
      if (!cleanName) {
        setErrorMsg('Podaj imię i nazwisko nowego pracownika.');
        return;
      }
      if (!onAddEmployee) return;
      const created = onAddEmployee({
        name: cleanName,
        role: newEmpRole,
        ...(newEmpPhone.trim() ? { phone: newEmpPhone.trim() } : {}),
      });
      targetEmpId = created.id;
      targetEmpName = created.name;
      targetEmpPhone = created.phone;
      setSelectedEmployeeId(created.id);
      setCreateNewEmployee(false);
      setNewEmpName('');
      setNewEmpPhone('');
    }

    if (!targetEmpId) {
      setErrorMsg('Wybierz pracownika lub wpisz nowego.');
      return;
    }

    const existingEmp = employees.find((e) => e.id === targetEmpId);
    const nextVersionRef = existingEmp
      ? buildNextEmployeeSignatureVersion({
          employee: existingEmp,
          width: vectorData.width,
          height: vectorData.height,
          svgPath: vectorData.svgPath,
          points: vectorData.points,
          documentNumber,
          label: signatureLabel.trim() || undefined,
          approvedByName: activeOperatorName,
        })
      : {
          id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: signatureLabel.trim() || `v1 Oryginał (${documentNumber})`,
          width: vectorData.width,
          height: vectorData.height,
          svgPath: vectorData.svgPath,
          points: vectorData.points,
          sourceDocumentNumber: documentNumber,
          versionNumber: 1,
          isOriginal: true,
          ...(activeOperatorName
            ? { approvedByName: activeOperatorName, approvedAtIso: new Date().toISOString() }
            : {}),
          createdAtIso: new Date().toISOString(),
        };

    onAddSignatureToEmployee(targetEmpId, nextVersionRef);

    if (alsoMarkVerified && onVerifyPhysicalSignature) {
      const now = new Date().toISOString();
      onVerifyPhysicalSignature(documentId, {
        status: 'DOPASOWANO_DO_PRACOWNIKA',
        pracownikId: targetEmpId,
        pracownikNazwa: targetEmpName,
        ...(targetEmpPhone ? { pracownikTelefon: targetEmpPhone } : {}),
        wzorzecId: nextVersionRef.id,
        wzorzecWersja: nextVersionRef.versionNumber ?? 1,
        wzorzecEtykieta: nextVersionRef.label,
        score: 1,
        skala: 1,
        obrotStopnie: 0,
        bladSredniPx: 0,
        bladProcentRozmiaru: 0,
        wycinekEtykieta: activeRegion.label,
        wycinekBbox: activeRegion.bbox,
        zweryfikowanoIso: now,
        ...(activeOperatorName ? { zatwierdzilNazwa: activeOperatorName, zatwierdzonoIso: now } : {}),
        candidateSvgPath: vectorData.svgPath,
        candidateWidth: vectorData.width,
        candidateHeight: vectorData.height,
        candidatePoints: vectorData.points,
      });
    }

    setErrorMsg(null);
    setViewMode('match');
    onNotify?.(
      `Zapisano wzór v${nextVersionRef.versionNumber ?? 1} SVG dla: ${targetEmpName}${
        alsoMarkVerified ? ' i przypisano podpis do JSON dokumentu.' : '.'
      }`
    );
  };

  const handleConfirmMatchOnDocument = (
    item: RankedSignatureMatch,
    mode: 'APPROVE_AND_SAVE_VERSION' | 'APPROVE_ONLY' | 'SEND_TO_REVIEW'
  ) => {
    if (!onVerifyPhysicalSignature || !vectorData) return;
    const now = new Date().toISOString();
    let savedVersionNum = item.reference.versionNumber ?? 1;

    if (
      mode === 'APPROVE_AND_SAVE_VERSION' &&
      onAddSignatureToEmployee &&
      canApproveSignatures
    ) {
      const newVersionRef = buildNextEmployeeSignatureVersion({
        employee: item.employee,
        width: vectorData.width,
        height: vectorData.height,
        svgPath: vectorData.svgPath,
        points: vectorData.points,
        documentNumber,
        approvedByName: activeOperatorName,
        matchedFromScore: item.metrics.score,
      });
      savedVersionNum = newVersionRef.versionNumber ?? savedVersionNum + 1;
      onAddSignatureToEmployee(item.employee.id, newVersionRef);
    }

    const verification: PhysicalSignatureVerification = {
      status:
        mode === 'SEND_TO_REVIEW'
          ? 'OCZEKUJE_NA_ZATWIERDZENIE'
          : 'DOPASOWANO_DO_PRACOWNIKA',
      pracownikId: item.employee.id,
      pracownikNazwa: item.employee.name,
      ...(item.employee.phone ? { pracownikTelefon: item.employee.phone } : {}),
      wzorzecId: item.reference.id,
      wzorzecWersja: savedVersionNum,
      wzorzecEtykieta: item.reference.label,
      score: Number(item.metrics.score.toFixed(4)),
      skala: Number(item.metrics.scale.toFixed(3)),
      obrotStopnie: Number(item.metrics.angleDeg.toFixed(1)),
      bladSredniPx: Number(item.metrics.costPx.toFixed(2)),
      bladProcentRozmiaru: Number(item.metrics.errorPercent.toFixed(2)),
      wycinekEtykieta: activeRegion.label,
      wycinekBbox: activeRegion.bbox,
      zweryfikowanoIso: now,
      ...(mode !== 'SEND_TO_REVIEW' && activeOperatorName
        ? { zatwierdzilNazwa: activeOperatorName, zatwierdzonoIso: now }
        : {}),
      overlaySvg: item.metrics.overlaySvg,
      candidateSvgPath: vectorData.svgPath,
      candidateWidth: vectorData.width,
      candidateHeight: vectorData.height,
      candidatePoints: vectorData.points,
    };

    onVerifyPhysicalSignature(documentId, verification);
    onNotify?.(
      mode === 'SEND_TO_REVIEW'
        ? `Wysłano podpis (${item.employee.name}, score ${item.metrics.score.toFixed(2)}) do kolejki zatwierdzania Tak/Nie w QDŁATY OS.`
        : mode === 'APPROVE_AND_SAVE_VERSION'
          ? `Zatwierdzono podpis ${item.employee.name} (score ${item.metrics.score.toFixed(2)}) i dopisano jako wersję v${savedVersionNum}.`
          : `Potwierdzono podpis: ${item.employee.name} (score ${item.metrics.score.toFixed(2)}).`
    );
  };

  const handleDownloadReferenceFiles = (kind: 'svg' | 'json') => {
    if (!vectorData) return;
    const slug = slugifyName(signatureLabel || activeRegion.label);
    if (kind === 'svg') {
      downloadTextFile(`${slug}.svg`, vectorData.svgMarkup, 'image/svg+xml;charset=utf-8');
    } else {
      const refJson = {
        width: vectorData.width,
        height: vectorData.height,
        svg_path: vectorData.svgPath,
        points: vectorData.points,
      };
      downloadTextFile(
        `${slug}_ref.json`,
        JSON.stringify(refJson, null, 2),
        'application/json;charset=utf-8'
      );
    }
  };

  const activeMatch =
    matches.find((m) => `${m.employee.id}::${m.reference.id}` === selectedMatchKey) ??
    matches[0] ??
    null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden text-xs">
      {/* Flat header: clear title + single inline switch (no nested tab bars!) */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
        <div className="min-w-0">
          <div className="font-semibold text-slate-900 truncate">
            {viewMode === 'match' && totalSavedReferences > 0
              ? 'Rozpoznanie podpisu (SVG / ICP)'
              : 'Zapisz wzór podpisu pracownika'}
          </div>
          <div className="text-[11px] text-slate-500">
            0 zł AI · wzorów w bazie: <span className="font-mono tabular-nums">{totalSavedReferences}</span>
          </div>
        </div>

        {totalSavedReferences > 0 && (
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'match' ? 'save' : 'match'))}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            {viewMode === 'match' ? (
              <>
                <PenTool className="h-3 w-3" />
                Dodaj nowy wzór
              </>
            ) : (
              <>
                <UserCheck className="h-3 w-3" />
                Dopasuj ({totalSavedReferences})
              </>
            )}
          </button>
        )}
      </div>

      <div className="p-3 space-y-2.5">
        {/* Compact single-row ink-mask strip */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => {
              const nextTrim = trimTopPercent > 0 ? 0 : 24;
              setTrimTopPercent(nextTrim);
              void computeVectorAndMatches(viewMode, nextTrim, minAreaPercent);
            }}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              trimTopPercent > 0
                ? 'border-blue-300 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Odcina górny napis nad podpisem, np. 'Towar odebrał:'"
          >
            <Scissors className="h-3 w-3" />
            {trimTopPercent > 0 ? `Odcięto napis (${trimTopPercent}%)` : 'Odetnij napis nad podpisem'}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowAdvancedTuning((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                showAdvancedTuning
                  ? 'border-slate-400 bg-slate-100 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
              title="Ustawienia maski atramentu"
            >
              <SlidersHorizontal className="h-3 w-3" />
              Maska
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => void computeVectorAndMatches(viewMode, trimTopPercent, minAreaPercent)}
              className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              title="Przelicz wektor"
            >
              {isProcessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {showAdvancedTuning && (
          <div className="grid grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-600">
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>Odetnij górę</span>
                <span className="font-mono tabular-nums text-slate-900">{trimTopPercent}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={42}
                step={2}
                value={trimTopPercent}
                onChange={(e) => setTrimTopPercent(Number(e.target.value))}
                onMouseUp={() =>
                  void computeVectorAndMatches(viewMode, trimTopPercent, minAreaPercent)
                }
                onTouchEnd={() =>
                  void computeVectorAndMatches(viewMode, trimTopPercent, minAreaPercent)
                }
                className="w-full accent-blue-700"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span>Filtr kropek</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {minAreaPercent.toFixed(2)}%
                </span>
              </div>
              <input
                type="range"
                min={0.02}
                max={0.3}
                step={0.02}
                value={minAreaPercent}
                onChange={(e) => setMinAreaPercent(Number(e.target.value))}
                onMouseUp={() =>
                  void computeVectorAndMatches(viewMode, trimTopPercent, minAreaPercent)
                }
                onTouchEnd={() =>
                  void computeVectorAndMatches(viewMode, trimTopPercent, minAreaPercent)
                }
                className="w-full accent-blue-700"
              />
            </label>
          </div>
        )}

        {existingVerification && (
          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] text-emerald-950">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <span className="truncate">
              <strong>W JSON dokumentu:</strong> {existingVerification.pracownikNazwa || 'Dopasowany'} ·{' '}
              <span className="font-mono tabular-nums">
                score {existingVerification.score.toFixed(2)}
              </span>
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
            {errorMsg}
          </div>
        )}

        {/* VIEW 1: DIRECT 1-STEP SIGNATURE ENROLLMENT (existing employee OR create new inline) */}
        {(viewMode === 'save' || totalSavedReferences === 0) && (
          <div className="space-y-2.5">
            {isProcessing ? (
              <div className="flex items-center justify-center gap-2 py-5 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                Wektoryzacja podpisu (Otsu + SVG)...
              </div>
            ) : vectorData ? (
              <>
                {/* Compact SVG vector preview */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Wektor SVG ({vectorData.points.length} pkt)</span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadReferenceFiles('svg')}
                        className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                      >
                        <Download className="h-3 w-3" />
                        SVG
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadReferenceFiles('json')}
                        className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                      >
                        <FileCode2 className="h-3 w-3" />
                        JSON
                      </button>
                    </div>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50/50 p-1.5 flex items-center justify-center">
                    <svg
                      viewBox={`0 0 ${vectorData.width} ${vectorData.height}`}
                      className="max-h-20 w-full h-auto"
                      role="img"
                      aria-label="Podgląd zwektoryzowanego podpisu"
                    >
                      <path d={vectorData.svgPath} fill="#0f172a" fillRule="evenodd" />
                    </svg>
                  </div>
                </div>

                {/* Employee selector OR inline quick-create */}
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800">
                      {createNewEmployee ? 'Nowy pracownik' : 'Istniejący pracownik'}
                    </span>
                    {onAddEmployee && employees.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCreateNewEmployee((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                      >
                        <UserPlus className="h-3 w-3" />
                        {createNewEmployee ? 'Wybierz z listy' : '+ Nowy pracownik'}
                      </button>
                    )}
                  </div>

                  {!createNewEmployee ? (
                    <select
                      aria-label="Wybierz pracownika"
                      value={selectedEmployeeId}
                      onChange={(e) => setSelectedEmployeeId(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.role}) — wzorów: {emp.signatureReferences.length}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={newEmpName}
                        onChange={(e) => setNewEmpName(e.target.value)}
                        placeholder="Imię i nazwisko (np. Marek Zieliński)"
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          aria-label="Rola pracownika"
                          value={newEmpRole}
                          onChange={(e) => setNewEmpRole(e.target.value as OperatorRole)}
                          className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={newEmpPhone}
                          onChange={(e) => setNewEmpPhone(e.target.value)}
                          placeholder="Telefon (opc.)"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                    </div>
                  )}

                  {onVerifyPhysicalSignature && (
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alsoMarkVerified}
                        onChange={(e) => setAlsoMarkVerified(e.target.checked)}
                        className="rounded border-slate-300 text-blue-700"
                      />
                      <span>Od razu oznacz ten dokument jako podpisany przez tę osobę</span>
                    </label>
                  )}

                  <button
                    type="button"
                    disabled={!onAddSignatureToEmployee || vectorData.points.length < 10}
                    onClick={handleSaveSignatureReference}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors"
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    {createNewEmployee
                      ? 'Utwórz pracownika i zapisz wzór podpisu'
                      : 'Zapisz wzór podpisu'}
                  </button>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* VIEW 2: AUTO ICP MATCHING (when >=1 employee patterns exist) */}
        {viewMode === 'match' && totalSavedReferences > 0 && (
          <div className="space-y-2.5">
            {isProcessing ? (
              <div className="flex items-center justify-center gap-2 py-5 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                Dopasowywanie podpisu (ICP: skala, obrót -45°..+45°)...
              </div>
            ) : activeMatch && vectorData ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {activeMatch.employee.name}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {activeMatch.reference.label}
                      {activeMatch.employee.phone ? ` · ${activeMatch.employee.phone}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-bold font-mono tabular-nums ${
                        scoreClassification(activeMatch.metrics.score, signaturePolicy).colorClass
                      }`}
                    >
                      {activeMatch.metrics.score.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {scoreClassification(activeMatch.metrics.score, signaturePolicy).label}
                    </div>
                  </div>
                </div>

                {/* Black (scanned) + Red (aligned ref) Vector SVG Overlay */}
                <div className="space-y-1">
                  <svg
                    viewBox={`0 0 ${vectorData.width} ${vectorData.height}`}
                    className="max-h-28 w-full h-auto rounded border border-slate-200 bg-slate-50/40"
                    role="img"
                    aria-label={`Nałożenie podpisu: ${activeMatch.employee.name}`}
                  >
                    <path
                      d={vectorData.svgPath}
                      fill="#0f172a"
                      fillOpacity={0.62}
                      fillRule="evenodd"
                    />
                    <path
                      d={activeMatch.reference.svgPath}
                      transform={`matrix(${activeMatch.metrics.a.re.toFixed(5)} ${activeMatch.metrics.a.im.toFixed(5)} ${(-activeMatch.metrics.a.im).toFixed(5)} ${activeMatch.metrics.a.re.toFixed(5)} ${activeMatch.metrics.t.re.toFixed(2)} ${activeMatch.metrics.t.im.toFixed(2)})`}
                      fill="#dc2626"
                      fillOpacity={0.5}
                      fillRule="evenodd"
                    />
                  </svg>
                  <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>
                      Skala {activeMatch.metrics.scale.toFixed(2)}× · Obrót{' '}
                      {activeMatch.metrics.angleDeg >= 0 ? '+' : ''}
                      {activeMatch.metrics.angleDeg.toFixed(1)}°
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `dopasowanie_${slugifyName(activeMatch.employee.name)}.svg`,
                          activeMatch.metrics.overlaySvg,
                          'image/svg+xml;charset=utf-8'
                        )
                      }
                      className="inline-flex items-center gap-1 font-sans font-medium text-blue-700 hover:underline"
                    >
                      <Download className="h-3 w-3" />
                      wynik.svg
                    </button>
                  </div>
                </div>

                {onVerifyPhysicalSignature && (() => {
                  const zoneInfo = scoreClassification(activeMatch.metrics.score, signaturePolicy);
                  const nextVerNum = (activeMatch.employee.signatureReferences?.length ?? 0) + 1;
                  if (zoneInfo.zone === 'AUTO_MATCHED') {
                    return (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmMatchOnDocument(activeMatch, 'APPROVE_ONLY')}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Zapisz podpis „{activeMatch.employee.name}” w JSON
                        </button>
                        {canApproveSignatures && onAddSignatureToEmployee && (
                          <button
                            type="button"
                            onClick={() =>
                              handleConfirmMatchOnDocument(activeMatch, 'APPROVE_AND_SAVE_VERSION')
                            }
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            Zapisz w JSON + dopisz jako wersję v{nextVerNum}
                          </button>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50/70 p-2">
                      <div className="text-[11px] text-amber-950">
                        Wynik <strong>{activeMatch.metrics.score.toFixed(2)}</strong> poniżej progu auto ({signaturePolicy.autoApproveThreshold.toFixed(2)}).
                        {canApproveSignatures
                          ? ' Możesz zatwierdzić od razu i zapisać jako kolejną wersję wzorca albo wysłać do kolejki QDŁATY OS.'
                          : ' Wyślij podpis do osoby z uprawnieniem zatwierdzania podpisów w QDŁATY OS.'}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {canApproveSignatures && (
                          <button
                            type="button"
                            onClick={() =>
                              handleConfirmMatchOnDocument(
                                activeMatch,
                                signaturePolicy.autoAddApprovedAsNewVersion
                                  ? 'APPROVE_AND_SAVE_VERSION'
                                  : 'APPROVE_ONLY'
                              )
                            }
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Tak, to {activeMatch.employee.name} (+ zapisz wersję v{nextVerNum})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleConfirmMatchOnDocument(activeMatch, 'SEND_TO_REVIEW')}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 transition-colors"
                        >
                          Wyślij do kolejki Tak/Nie w QDŁATY OS
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {matches.length > 1 && (
                  <div className="divide-y divide-slate-100 rounded-md border border-slate-200 overflow-hidden">
                    {matches.slice(0, 4).map((item) => {
                      const key = `${item.employee.id}::${item.reference.id}`;
                      const isSel =
                        key === `${activeMatch.employee.id}::${activeMatch.reference.id}`;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedMatchKey(key)}
                          className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                            isSel ? 'bg-blue-50 text-blue-950 font-semibold' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span className="truncate">
                            {item.employee.name}{' '}
                            <span className="font-normal text-slate-500">
                              · {item.reference.label}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 font-mono tabular-nums font-semibold ${
                              scoreClassification(item.metrics.score, signaturePolicy).colorClass
                            }`}
                          >
                            {item.metrics.score.toFixed(2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};
