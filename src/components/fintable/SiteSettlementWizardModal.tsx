'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Crosshair,
  FileText,
  Layers,
  Loader2,
  Package,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  applyApprovedSettlementToRecords,
  buildSettlementReportRecord,
  runSiteSettlementBatch,
  type SiteBatchSupplierItem,
} from '@/lib/fintable/settlementEngine';
import {
  normalizeContractBlankFields,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import { ContractComparatorModal } from './ContractComparatorModal';
import type {
  ConstructionSite,
  ContractProtocolPolicy,
  ContractorTemplate,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  OperatorProfile,
  SettlementReportRecord,
  SettlementSchema,
  SettlementWizardQuestion,
} from '@/lib/fintable/types';

interface RecipientOption {
  uid: string;
  displayName: string;
  roleName?: string;
  operatorRole?: string;
  email?: string;
}

interface SiteSettlementWizardModalProps {
  open: boolean;
  onClose: () => void;
  siteName: string;
  monthKey: string;
  siteRecords: IncomingDocumentRecord[];
  siteContextDocs: ContextDocumentRecord[];
  constructionSites?: ConstructionSite[];
  schemas: SettlementSchema[];
  templates: ContractorTemplate[];
  activeOperator: OperatorProfile;
  getAuthToken: () => Promise<string | null>;
  onSelectSingleSupplier?: (supplierKey: string) => void;
  onSaveSchema?: (schema: SettlementSchema) => void;
  renderFullDesk?: (supplier: SiteBatchSupplierItem) => React.ReactNode;
  renderSchemaDiscoveryModal?: (params: {
    supplier: SiteBatchSupplierItem;
    onCloseModal: () => void;
    onSaved: (schema: SettlementSchema) => void;
  }) => React.ReactNode;
  onBatchCompleted: (params: {
    siteBatchId: string;
    reportIds: string[];
    reports: SettlementReportRecord[];
    aiReport: GeneratedExecutiveReport | null;
    updatedRecords: IncomingDocumentRecord[];
    updatedProtocolPolicies: Record<string, ContractProtocolPolicy>;
    isDraft: boolean;
    pendingApprovePayload?: {
      siteName: string;
      monthKey: string;
      reports: SettlementReportRecord[];
      updatedDocuments: Array<{
        documentId: string;
        stanRozliczenia: IncomingDocumentRecord['stanRozliczenia'];
      }>;
      updatedContextDocs: Array<{
        documentId: string;
        protocolPolicy: ContractProtocolPolicy;
      }>;
      updatedSchemas: SettlementSchema[];
      assignedToUid?: string;
      assignedToName?: string;
      assignedToRole?: string;
      assignedToEmail?: string;
      operatorName: string;
      note?: string;
    } | null;
  }) => void;
}

type FilterKey = 'ALL' | 'NEEDS_DECISION' | 'READY' | 'MATERIALY' | 'USLUGI';

function fmtPln(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${v.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

export function SiteSettlementWizardModal({
  open,
  onClose,
  siteName,
  monthKey,
  siteRecords,
  siteContextDocs,
  constructionSites = [],
  schemas,
  templates,
  activeOperator,
  getAuthToken,
  onSelectSingleSupplier,
  onSaveSchema,
  renderFullDesk,
  renderSchemaDiscoveryModal,
  onBatchCompleted,
}: SiteSettlementWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [expandedSupplierKey, setExpandedSupplierKey] = useState<string | null>(null);
  const [previewSupplierKey, setPreviewSupplierKey] = useState<string | null>(null);
  const [fullDeskSupplierKey, setFullDeskSupplierKey] = useState<string | null>(null);
  const [discoverySupplierKey, setDiscoverySupplierKey] = useState<string | null>(null);
  const [comparatorModalState, setComparatorModalState] = useState<{
    record: ContextDocumentRecord;
    focusFieldId?: string | null;
  } | null>(null);
  const [localContextOverrides, setLocalContextOverrides] = useState<
    Record<string, ContextDocumentRecord>
  >({});
  const [signConfirmed, setSignConfirmed] = useState(false);
  const [reportFocusPrompt, setReportFocusPrompt] = useState('');
  const [schemaHintsByKey, setSchemaHintsByKey] = useState<Record<string, string>>({});
  const [compiledSchemas, setCompiledSchemas] = useState<Record<string, SettlementSchema>>({});
  const [wizardQuestionsByKey, setWizardQuestionsByKey] = useState<
    Record<string, SettlementWizardQuestion[]>
  >({});
  const [wizardAnswersByKey, setWizardAnswersByKey] = useState<
    Record<string, Record<string, string>>
  >({});
  const [aiReplyByKey, setAiReplyByKey] = useState<Record<string, string>>({});
  const [buildingSchemas, setBuildingSchemas] = useState(false);
  const [buildingSingleKey, setBuildingSingleKey] = useState<string | null>(null);
  const [askCreateSchemasTargetStep, setAskCreateSchemasTargetStep] = useState<2 | 3 | 4 | null>(null);
  const [skippedSchemaPrompt, setSkippedSchemaPrompt] = useState(false);
  const [buildingProgress, setBuildingProgress] = useState<{
    current: number;
    total: number;
    supplierName: string;
  } | null>(null);
  const [matchingAiUnpaired, setMatchingAiUnpaired] = useState(false);
  const [protocolOverrides, setProtocolOverrides] = useState<
    Record<string, ContractProtocolPolicy>
  >({});
  const [acknowledgedDecisionIds, setAcknowledgedDecisionIds] = useState<Set<string>>(
    () => new Set()
  );
  const [excludedSupplierKeys, setExcludedSupplierKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [recipients, setRecipients] = useState<RecipientOption[]>([]);
  const [selectedRecipientUid, setSelectedRecipientUid] = useState<string>('');
  const [biuroNote, setBiuroNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset wizard ONLY when opening
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setExpandedSupplierKey(null);
    setAskCreateSchemasTargetStep(null);
    setSkippedSchemaPrompt(false);
    setSignConfirmed(false);
    setErrorMsg(null);
    setSubmitStatus(null);
  }, [open]);

  // Fetch recipients once when opening (never reset step when recipient changes!)
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getAuthToken();
        const res = await fetch('/api/fintable/os/users?mode=recipients', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const json = (await res.json().catch(() => null)) as {
          users?: RecipientOption[];
        } | null;
        if (!cancelled && Array.isArray(json?.users) && json.users.length > 0) {
          setRecipients(json.users);
          const preferred =
            json.users.find((u) =>
              /dyrektor|szef|prezes|zarz/i.test(`${u.roleName || ''} ${u.operatorRole || ''}`)
            ) || json.users[0];
          if (preferred) {
            setSelectedRecipientUid((prev) => prev || preferred.uid);
          }
        }
      } catch {
        // fail-soft
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, getAuthToken]);

  const effectiveSchemas = useMemo(() => {
    const extras = Object.values(compiledSchemas);
    if (extras.length === 0) return schemas;
    const byId = new Map<string, SettlementSchema>(schemas.map((s) => [s.id, s]));
    for (const ex of extras) {
      byId.set(ex.id, ex);
    }
    return Array.from(byId.values());
  }, [schemas, compiledSchemas]);

  // Pure 0ms JS computation for ALL suppliers on the site (~20 firms instantaneously!)
  const batch = useMemo(
    () =>
      runSiteSettlementBatch({
        siteName,
        siteRecords,
        siteContextDocs,
        schemas: effectiveSchemas,
        templates,
        monthKey,
        protocolPolicyOverrides: protocolOverrides,
      }),
    [siteName, siteRecords, siteContextDocs, effectiveSchemas, templates, monthKey, protocolOverrides]
  );

  const newSchemaSuppliers = useMemo(
    () => batch.suppliers.filter((s) => s.isAutoBuiltSchema && !compiledSchemas[s.supplierKey]),
    [batch.suppliers, compiledSchemas]
  );

  const semanticMatchCandidates = useMemo(
    () =>
      batch.suppliers.filter((s) => {
        if (excludedSupplierKeys.has(s.supplierKey)) return false;
        const unmatchedFv = (s.runResult.lineMatches ?? []).filter(
          (m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ'
        ).length;
        const openWz = (s.runResult.openWzRemainders ?? []).length;
        return unmatchedFv > 0 && openWz > 0;
      }),
    [batch.suppliers, excludedSupplierKeys]
  );

  const handleSemanticMatchUnpaired = async () => {
    if (matchingAiUnpaired || semanticMatchCandidates.length === 0) return;
    setMatchingAiUnpaired(true);
    setErrorMsg(null);
    let totalNewAliases = 0;
    try {
      const token = await getAuthToken();
      for (const s of semanticMatchCandidates) {
        setSubmitStatus(
          `🤖 Doparowuję semantycznie niesparowane pozycje: ${s.supplierName}...`
        );
        const res = await fetch('/api/fintable/os/execute-settlement', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            stream: false,
            siteName,
            supplierNip: s.supplierNip,
            supplierName: s.supplierName,
            invoices: s.invoices,
            wzDocs: s.supportingDocs.filter((d) => d.dokument.typ === 'WZ'),
            commercialDocs: s.supportingDocs.filter((d) => d.dokument.typ !== 'WZ'),
            contractDocs: s.contractDocs,
            supplierTemplates: templates.filter(
              (t) =>
                String(t.contractorNip || '').replace(/\D/g, '') ===
                String(s.supplierNip || '').replace(/\D/g, '')
            ),
            schema: s.schemaUsed,
          }),
        });
        const json = (await res.json().catch(() => null)) as {
          success?: boolean;
          suggestedAliases?: SettlementSchema['learnedItemAliases'];
          error?: string;
        } | null;
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || `Błąd doparowania AI dla ${s.supplierName}.`);
        }
        const incoming = Array.isArray(json.suggestedAliases) ? json.suggestedAliases : [];
        if (incoming.length > 0) {
          const existing = s.schemaUsed.learnedItemAliases ?? [];
          const seen = new Set(
            existing.map((a) => `${a.invoiceNameNormalized}::${a.wzNameNormalized}`)
          );
          const merged = [...existing];
          for (const al of incoming) {
            const key = `${al.invoiceNameNormalized}::${al.wzNameNormalized}`;
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(al);
              totalNewAliases += 1;
            }
          }
          const updated: SettlementSchema = {
            ...s.schemaUsed,
            learnedItemAliases: merged,
            updatedAtIso: new Date().toISOString(),
          };
          setCompiledSchemas((prev) => ({ ...prev, [s.supplierKey]: updated }));
          onSaveSchema?.(updated);
        }
      }
      setSubmitStatus(
        totalNewAliases > 0
          ? `✅ AI doparowało i zapisało ${totalNewAliases} nowych aliasów nazw — od następnego miesiąca zepną się automatycznie (0 zł).`
          : 'ℹ️ AI sprawdziło niesparowane pozycje, ale nie znalazło dodatkowych pewnych dopasowań.'
      );
      setTimeout(() => setSubmitStatus(null), 6000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Nie udało się doparować niesparowanych pozycji.'
      );
    } finally {
      setMatchingAiUnpaired(false);
    }
  };

  const compileSchemaForSupplier = async (s: SiteBatchSupplierItem, userPromptOverride?: string) => {
    const token = await getAuthToken();
    const userPrompt = (userPromptOverride ?? schemaHintsByKey[s.supplierKey] ?? '').trim();
    const res = await fetch('/api/fintable/os/compile-settlement-schema', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        mode: 'DESIGN_SCHEMA',
        stream: false,
        siteName,
        supplierNip: s.supplierNip,
        supplierName: s.supplierName,
        ...(userPrompt ? { userPrompt } : {}),
        ...(s.schemaUsed && !s.isAutoBuiltSchema ? { existingSchema: s.schemaUsed } : {}),
        invoices: s.invoices,
        wzDocs: s.supportingDocs.filter((d) => d.dokument.typ === 'WZ'),
        commercialDocs: s.supportingDocs.filter((d) => d.dokument.typ !== 'WZ'),
        contractDocs: s.contractDocs,
        supplierTemplates: templates.filter(
          (t) =>
            String(t.contractorNip || '').replace(/\D/g, '') ===
            String(s.supplierNip || '').replace(/\D/g, '')
        ),
      }),
    });
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      proposedSchema?: SettlementSchema;
      wizardQuestions?: SettlementWizardQuestion[];
      replyPl?: string;
      error?: string;
    } | null;
    if (!res.ok || !json?.success || !json.proposedSchema) {
      throw new Error(json?.error || `Nie udało się utworzyć schematu AI dla ${s.supplierName}.`);
    }
    const schema = json.proposedSchema;
    setCompiledSchemas((prev) => ({ ...prev, [s.supplierKey]: schema }));
    if (Array.isArray(json.wizardQuestions) && json.wizardQuestions.length > 0) {
      const topQuestions = json.wizardQuestions.slice(0, 3);
      setWizardQuestionsByKey((prev) => ({ ...prev, [s.supplierKey]: topQuestions }));
      const initAnswers: Record<string, string> = {};
      for (const q of topQuestions) {
        const rec = q.options.find((o) => o.recommended) ?? q.options[0];
        if (rec) initAnswers[q.id] = rec.value;
      }
      setWizardAnswersByKey((prev) => ({ ...prev, [s.supplierKey]: initAnswers }));
    }
    if (json.replyPl) {
      setAiReplyByKey((prev) => ({ ...prev, [s.supplierKey]: json.replyPl! }));
    }
    onSaveSchema?.(schema);
    return schema;
  };

  const handleSelectDynamicOption = (
    s: SiteBatchSupplierItem,
    q: SettlementWizardQuestion,
    opt: { label: string; value: string }
  ) => {
    setWizardAnswersByKey((prev) => ({
      ...prev,
      [s.supplierKey]: { ...(prev[s.supplierKey] ?? {}), [q.id]: opt.value },
    }));
    const v = String(opt.value || '').toUpperCase();
    if (v === 'BY_SITE_POOL' || v === 'BY_EXPLICIT_WZ_NUMBERS' || v === 'HYBRID') {
      applyInlineSchemaRule(s, { documentLinking: v });
      return;
    }
    if (v === 'WZ_CAN_BE_HIGHER' || v === 'STRICT_1_TO_1' || v === 'ALLOW_VARIANCE_PCT') {
      applyInlineSchemaRule(s, { priceMode: v });
      return;
    }
    if (v === 'NONE' || v === 'WARN' || v === 'REQUIRED' || v === 'NO_PROTOCOL' || v === 'REQUIRE_PROTOCOL') {
      const mapped: ContractProtocolPolicy =
        v === 'NONE' || v === 'NO_PROTOCOL'
          ? 'NONE'
          : v === 'REQUIRED' || v === 'REQUIRE_PROTOCOL'
            ? 'REQUIRED'
            : 'WARN';
      applyInlineSchemaRule(s, { protocolPolicy: mapped });
      return;
    }
    // Custom AI-generated option: persist chosen rule cleanly in verbalGuidelines on schema
    const base = s.schemaUsed;
    const ruleLine = `${q.title}: ${opt.label}`;
    const existingLines = (base.verbalGuidelines || '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith(`${q.title}:`));
    const updated: SettlementSchema = {
      ...base,
      verbalGuidelines: [...existingLines, ruleLine].join('\n'),
    };
    setCompiledSchemas((prev) => ({ ...prev, [s.supplierKey]: updated }));
    onSaveSchema?.(updated);
  };

  const applyInlineSchemaRule = (
    s: SiteBatchSupplierItem,
    patch: {
      documentLinking?: SettlementSchema['documentLinking'];
      priceMode?: SettlementSchema['pricePolicy']['mode'];
      protocolPolicy?: ContractProtocolPolicy;
    }
  ) => {
    const base = s.schemaUsed;
    const nextLinking = patch.documentLinking ?? base.documentLinking;
    const nextPriceMode = patch.priceMode ?? base.pricePolicy.mode;
    const streamLinking: NonNullable<SettlementSchema['streams']>[number]['linkingMode'] | undefined =
      patch.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
        ? 'BY_EXPLICIT_REFS'
        : patch.documentLinking;
    const streamPriceMode: NonNullable<SettlementSchema['streams']>[number]['pricePolicyMode'] | undefined =
      patch.priceMode === 'WZ_CAN_BE_HIGHER' ? 'BASE_CAN_BE_HIGHER' : patch.priceMode;
    const nextStreams = (base.streams ?? []).map((st) => ({
      ...st,
      linkingMode: streamLinking ?? st.linkingMode,
      pricePolicyMode: streamPriceMode ?? st.pricePolicyMode,
      ...(st.kind === 'CONTRACT_SERVICE' && patch.protocolPolicy
        ? {
            protocolPolicy: patch.protocolPolicy,
            requireSignedProtocol: patch.protocolPolicy === 'REQUIRED',
          }
        : {}),
    }));
    const updated: SettlementSchema = {
      ...base,
      documentLinking: nextLinking,
      pricePolicy: {
        ...base.pricePolicy,
        mode: nextPriceMode,
        ...(nextPriceMode === 'ALLOW_VARIANCE_PCT' && !base.pricePolicy.maxVariancePct
          ? { maxVariancePct: 5 }
          : {}),
      },
      ...(nextStreams.length > 0 ? { streams: nextStreams } : {}),
    };
    setCompiledSchemas((prev) => ({ ...prev, [s.supplierKey]: updated }));
    onSaveSchema?.(updated);
    if (patch.protocolPolicy && s.contractDocs.length > 0) {
      setProtocolOverrides((prev) => {
        const next = { ...prev };
        for (const cd of s.contractDocs) {
          next[cd.meta.documentId] = patch.protocolPolicy!;
        }
        return next;
      });
    }
  };

  const handleCompileSingleSupplier = async (s: SiteBatchSupplierItem, userPromptOverride?: string) => {
    if (buildingSchemas) return;
    setBuildingSchemas(true);
    setBuildingSingleKey(s.supplierKey);
    setErrorMsg(null);
    setBuildingProgress({ current: 1, total: 1, supplierName: s.supplierName });
    try {
      await compileSchemaForSupplier(s, userPromptOverride);
      setExpandedSupplierKey(s.supplierKey);
      setSubmitStatus(`✅ Utworzono i zapisano schemat AI dla: ${s.supplierName}.`);
      setTimeout(() => setSubmitStatus(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd tworzenia schematu AI.');
    } finally {
      setBuildingSchemas(false);
      setBuildingSingleKey(null);
      setBuildingProgress(null);
    }
  };

  const handleCompileAllNewSchemas = async (advanceToStep?: 2 | 3 | 4 | null) => {
    if (buildingSchemas || newSchemaSuppliers.length === 0) return;
    setAskCreateSchemasTargetStep(null);
    setBuildingSchemas(true);
    setErrorMsg(null);
    let createdCount = 0;
    try {
      for (let i = 0; i < newSchemaSuppliers.length; i++) {
        const s = newSchemaSuppliers[i];
        setBuildingSingleKey(s.supplierKey);
        setBuildingProgress({
          current: i + 1,
          total: newSchemaSuppliers.length,
          supplierName: s.supplierName,
        });
        await compileSchemaForSupplier(s);
        createdCount += 1;
      }
      setSubmitStatus(
        `✅ Utworzono schematy AI dla ${createdCount} firm — przejrzyj je po kolei (1/${batch.suppliers.length}), zanim przejdziesz dalej.`
      );
      setTimeout(() => setSubmitStatus(null), 6000);
      if (newSchemaSuppliers[0]) {
        setExpandedSupplierKey(newSchemaSuppliers[0].supplierKey);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message} (utworzono dotąd: ${createdCount}/${newSchemaSuppliers.length})`
          : 'Błąd podczas tworzenia schematów AI.'
      );
    } finally {
      setBuildingSchemas(false);
      setBuildingSingleKey(null);
      setBuildingProgress(null);
    }
  };

  const requestGoToStep = (target: 1 | 2 | 3 | 4) => {
    if (
      target > 1 &&
      step === 1 &&
      newSchemaSuppliers.length > 0 &&
      !skippedSchemaPrompt &&
      !buildingSchemas
    ) {
      setAskCreateSchemasTargetStep(target as 2 | 3 | 4);
      return;
    }
    setStep(target);
  };

  const includedSuppliers = useMemo(
    () => batch.suppliers.filter((s) => !excludedSupplierKeys.has(s.supplierKey)),
    [batch.suppliers, excludedSupplierKeys]
  );

  const filteredSuppliers = useMemo(() => {
    return batch.suppliers.filter((s) => {
      if (filter === 'NEEDS_DECISION') {
        return s.decisions.some((d) => !acknowledgedDecisionIds.has(d.id));
      }
      if (filter === 'READY') {
        return s.decisions.every((d) => acknowledgedDecisionIds.has(d.id));
      }
      if (filter === 'MATERIALY') {
        return s.category === 'MATERIALY' || s.category === 'MIESZANY';
      }
      if (filter === 'USLUGI') {
        return s.category === 'USLUGI' || s.category === 'MIESZANY';
      }
      return true;
    });
  }, [batch.suppliers, filter, acknowledgedDecisionIds]);

  const pendingDecisionsCount = useMemo(
    () =>
      batch.decisions.filter(
        (d) =>
          !excludedSupplierKeys.has(d.supplierKey) &&
          !acknowledgedDecisionIds.has(d.id)
      ).length,
    [batch.decisions, excludedSupplierKeys, acknowledgedDecisionIds]
  );

  const includedTotals = useMemo(() => {
    const r = (v: number) => Math.round(v * 100) / 100;
    let pairedInvoiceNet = 0;
    let pairedBaseNet = 0;
    let unpricedInvoiceNet = 0;
    let unpricedSuppliersCount = 0;
    for (const s of includedSuppliers) {
      const invN = s.runResult.summary.totalInvoiceNet;
      const baseN = s.runResult.summary.totalWzMatchedNet;
      if (baseN > 0) {
        pairedInvoiceNet += invN;
        pairedBaseNet += baseN;
      } else {
        unpricedInvoiceNet += invN;
        if (invN > 0) unpricedSuppliersCount += 1;
      }
    }
    return {
      suppliersCount: includedSuppliers.length,
      invoiceNet: r(
        includedSuppliers.reduce((a, s) => a + s.runResult.summary.totalInvoiceNet, 0)
      ),
      pairedInvoiceNet: r(pairedInvoiceNet),
      pairedBaseNet: r(pairedBaseNet),
      unpricedInvoiceNet: r(unpricedInvoiceNet),
      unpricedSuppliersCount,
      baseNet: r(
        includedSuppliers.reduce((a, s) => a + s.runResult.summary.totalWzMatchedNet, 0)
      ),
      discountNet: r(
        includedSuppliers.reduce((a, s) => a + s.runResult.summary.totalDiscountSavedNet, 0)
      ),
      fileCount: includedSuppliers.reduce((a, s) => a + s.totalFileCount, 0),
      invoiceCount: includedSuppliers.reduce((a, s) => a + s.invoices.length, 0),
      contractCount: includedSuppliers.reduce((a, s) => a + s.contextDocIds.length, 0),
    };
  }, [includedSuppliers]);

  const supplierHasUnfilledContract = (s: SiteBatchSupplierItem): boolean =>
    s.contractDocs.some(
      (c) =>
        /do uzupełnienia|wzór/i.test(c.dokument.numer || '') ||
        (c.tabelaPozycjiUmownych ?? []).some(
          (it) => it.cenaJednNetto === null && it.wartoscNetto === null
        )
    );

  if (!open) return null;

  const toggleExclude = (supplierKey: string) => {
    setExcludedSupplierKeys((prev) => {
      const next = new Set(prev);
      if (next.has(supplierKey)) next.delete(supplierKey);
      else next.add(supplierKey);
      return next;
    });
  };

  const acknowledgeDecision = (id: string) => {
    setAcknowledgedDecisionIds((prev) => new Set(prev).add(id));
  };

  const acknowledgeAllSuggestions = () => {
    const next = new Set(acknowledgedDecisionIds);
    for (const d of batch.decisions) {
      if (d.kind === 'PROTOCOL_REMINDER' || (d.amountDiffPln ?? 0) >= 0) {
        next.add(d.id);
      }
    }
    setAcknowledgedDecisionIds(next);
  };

  const handleSetContractProtocolPolicy = (
    contractDocumentId: string,
    policy: ContractProtocolPolicy,
    decisionId?: string
  ) => {
    setProtocolOverrides((prev) => ({ ...prev, [contractDocumentId]: policy }));
    if (decisionId) acknowledgeDecision(decisionId);
  };

  const handleSubmit = async (isDraft: boolean) => {
    if (includedSuppliers.length === 0) {
      setErrorMsg('Zaznacz przynajmniej jedną firmę do rozliczenia.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setSubmitStatus(
      isDraft
        ? `Zapisuję roboczą paczkę budowy (${includedSuppliers.length} firm)...`
        : `Zatwierdzam spięcie całej budowy (${includedSuppliers.length} firm) i pakuję pliki...`
    );

    try {
      const nowIso = new Date().toISOString();
      const recipient = recipients.find((u) => u.uid === selectedRecipientUid) ?? null;

      const reports: SettlementReportRecord[] = includedSuppliers.map((s) =>
        buildSettlementReportRecord({
          run: s.runResult,
          schema: s.schemaUsed,
          invoices: s.invoices,
          allSupplierWzDocs: s.supportingDocs,
          monthKey,
          routing: recipient
            ? {
                assignedToUid: recipient.uid,
                assignedToName: recipient.displayName,
                assignedToRole: recipient.roleName || recipient.operatorRole || 'DYREKTOR',
                ...(recipient.email ? { assignedToEmail: recipient.email } : {}),
                routedByUid: activeOperator.id || 'biuro',
                routedByName: activeOperator.name,
                routedAtIso: nowIso,
                visibleToBoss: true,
                visibleToUids: [recipient.uid, activeOperator.id].filter(Boolean),
                ...(biuroNote.trim() ? { note: biuroNote.trim() } : {}),
                emailSent: false,
              }
            : null,
          biuroStamp: isDraft
            ? null
            : {
                rola: 'BIURO',
                osoba: activeOperator.name,
                czasIso: nowIso,
                decyzja: 'ZAAKCEPTOWANO',
                ...(biuroNote.trim() ? { komentarz: biuroNote.trim() } : {}),
              },
        })
      );

      // Compute updated stanRozliczenia for settled documents across all included suppliers
      let nextRecords = siteRecords;
      const updatedDocsMap = new Map<
        string,
        { documentId: string; stanRozliczenia: IncomingDocumentRecord['stanRozliczenia'] }
      >();
      if (!isDraft) {
        for (const s of includedSuppliers) {
          nextRecords = applyApprovedSettlementToRecords(
            nextRecords,
            s.runResult,
            activeOperator.name
          );
        }
        for (const rec of nextRecords) {
          if (rec.stanRozliczenia?.status) {
            updatedDocsMap.set(rec.meta.documentId, {
              documentId: rec.meta.documentId,
              stanRozliczenia: rec.stanRozliczenia,
            });
          }
        }
      }

      const updatedContextDocs = Object.entries(protocolOverrides).map(
        ([documentId, protocolPolicy]) => ({ documentId, protocolPolicy })
      );
      const updatedSchemas = includedSuppliers
        .filter((s) => s.isAutoBuiltSchema || s.contractDocs.some((c) => Boolean(protocolOverrides[c.meta.documentId])))
        .map((s) => s.schemaUsed);

      const token = await getAuthToken();
      // Always save as DRAFT first here — even when generating the AI report preview,
      // so the user can review/comment on the report BEFORE clicking "Wyślij do Dyrekcji i zakończ".
      const draftReportsForSave: SettlementReportRecord[] = reports.map((r) => ({
        ...r,
        obiegAkceptacji: {
          ...r.obiegAkceptacji,
          etap: 'ROBOCZE',
          pieczatki: [],
        },
      }));
      const saveRes = await fetch('/api/fintable/os/settlement-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'SAVE_SITE_BATCH_DRAFT',
          siteName,
          monthKey,
          reports: draftReportsForSave,
          updatedDocuments: [],
          updatedContextDocs,
          updatedSchemas,
          assignedToUid: recipient?.uid,
          assignedToName: recipient?.displayName,
          assignedToRole: recipient?.roleName || recipient?.operatorRole || 'DYREKTOR',
          assignedToEmail: recipient?.email,
          operatorName: activeOperator.name,
          note: biuroNote.trim() || undefined,
        }),
      });
      const saveJson = (await saveRes.json().catch(() => null)) as {
        success?: boolean;
        siteBatchId?: string;
        reportIds?: string[];
        error?: string;
      } | null;

      if (!saveRes.ok || !saveJson?.success || !Array.isArray(saveJson.reportIds)) {
        throw new Error(saveJson?.error || 'Nie udało się zapisać rozliczenia budowy.');
      }

      let aiReport: GeneratedExecutiveReport | null = null;
      if (!isDraft) {
        setSubmitStatus(
          `Generuję 1 zbiorczy raport zarządczy budowy dla Dyrekcji (${saveJson.reportIds.length} firm)...`
        );
        try {
          const repRes = await fetch('/api/fintable/os/report-agent', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              reportIds: saveJson.reportIds,
              monthKey,
              saveToHistory: true,
              adHocPrompt: `Zbiorczy raport rozliczenia CAŁEJ BUDOWY „${siteName}” za okres ${monthKey} (${includedSuppliers.length} firm — materiały i usługi, ${includedTotals.fileCount} oryginalnych plików). Podsumuj wydatki według dostawców (materiały vs usługi), rabaty dla pozycji sparowanych z bazą, kwoty bez wycenionej bazy (np. nieuzupełnione wzory umów), postęp umów wieloetapowych oraz uwagi Biura${biuroNote.trim() ? `: ${biuroNote.trim()}` : ''}.${reportFocusPrompt.trim() ? ` Dodatkowe wytyczne: ${reportFocusPrompt.trim()}` : ''}`,
            }),
          });
          const repJson = (await repRes.json().catch(() => null)) as {
            report?: GeneratedExecutiveReport;
          } | null;
          if (repRes.ok && repJson?.report) {
            aiReport = repJson.report;
          }
        } catch {
          // Batch itself is already saved — report-agent is fail-soft
        }
      }

      const stampedReportsWithIds = reports.map((r, idx) => ({
        ...r,
        id: saveJson.reportIds?.[idx] || r.id,
        meta: {
          ...r.meta,
          ...(saveJson.siteBatchId ? { siteBatchId: saveJson.siteBatchId } : {}),
        },
      }));

      onBatchCompleted({
        siteBatchId: saveJson.siteBatchId || '',
        reportIds: saveJson.reportIds,
        reports: stampedReportsWithIds,
        aiReport,
        updatedRecords: nextRecords,
        updatedProtocolPolicies: protocolOverrides,
        isDraft,
        pendingApprovePayload: isDraft
          ? null
          : {
              siteName,
              monthKey,
              reports: stampedReportsWithIds,
              updatedDocuments: Array.from(updatedDocsMap.values()),
              updatedContextDocs,
              updatedSchemas,
              assignedToUid: recipient?.uid,
              assignedToName: recipient?.displayName,
              assignedToRole: recipient?.roleName || recipient?.operatorRole || 'DYREKTOR',
              assignedToEmail: recipient?.email,
              operatorName: activeOperator.name,
              note: biuroNote.trim() || undefined,
            },
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu paczki budowy.');
    } finally {
      setSubmitting(false);
      setSubmitStatus(null);
    }
  };

  const renderCategoryBadge = (s: SiteBatchSupplierItem) => {
    if (s.category === 'USLUGI') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">
          <Wrench className="w-2.5 h-2.5" />
          Usługi
        </span>
      );
    }
    if (s.category === 'MIESZANY') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-bold">
          <Layers className="w-2.5 h-2.5" />
          Mieszany
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
        <Package className="w-2.5 h-2.5" />
        Materiały
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-6xl h-[90vh] max-h-[820px] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shrink-0 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-300/40 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black truncate">
                  Rozlicz całą budowę: {siteName} ({monthKey})
                </h2>
                <p className="text-[11px] text-slate-300 truncate">
                  {batch.totals.suppliersCount} firm (materiały: {batch.totals.materialsSuppliersCount}, usługi:{' '}
                  {batch.totals.servicesSuppliersCount}) · 1 zbiorczy raport + komplet{' '}
                  {includedTotals.fileCount} oryginalnych plików dla Dyrekcji
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              { n: 1 as const, label: `1. Firmy i schematy (${batch.totals.suppliersCount})` },
              {
                n: 2 as const,
                label: `2. Decyzje Biura (${pendingDecisionsCount})`,
              },
              { n: 3 as const, label: '3. Stół i podgląd' },
              { n: 4 as const, label: '4. Zapis i podpis' },
            ].map((s) => (
              <button
                key={s.n}
                type="button"
                onClick={() => requestGoToStep(s.n)}
                className={`px-3 py-1.5 rounded-lg font-bold text-left truncate transition cursor-pointer ${
                  step === s.n
                    ? 'bg-emerald-400 text-emerald-950'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </header>

        {(errorMsg || submitStatus) && (
          <div
            className={`px-5 py-2 text-xs font-semibold border-b shrink-0 flex items-center gap-2 ${
              errorMsg
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : 'bg-indigo-50 text-indigo-900 border-indigo-200'
            }`}
          >
            {submitStatus && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            <span>{errorMsg || submitStatus}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-xs">
          {/* STEP 1: All suppliers table (handles 20+ firms smoothly) */}
          {step === 1 && (
            <div className="space-y-3">
              {newSchemaSuppliers.length > 0 && (
                <div className="rounded-xl border border-purple-300 bg-purple-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-purple-950">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-purple-700 shrink-0" />
                      {buildingSchemas && buildingProgress
                        ? `Tworzę schemat AI (${buildingProgress.current}/${buildingProgress.total}): ${buildingProgress.supplierName}…`
                        : `${newSchemaSuppliers.length} ${newSchemaSuppliers.length === 1 ? 'firma nie ma' : 'firmy nie mają'} jeszcze zapisanego schematu AI`}
                    </div>
                    <div className="text-purple-800">
                      AI przeanalizuje osobno dokumenty każdej firmy i zapisze stałe zasady rozliczania na kolejne miesiące.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={buildingSchemas || submitting}
                    onClick={() => void handleCompileAllNewSchemas()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold cursor-pointer shrink-0"
                  >
                    {buildingSchemas ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {buildingSchemas
                      ? 'Tworzę schematy…'
                      : `Utwórz schematy AI dla nowych (${newSchemaSuppliers.length})`}
                  </button>
                </div>
              )}

              {semanticMatchCandidates.length > 0 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-950">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                      {semanticMatchCandidates.length}{' '}
                      {semanticMatchCandidates.length === 1 ? 'firma ma' : 'firmy mają'} niesparowane pozycje FV przy wolnych WZ (np. skrócone lub inne nazwy)
                    </div>
                    <div className="text-indigo-800">
                      Mały model AI porówna kontekstowo tylko resztki (nazwa + ilość + cena) i zapisze stałe aliasy na kolejne miesiące.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={matchingAiUnpaired || buildingSchemas || submitting}
                    onClick={() => void handleSemanticMatchUnpaired()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold cursor-pointer shrink-0"
                  >
                    {matchingAiUnpaired ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {matchingAiUnpaired
                      ? 'Doparowuję...'
                      : `Doparuj AI (${semanticMatchCandidates.length})`}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { k: 'ALL' as const, label: `Wszystkie (${batch.totals.suppliersCount})` },
                      {
                        k: 'NEEDS_DECISION' as const,
                        label: `⚠ Wymagają decyzji (${
                          batch.suppliers.filter((s) =>
                            s.decisions.some((d) => !acknowledgedDecisionIds.has(d.id))
                          ).length
                        })`,
                      },
                      {
                        k: 'READY' as const,
                        label: `✓ Gotowe (${
                          batch.suppliers.filter((s) =>
                            s.decisions.every((d) => acknowledgedDecisionIds.has(d.id))
                          ).length
                        })`,
                      },
                      {
                        k: 'MATERIALY' as const,
                        label: `Materiały (${batch.totals.materialsSuppliersCount})`,
                      },
                      {
                        k: 'USLUGI' as const,
                        label: `Usługi (${batch.totals.servicesSuppliersCount})`,
                      },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.k}
                      type="button"
                      onClick={() => setFilter(p.k)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                        filter === p.k
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500">
                  Zaznaczono: <strong>{includedSuppliers.length}</strong> / {batch.totals.suppliersCount} firm
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="bg-slate-100 text-slate-600 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 w-8 text-center">Wł.</th>
                      <th className="px-3 py-2 text-left">Dostawca / Podwykonawca</th>
                      <th className="px-2 py-2 text-left">Kategoria</th>
                      <th className="px-2 py-2 text-left">Spięcie</th>
                      <th className="px-2.5 py-2 text-right">FV netto</th>
                      <th className="px-2.5 py-2 text-right">Podstawa</th>
                      <th className="px-2.5 py-2 text-right">Różnica</th>
                      <th className="px-2 py-2 text-center">Pliki</th>
                      <th className="px-2.5 py-2 text-left">Status</th>
                      <th className="px-2 py-2 w-16" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSuppliers.map((s, sIdx) => {
                      const excluded = excludedSupplierKeys.has(s.supplierKey);
                      const openDecCount = s.decisions.filter(
                        (d) => !acknowledgedDecisionIds.has(d.id)
                      ).length;
                      const unfilledContract = supplierHasUnfilledContract(s);
                      const isExpanded = expandedSupplierKey === s.supplierKey;
                      const diff =
                        Math.round(
                          (s.runResult.summary.totalInvoiceNet -
                            s.runResult.summary.totalWzMatchedNet) *
                            100
                        ) / 100;
                      const hasPricedBase = s.runResult.summary.totalWzMatchedNet > 0;
                      return (
                        <React.Fragment key={s.supplierKey}>
                          <tr
                            className={`${excluded ? 'opacity-45 bg-slate-50' : 'hover:bg-slate-50'}`}
                          >
                            <td className="px-3 py-2 text-center">
                              <input
                                type="checkbox"
                                checked={!excluded}
                                onChange={() => toggleExclude(s.supplierKey)}
                                className="h-3.5 w-3.5 cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-bold text-slate-900 truncate max-w-[230px]">
                                {s.supplierName}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 flex flex-wrap items-center gap-1.5">
                                <span>NIP: {s.supplierNip}</span>
                                <span className="px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 font-sans font-semibold text-purple-900">
                                  {s.schemaUsed.schemaName} v{s.schemaUsed.version}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-600 mt-0.5">
                                {s.schemaUsed.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
                                  ? 'Łączenie: po numerach WZ z faktury'
                                  : s.schemaUsed.documentLinking === 'HYBRID'
                                    ? 'Łączenie: nr WZ z FV + pula budowy (hybryda)'
                                    : 'Łączenie: pula budowy (zliczanie razem)'}
                                {s.schemaUsed.pricePolicy?.mode === 'WZ_CAN_BE_HIGHER'
                                  ? ' · rabat na FV'
                                  : ''}
                              </div>
                            </td>
                            <td className="px-2 py-2">{renderCategoryBadge(s)}</td>
                            <td className="px-2 py-2 font-medium text-slate-700 whitespace-nowrap">
                              <div>{s.streamLabelPl}</div>
                              {unfilledContract && (
                                <div className="text-[10px] font-bold text-amber-800">
                                  ⚠ Wzór bez stawek
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                              {fmtPln(s.runResult.summary.totalInvoiceNet)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                              {hasPricedBase ? (
                                fmtPln(s.runResult.summary.totalWzMatchedNet)
                              ) : (
                                <span className="text-[10px] font-sans font-bold text-amber-700">
                                  brak wyceny
                                </span>
                              )}
                            </td>
                            <td
                              className={`px-2.5 py-2 text-right font-mono font-bold whitespace-nowrap ${
                                !hasPricedBase
                                  ? 'text-slate-400'
                                  : diff < -0.02
                                    ? 'text-emerald-700'
                                    : diff > 0.02
                                      ? 'text-rose-700'
                                      : 'text-slate-500'
                              }`}
                            >
                              {!hasPricedBase
                                ? '—'
                                : diff === 0
                                  ? '0,00 zł'
                                  : `${diff > 0 ? '+' : ''}${fmtPln(diff)}`}
                            </td>
                            <td className="px-2 py-2 text-center">
                              <div className="inline-flex flex-wrap items-center justify-center gap-1">
                                <span className="px-1.5 py-0.5 rounded bg-orange-100 border border-orange-200 text-orange-950 font-mono text-[10px] font-black">
                                  {s.invoices.length} FV
                                </span>
                                {s.supportingDocs.filter((d) => d.dokument.typ === 'WZ').length > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-100 border border-blue-200 text-blue-950 font-mono text-[10px] font-black">
                                    {s.supportingDocs.filter((d) => d.dokument.typ === 'WZ').length} WZ
                                  </span>
                                )}
                                {s.contractDocs.length > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 font-mono text-[10px] font-black">
                                    {s.contractDocs.length} UM
                                  </span>
                                )}
                                {s.supportingDocs.filter((d) => d.dokument.typ !== 'WZ').length > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800 font-mono text-[10px] font-black">
                                    {s.supportingDocs.filter((d) => d.dokument.typ !== 'WZ').length} IN
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              {openDecCount > 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold">
                                  ⚠ {openDecCount} dec.
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-bold">
                                  ✓ Gotowe
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-2 text-right whitespace-nowrap space-x-2">
                              {s.isAutoBuiltSchema && !compiledSchemas[s.supplierKey] && (
                                <button
                                  type="button"
                                  disabled={buildingSchemas}
                                  onClick={() => void handleCompileSingleSupplier(s)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100 hover:bg-purple-200 border border-purple-300 text-purple-900 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                  title="Utwórz osobny schemat AI dla tej firmy"
                                >
                                  {buildingSingleKey === s.supplierKey ? (
                                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-2.5 h-2.5" />
                                  )}
                                  AI
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSupplierKey(isExpanded ? null : s.supplierKey)
                                }
                                className="text-[10px] font-bold text-slate-700 hover:underline cursor-pointer"
                              >
                                {isExpanded ? 'Zwiń' : 'Podgląd'}
                              </button>
                              {(renderSchemaDiscoveryModal || onSelectSingleSupplier) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (renderSchemaDiscoveryModal) {
                                      setDiscoverySupplierKey(s.supplierKey);
                                    } else if (onSelectSingleSupplier) {
                                      onSelectSingleSupplier(s.supplierKey);
                                      onClose();
                                    }
                                  }}
                                  className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                                >
                                  Schemat →
                                </button>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/90">
                              <td colSpan={10} className="px-4 py-3 text-[11px] space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="font-bold text-slate-900">
                                    Co widzę dla: {s.supplierName} (schemat: {s.schemaUsed.schemaName} v{s.schemaUsed.version}
                                    {s.isAutoBuiltSchema ? ' · auto-utworzony' : ''})
                                  </div>
                                  <div className="text-[10px] text-slate-600">
                                    FV: <strong>{s.invoices.length}</strong> · WZ/dok. wspierające:{' '}
                                    <strong>{s.supportingDocs.length}</strong> · Umowy/protokoły:{' '}
                                    <strong>{s.contractDocs.length}</strong>
                                  </div>
                                </div>
                                {unfilledContract && (
                                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-amber-950 font-semibold">
                                    ⚠ Umowa dla tej firmy jest nieuzupełnionym wzorem (brak stawek jednostkowych lub limitu netto). Dlatego podstawa wynosi „brak wyceny” i kwota {fmtPln(s.runResult.summary.totalInvoiceNet)} nie jest porównywana do rabatu.
                                  </div>
                                )}

                                <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="font-extrabold text-purple-950 flex items-center gap-1.5">
                                      <Sparkles className="w-3.5 h-3.5 text-purple-700" />
                                      Zasady rozliczania: {s.schemaUsed.schemaName} (v{s.schemaUsed.version})
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                                      {(s.schemaUsed.streams ?? [])
                                        .filter((st) => st.enabled !== false)
                                        .map((st) => (
                                          <span
                                            key={st.id}
                                            className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 font-semibold"
                                          >
                                            {st.label}
                                          </span>
                                        ))}
                                    </div>
                                  </div>
                                  <div className="text-[11px] text-purple-900 leading-relaxed">
                                    {aiReplyByKey[s.supplierKey] ||
                                      s.schemaUsed.aiRationale ||
                                      s.schemaUsed.verbalGuidelines ||
                                      'Wybierz poniżej zasady łączenia dokumentów dla tej firmy (zapisują się natychmiast).'}
                                  </div>

                                  {/* Dynamiczne pytania dopasowane przez AI do TEJ firmy (lub kontekstowe opcje bez pytań o WZ, gdy brak WZ) */}
                                  {(() => {
                                    const aiQuestions = wizardQuestionsByKey[s.supplierKey] ?? [];
                                    const hasSupportingWz = s.supportingDocs.length > 0;
                                    if (aiQuestions.length > 0) {
                                      return (
                                        <div className="space-y-2">
                                          {aiQuestions.map((q, qIdx) => {
                                            const selectedVal =
                                              wizardAnswersByKey[s.supplierKey]?.[q.id] ??
                                              q.options.find((o) => o.recommended)?.value ??
                                              q.options[0]?.value;
                                            return (
                                              <div
                                                key={q.id}
                                                className="rounded-lg border border-purple-200 bg-white p-2.5 space-y-1.5"
                                              >
                                                <div className="text-[10px] font-extrabold text-slate-900">
                                                  {qIdx + 1}. {q.title}
                                                </div>
                                                {q.explanationPl && (
                                                  <div className="text-[10px] text-slate-500">
                                                    {q.explanationPl}
                                                  </div>
                                                )}
                                                <div className="flex flex-wrap gap-1.5">
                                                  {q.options.map((opt) => {
                                                    const active = selectedVal === opt.value;
                                                    return (
                                                      <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() =>
                                                          handleSelectDynamicOption(s, q, opt)
                                                        }
                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                                                          active
                                                            ? 'border-purple-600 bg-purple-600 text-white shadow-2xs'
                                                            : opt.recommended
                                                              ? 'border-purple-300 bg-purple-50 text-purple-900 hover:border-purple-500'
                                                              : 'border-slate-200 bg-slate-50 hover:border-purple-300 text-slate-700'
                                                        }`}
                                                      >
                                                        <span>{opt.label}</span>
                                                        {opt.recommended && (
                                                          <span
                                                            className={`px-1 py-0.2 rounded text-[9px] font-extrabold ${
                                                              active
                                                                ? 'bg-white/20 text-white'
                                                                : 'bg-emerald-100 text-emerald-800'
                                                            }`}
                                                          >
                                                            Polecane
                                                          </span>
                                                        )}
                                                      </button>
                                                    );
                                                  })}
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      );
                                    }

                                    return (
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                        {hasSupportingWz && (
                                          <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
                                            <div className="text-[10px] font-extrabold text-slate-800">
                                              1. Jak łączyć dokumenty WZ z fakturą?
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                              {(
                                                [
                                                  { value: 'BY_SITE_POOL', label: 'Pula całej budowy' },
                                                  { value: 'BY_EXPLICIT_WZ_NUMBERS', label: 'Po nr WZ z faktury' },
                                                  { value: 'HYBRID', label: 'Nr WZ + pula budowy' },
                                                ] as const
                                              ).map((opt) => {
                                                const active = s.schemaUsed.documentLinking === opt.value;
                                                return (
                                                  <button
                                                    key={opt.value}
                                                    type="button"
                                                    onClick={() =>
                                                      applyInlineSchemaRule(s, { documentLinking: opt.value })
                                                    }
                                                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                                                      active
                                                        ? 'border-purple-600 bg-purple-600 text-white shadow-2xs'
                                                        : 'border-slate-200 bg-slate-50 hover:border-purple-300 text-slate-700'
                                                    }`}
                                                  >
                                                    {opt.label}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        )}

                                        {s.contractDocs.length > 0 && (() => {
                                          const firstCd = s.contractDocs[0];
                                          const currentProto: ContractProtocolPolicy =
                                            protocolOverrides[firstCd.meta.documentId] ??
                                            firstCd.protocolPolicy ??
                                            'WARN';
                                          return (
                                            <div className="rounded-lg border border-amber-200 bg-white p-2.5 space-y-1.5">
                                              <div className="text-[10px] font-extrabold text-slate-800">
                                                {hasSupportingWz ? '3' : '1'}. Czy do rozliczenia faktury z Umowy wymagać Protokołu Odbioru?
                                              </div>
                                              <div className="flex flex-wrap gap-1.5">
                                                {(
                                                  [
                                                    { value: 'NONE', label: 'Nie — wystarczy sama Umowa i FV' },
                                                    { value: 'WARN', label: 'Przypominaj (nie blokuj wypłaty)' },
                                                    { value: 'REQUIRED', label: 'Tak — wymagaj skanu Protokołu' },
                                                  ] as const
                                                ).map((opt) => {
                                                  const active = currentProto === opt.value;
                                                  return (
                                                    <button
                                                      key={opt.value}
                                                      type="button"
                                                      onClick={() =>
                                                        applyInlineSchemaRule(s, { protocolPolicy: opt.value })
                                                      }
                                                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                                                        active
                                                          ? 'border-amber-600 bg-amber-600 text-white shadow-2xs'
                                                          : 'border-slate-200 bg-slate-50 hover:border-amber-300 text-slate-700'
                                                      }`}
                                                    >
                                                      {opt.label}
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                          );
                                        })()}

                                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
                                          <div className="text-[10px] font-extrabold text-slate-800">
                                            2. Jak traktować różnice cen na fakturze?
                                          </div>
                                          <div className="flex flex-wrap gap-1.5">
                                            {(
                                              [
                                                { value: 'WZ_CAN_BE_HIGHER', label: 'Rabat OK, drożej = alert' },
                                                { value: 'STRICT_1_TO_1', label: 'Ceny dokładnie 1:1' },
                                                { value: 'ALLOW_VARIANCE_PCT', label: 'Tolerancja 5%' },
                                              ] as const
                                            ).map((opt) => {
                                              const active = s.schemaUsed.pricePolicy.mode === opt.value;
                                              return (
                                                <button
                                                  key={opt.value}
                                                  type="button"
                                                  onClick={() =>
                                                    applyInlineSchemaRule(s, { priceMode: opt.value })
                                                  }
                                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                                                    active
                                                      ? 'border-purple-600 bg-purple-600 text-white shadow-2xs'
                                                      : 'border-slate-200 bg-slate-50 hover:border-purple-300 text-slate-700'
                                                  }`}
                                                >
                                                  {opt.label}
                                                </button>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })()}

                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    <input
                                      type="text"
                                      value={schemaHintsByKey[s.supplierKey] ?? ''}
                                      onChange={(e) =>
                                        setSchemaHintsByKey((prev) => ({
                                          ...prev,
                                          [s.supplierKey]: e.target.value,
                                        }))
                                      }
                                      placeholder="Dodatkowa podpowiedź dla AI (opcjonalnie, np. ignoruj transport)…"
                                      className="flex-1 min-w-[200px] rounded-lg border border-purple-300 bg-white px-2.5 py-1.5 text-[11px] focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    />
                                    <button
                                      type="button"
                                      disabled={buildingSchemas}
                                      onClick={() => void handleCompileSingleSupplier(s)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-[10px] font-bold cursor-pointer shrink-0"
                                    >
                                      {buildingSingleKey === s.supplierKey ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Sparkles className="w-3 h-3" />
                                      )}
                                      Przelicz z AI
                                    </button>
                                  </div>
                                </div>

                                {filteredSuppliers.length > 1 && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                                    <span className="text-[10px] font-bold text-slate-500">
                                      Przegląd schematów firm: {sIdx + 1} / {filteredSuppliers.length}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {sIdx > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedSupplierKey(
                                              filteredSuppliers[sIdx - 1].supplierKey
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
                                        >
                                          <ArrowLeft className="w-3 h-3" />
                                          Poprzednia firma
                                        </button>
                                      )}
                                      {sIdx < filteredSuppliers.length - 1 ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedSupplierKey(
                                              filteredSuppliers[sIdx + 1].supplierKey
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                                        >
                                          Następna firma ({sIdx + 2}/{filteredSuppliers.length})
                                          <ArrowRight className="w-3 h-3" />
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => requestGoToStep(2)}
                                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                                        >
                                          Wszystkie sprawdzone → Decyzje
                                          <ArrowRight className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-1">
                                    <div className="text-[10px] font-bold uppercase text-slate-500">
                                      Faktury ({s.invoices.length})
                                    </div>
                                    {s.invoices.map((inv) => (
                                      <div key={inv.meta.documentId} className="flex justify-between gap-2">
                                        <span className="font-mono font-bold truncate">{inv.dokument.numer}</span>
                                        <span className="font-mono shrink-0">{fmtPln(inv.podsumowanie?.razemNetto)}</span>
                                      </div>
                                    ))}
                                  </div>
                                  <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-1">
                                    <div className="text-[10px] font-bold uppercase text-slate-500">
                                      Dokumenty bazowe / umowy ({s.supportingDocs.length + s.contractDocs.length})
                                    </div>
                                    {s.supportingDocs.slice(0, 5).map((wz) => (
                                      <div key={wz.meta.documentId} className="flex justify-between gap-2">
                                        <span className="font-mono truncate">{wz.dokument.typ}: {wz.dokument.numer}</span>
                                        <span className="font-mono shrink-0">{fmtPln(wz.podsumowanie?.razemNetto)}</span>
                                      </div>
                                    ))}
                                    {s.contractDocs.map((c) => (
                                      <div key={c.meta.documentId} className="flex justify-between gap-2 text-indigo-900">
                                        <span className="font-mono truncate">{c.dokument.typ}: {c.dokument.numer}</span>
                                        <span className="font-mono shrink-0">
                                          {c.warunkiFinansowe?.limitKwotyNetto != null
                                            ? fmtPln(c.warunkiFinansowe.limitKwotyNetto)
                                            : 'brak stawek'}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 2: Only decisions needing human confirmation */}
          {step === 2 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Decyzje Biura ({pendingDecisionsCount} otwartych z {batch.decisions.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Wszystkie zgodne firmy zostały już wstępnie zatwierdzone — tutaj potwierdzasz tylko wyjątki i przypomnienia z umów.
                  </p>
                </div>
                {pendingDecisionsCount > 0 && (
                  <button
                    type="button"
                    onClick={acknowledgeAllSuggestions}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Zatwierdź wszystkie przypomnienia i rabaty
                  </button>
                )}
              </div>

              {batch.decisions.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-1">
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                  <div className="font-bold text-emerald-950">Brak wyjątków do potwierdzenia!</div>
                  <div className="text-[11px] text-emerald-800">
                    Przejdź do kroku 3, aby wygenerować 1 zbiorczy raport budowy dla Dyrekcji.
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {batch.decisions.map((d) => {
                    const isAck = acknowledgedDecisionIds.has(d.id);
                    const isExcluded = excludedSupplierKeys.has(d.supplierKey);
                    const isProto = d.kind === 'PROTOCOL_REMINDER' || d.kind === 'PROTOCOL_BLOCKING';
                    return (
                      <div
                        key={d.id}
                        className={`rounded-xl border p-3.5 flex flex-col gap-2 ${
                          isExcluded
                            ? 'bg-slate-50 border-slate-200 opacity-60'
                            : isAck
                              ? 'bg-emerald-50/70 border-emerald-200'
                              : isProto
                                ? 'bg-amber-50/70 border-amber-300'
                                : 'bg-rose-50/50 border-rose-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            {isAck ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  isProto ? 'text-amber-600' : 'text-rose-600'
                                }`}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900">{d.titlePl}</div>
                              <p className="text-[11px] text-slate-700 leading-snug mt-0.5">
                                {d.detailPl}
                              </p>
                            </div>
                          </div>
                          {isExcluded && (
                            <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold shrink-0">
                              Wyłączono z paczki
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pl-6">
                          {isProto && d.contractDocumentId ? (
                            <>
                              <button
                                type="button"
                                onClick={() => acknowledgeDecision(d.id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                ✓ Wystarczy — rozlicz bez protokołu
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetContractProtocolPolicy(
                                    d.contractDocumentId!,
                                    'NONE',
                                    d.id
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-semibold cursor-pointer"
                              >
                                Nie przypominaj więcej dla tej umowy
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleExclude(d.supplierKey)}
                                className="px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-800 text-[11px] font-semibold cursor-pointer"
                              >
                                {isExcluded ? 'Przywróć do paczki' : 'Wstrzymaj tę firmę (czekaj na protokół)'}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => acknowledgeDecision(d.id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                ✓ Akceptuję spięcie
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleExclude(d.supplierKey)}
                                className="px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-800 text-[11px] font-semibold cursor-pointer"
                              >
                                {isExcluded ? 'Przywróć do paczki' : 'Wyłącz z paczki do wyjaśnienia'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {(batch.operationalWarnings?.length ?? 0) > 0 && (
                <details className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-xs">
                  <summary className="font-extrabold text-indigo-950 cursor-pointer select-none">
                    Dodatkowe uwagi z umów, zasad budowy i cen historycznych ({batch.operationalWarnings!.length})
                  </summary>
                  <div className="mt-2 space-y-1.5">
                    {batch.operationalWarnings!.map((w) => (
                      <div
                        key={w.id}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                          w.severity === 'WARNING'
                            ? 'bg-amber-50 border-amber-200 text-amber-950'
                            : 'bg-white border-indigo-200 text-slate-800'
                        }`}
                      >
                        <strong>{w.titlePl}:</strong> {w.detailPl}
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}

          {/* STEP 3: Honest visual preview ("Co widzę") separating priced base vs unpriced contract templates */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Faktury razem (netto)
                  </div>
                  <div className="text-lg font-mono font-black text-slate-900 mt-0.5">
                    {fmtPln(includedTotals.invoiceNet)}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {includedTotals.suppliersCount} firm · {includedTotals.invoiceCount} FV
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Sparowane z bazą (FV vs WZ)
                  </div>
                  <div className="text-lg font-mono font-black text-slate-900 mt-0.5">
                    {fmtPln(includedTotals.pairedInvoiceNet)}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Baza: {fmtPln(includedTotals.pairedBaseNet)}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-emerald-800">
                    Rabaty (tylko z bazy)
                  </div>
                  <div className="text-lg font-mono font-black text-emerald-900 mt-0.5">
                    {fmtPln(includedTotals.discountNet)}
                  </div>
                  <div className="text-[11px] text-emerald-800">
                    Z {fmtPln(includedTotals.pairedBaseNet)} bazy WZ/etapów
                  </div>
                </div>
                <div
                  className={`rounded-xl border p-3 ${
                    includedTotals.unpricedInvoiceNet > 0
                      ? 'border-amber-300 bg-amber-50'
                      : 'border-indigo-200 bg-indigo-50'
                  }`}
                >
                  <div
                    className={`text-[10px] font-bold uppercase ${
                      includedTotals.unpricedInvoiceNet > 0 ? 'text-amber-900' : 'text-indigo-800'
                    }`}
                  >
                    {includedTotals.unpricedInvoiceNet > 0
                      ? 'Bez wycenionej bazy'
                      : 'Paczka plików → Dyrekcja'}
                  </div>
                  <div
                    className={`text-lg font-mono font-black mt-0.5 ${
                      includedTotals.unpricedInvoiceNet > 0 ? 'text-amber-950' : 'text-indigo-950'
                    }`}
                  >
                    {includedTotals.unpricedInvoiceNet > 0
                      ? fmtPln(includedTotals.unpricedInvoiceNet)
                      : `${includedTotals.fileCount} plików`}
                  </div>
                  <div
                    className={`text-[11px] ${
                      includedTotals.unpricedInvoiceNet > 0 ? 'text-amber-800' : 'text-indigo-800'
                    }`}
                  >
                    {includedTotals.unpricedInvoiceNet > 0
                      ? `${includedTotals.unpricedSuppliersCount} firm (np. wzór bez stawek)`
                      : `w tym ${includedTotals.contractCount} umów w chmurze`}
                  </div>
                </div>
              </div>

              {includedTotals.unpricedInvoiceNet > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-950 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Podsumowanie całej budowy: kwota <strong>{fmtPln(includedTotals.unpricedInvoiceNet)}</strong> nie ma jeszcze wycenionej bazy (np. nieuzupełniony wzór umowy bez stawek za m²), dlatego <strong>nie jest liczona jako rabat ani strata</strong>. Rabat <strong>{fmtPln(includedTotals.discountNet)}</strong> dotyczy wyłącznie faktur sparowanych z wycenioną bazą ({fmtPln(includedTotals.pairedInvoiceNet)} vs {fmtPln(includedTotals.pairedBaseNet)}).
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-100 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
                  <span className="text-[10px] font-extrabold uppercase text-slate-600">
                    Stół rozliczenia — wybierz firmę, aby zobaczyć jej dane i brakujące punkty ({includedSuppliers.length})
                  </span>
                </div>
                <div className="px-3 pt-2.5 pb-2 border-b border-slate-100 flex flex-wrap gap-1.5">
                  {includedSuppliers.map((s, idx) => {
                    const activeKey =
                      previewSupplierKey &&
                      includedSuppliers.some((x) => x.supplierKey === previewSupplierKey)
                        ? previewSupplierKey
                        : includedSuppliers[0]?.supplierKey;
                    const isActive = s.supplierKey === activeKey || (!activeKey && idx === 0);
                    return (
                      <button
                        key={s.supplierKey}
                        type="button"
                        onClick={() => setPreviewSupplierKey(s.supplierKey)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {s.supplierName.length > 26
                          ? `${s.supplierName.slice(0, 26)}…`
                          : s.supplierName}{' '}
                        <span className={isActive ? 'text-slate-300 font-mono' : 'text-slate-500 font-mono'}>
                          ({fmtPln(s.runResult.summary.totalInvoiceNet)})
                        </span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const activeSup =
                    includedSuppliers.find((s) => s.supplierKey === previewSupplierKey) ??
                    includedSuppliers[0];
                  if (!activeSup) return null;
                  const lines = activeSup.runResult.lineMatches ?? [];
                  const alerts = activeSup.runResult.missingWzAlerts ?? [];
                  const remWz = activeSup.runResult.openWzRemainders ?? [];
                  const supSum = activeSup.runResult.summary;
                  const supHasPricedBase = (supSum.totalWzMatchedNet ?? 0) > 0;
                  const supDiff =
                    Math.round(
                      ((supSum.totalInvoiceNet ?? 0) - (supSum.totalWzMatchedNet ?? 0)) * 100
                    ) / 100;
                  const supContracts: ContextDocumentRecord[] = siteContextDocs
                    .filter((c) => activeSup.contextDocIds.includes(c.meta.documentId))
                    .map((c) => localContextOverrides[c.meta.documentId] ?? c);
                  const supContractProgress = batch.contractProgress.filter((cp) =>
                    supContracts.some((c) => c.meta.documentId === cp.contractDocumentId)
                  );
                  const supMissingContractFields = supContracts.flatMap((ctx) =>
                    normalizeContractBlankFields(ctx)
                      .filter((bf) => !bf.value || !bf.value.trim())
                      .map((bf) => ({ ctx, field: bf }))
                  );
                  return (
                    <div className="p-3.5 space-y-3 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-black text-slate-900 text-xs">{activeSup.supplierName}</span>
                          <span className="ml-2 text-[10px] text-slate-500">
                            {activeSup.streamLabelPl} · {activeSup.schemaUsed.schemaName} v
                            {activeSup.schemaUsed.version}
                          </span>
                        </div>
                        {(renderFullDesk || onSelectSingleSupplier) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (renderFullDesk) {
                                setFullDeskSupplierKey(activeSup.supplierKey);
                              } else if (onSelectSingleSupplier) {
                                onSelectSingleSupplier(activeSup.supplierKey);
                                onClose();
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10px] font-bold cursor-pointer"
                          >
                            Otwórz pełny stół ze skanami →
                          </button>
                        )}
                      </div>

                      {/* Dane finansowe WYŁĄCZNIE dla wybranej firmy */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Faktury tej firmy (netto)
                          </div>
                          <div className="text-sm font-mono font-black text-slate-900 mt-0.5">
                            {fmtPln(supSum.totalInvoiceNet)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {activeSup.invoices.length} FV · {lines.length} poz.
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Baza tej firmy ({supContracts.length > 0 ? 'Umowa' : 'WZ'})
                          </div>
                          <div className="text-sm font-mono font-black text-slate-900 mt-0.5">
                            {supHasPricedBase
                              ? fmtPln(supSum.totalWzMatchedNet)
                              : supContracts.length > 0
                                ? 'brak wyceny'
                                : 'brak spięcia'}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {supContracts.length > 0
                              ? `${supContracts.length} umów / protokołów`
                              : `${activeSup.supportingDocs.length} WZ / wydań`}
                          </div>
                        </div>
                        <div
                          className={`rounded-lg border px-2.5 py-2 ${
                            !supHasPricedBase
                              ? 'border-amber-200 bg-amber-50'
                              : supDiff <= 0
                                ? 'border-emerald-200 bg-emerald-50'
                                : 'border-red-200 bg-red-50'
                          }`}
                        >
                          <div className="text-[10px] font-bold uppercase text-slate-600">
                            {!supHasPricedBase
                              ? 'Bez wycenionej bazy'
                              : supDiff <= 0
                                ? 'Rabat tej firmy'
                                : 'Różnica na FV'}
                          </div>
                          <div
                            className={`text-sm font-mono font-black mt-0.5 ${
                              !supHasPricedBase
                                ? 'text-amber-900'
                                : supDiff <= 0
                                  ? 'text-emerald-800'
                                  : 'text-red-700'
                            }`}
                          >
                            {!supHasPricedBase
                              ? fmtPln(supSum.totalInvoiceNet)
                              : supDiff <= 0
                                ? fmtPln(Math.abs(supDiff))
                                : `+${fmtPln(supDiff)}`}
                          </div>
                          <div className="text-[10px] text-slate-600">
                            {!supHasPricedBase
                              ? supContracts.length > 0
                                ? 'Uzupełnij stawki w umowie'
                                : activeSup.supportingDocs.length > 0
                                  ? 'Brak spiętych WZ — sprawdź schemat łączenia'
                                  : 'Brak dokumentów bazowych (WZ / umowy)'
                              : supDiff <= 0
                                ? 'FV tańsza lub równa bazie'
                                : 'FV droższa od bazy'}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Brakujące punkty / alerty
                          </div>
                          <div className="text-sm font-mono font-black text-slate-900 mt-0.5">
                            {supMissingContractFields.length + alerts.length}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {supMissingContractFields.length > 0
                              ? `${supMissingContractFields.length} pól do uzupełnienia w umowie`
                              : alerts.length > 0
                                ? `${alerts.length} alertów WZ`
                                : 'Komplet danych'}
                          </div>
                        </div>
                      </div>

                      {/* Postęp umowy TEJ firmy */}
                      {supContractProgress.length > 0 && (
                        <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2 space-y-1">
                          <div className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-indigo-600" />
                            Postęp umowy dla tej firmy
                          </div>
                          {supContractProgress.map((cp) => (
                            <div
                              key={cp.contractDocumentId}
                              className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div>
                                Umowa <span className="font-mono font-bold">{cp.contractNumber}</span> — rozliczono{' '}
                                <strong>
                                  {cp.settledStagesCount}/{cp.totalStagesCount}
                                </strong>{' '}
                                etapów
                              </div>
                              <div className="font-mono text-indigo-900 font-bold">
                                {cp.totalContractNet && cp.totalContractNet > 0
                                  ? `pozostało ${cp.remainingStagesCount} etapów (${fmtPln(cp.remainingNet)})`
                                  : `pozostało ${cp.remainingStagesCount} etapów (brak stawek we wzorze)`}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Brakujące punkty w umowie TEJ firmy + celownik podświetlający miejsce na dokumencie */}
                      {supMissingContractFields.length > 0 && (
                        <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-extrabold text-amber-950 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                              Brakujące punkty w umowie ({supMissingContractFields.length}) — kliknij celownik, aby wskazać w dokumencie i uzupełnić
                            </div>
                            {supContracts[0] && (
                              <button
                                type="button"
                                onClick={() =>
                                  setComparatorModalState({
                                    record: supContracts[0],
                                    focusFieldId: supMissingContractFields[0]?.field.id ?? null,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold cursor-pointer"
                              >
                                <Crosshair className="w-3 h-3" />
                                Uzupełnij umowę z podglądem
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {supMissingContractFields.map(({ ctx, field }) => (
                              <div
                                key={`${ctx.meta.documentId}_${field.id}`}
                                className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-white px-2.5 py-1.5"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">
                                    {field.label}
                                  </div>
                                  {field.paragraf && (
                                    <div className="text-[10px] text-slate-500 font-mono truncate">
                                      {field.paragraf}
                                    </div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setComparatorModalState({
                                      record: ctx,
                                      focusFieldId: field.id,
                                    })
                                  }
                                  title="Pokaż to miejsce na dokumencie umowy i uzupełnij"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10px] font-bold shrink-0 cursor-pointer"
                                >
                                  <Crosshair className="w-3 h-3" />
                                  Pokaż
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {lines.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-slate-600">
                          Brak pozycji faktur do wyświetlenia dla tej firmy.
                        </div>
                      ) : (
                        <div className="rounded-lg border border-slate-200 overflow-x-auto">
                          <table className="w-full text-[11px] border-collapse">
                            <thead className="bg-slate-50 text-slate-600">
                              <tr>
                                <th className="px-2.5 py-1.5 text-left">FV / Pozycja</th>
                                <th className="px-2 py-1.5 text-right">Ilość FV</th>
                                <th className="px-2 py-1.5 text-right">FV netto</th>
                                <th className="px-2 py-1.5 text-right">Baza WZ/umowa</th>
                                <th className="px-2 py-1.5 text-right">Różnica</th>
                                <th className="px-2.5 py-1.5 text-left">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {lines.map((m) => {
                                const invVal = Number(m.invoiceNetValue ?? 0);
                                const wzVal = Number(m.wzTotalNetMatched ?? 0);
                                const hasBase = wzVal > 0;
                                const diff = Math.round((invVal - wzVal) * 100) / 100;
                                return (
                                  <tr key={m.id} className="hover:bg-slate-50">
                                    <td className="px-2.5 py-1.5">
                                      <div className="font-bold text-slate-900">{m.invoiceProductName}</div>
                                      <div className="text-[10px] text-slate-500 font-mono">
                                        {m.invoiceNumber} · Lp {m.invoiceLineLp}
                                        {m.wzSources.length > 0
                                          ? ` · ${m.wzSources.map((w) => w.wzNumber).join(', ')}`
                                          : ''}
                                      </div>
                                    </td>
                                    <td className="px-2 py-1.5 text-right font-mono whitespace-nowrap">
                                      {m.invoiceQuantity} {m.invoiceUnit}
                                    </td>
                                    <td className="px-2 py-1.5 text-right font-mono font-bold whitespace-nowrap">
                                      {fmtPln(m.invoiceNetValue)}
                                    </td>
                                    <td className="px-2 py-1.5 text-right font-mono whitespace-nowrap">
                                      {hasBase ? fmtPln(m.wzTotalNetMatched) : <span className="text-amber-700 font-sans font-bold text-[10px]">brak bazy</span>}
                                    </td>
                                    <td
                                      className={`px-2 py-1.5 text-right font-mono font-bold whitespace-nowrap ${
                                        !hasBase
                                          ? 'text-slate-400'
                                          : diff < -0.02
                                            ? 'text-emerald-700'
                                            : diff > 0.02
                                              ? 'text-rose-700'
                                              : 'text-slate-500'
                                      }`}
                                    >
                                      {!hasBase ? '—' : diff === 0 ? '0,00 zł' : `${diff > 0 ? '+' : ''}${fmtPln(diff)}`}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-[10px]">
                                      <span
                                        className={`px-1.5 py-0.5 rounded font-bold border ${
                                          m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT'
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                            : 'bg-amber-50 text-amber-900 border-amber-200'
                                        }`}
                                      >
                                        {m.status === 'MATCHED_WITH_DISCOUNT'
                                          ? 'Rabat'
                                          : m.status === 'MATCHED_OK'
                                            ? 'Zgodne'
                                            : 'Do sprawdzenia'}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {(alerts.length > 0 || remWz.length > 0) && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[10px] text-amber-950 space-y-1">
                          {alerts.map((a, i) => (
                            <div key={i}>
                              ⚠ <strong>{a.missingWzNumber}:</strong> {a.messagePl}
                            </div>
                          ))}
                          {remWz.length > 0 && (
                            <div>
                              Niesparowane pozycje WZ na stole: <strong>{remWz.length}</strong> (
                              {remWz
                                .slice(0, 4)
                                .map((r) => `${r.wzNumber} (${fmtPln(r.remainingNetValue)})`)
                                .join(', ')}
                              {remWz.length > 4 ? '…' : ''})
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* STEP 4: Save, Sign as Biuro & Send 1 Collective Report to Dyrekcja */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-950">
                <div className="space-y-0.5">
                  <div className="font-extrabold">Co podpisujesz w tej paczce:</div>
                  <div>
                    <strong>{includedTotals.suppliersCount}</strong> firm ·{' '}
                    <strong>{fmtPln(includedTotals.invoiceNet)}</strong> FV netto · Rabat z bazy:{' '}
                    <strong className="text-emerald-700">{fmtPln(includedTotals.discountNet)}</strong>
                    {includedTotals.unpricedInvoiceNet > 0 ? (
                      <>
                        {' '}
                        · Bez wycenionej bazy:{' '}
                        <strong className="text-amber-800">
                          {fmtPln(includedTotals.unpricedInvoiceNet)}
                        </strong>
                      </>
                    ) : null}{' '}
                    · <strong>{includedTotals.fileCount}</strong> oryginalnych plików
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-2.5 py-1 rounded-lg border border-indigo-300 bg-white hover:bg-indigo-100 text-indigo-800 font-bold cursor-pointer"
                >
                  ← Wróć do stołu
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-extrabold text-slate-900">
                    Odbiorca paczki w Dyrekcji
                  </label>
                  <select
                    value={selectedRecipientUid}
                    onChange={(e) => setSelectedRecipientUid(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    <option value="">— Widoczne dla Dyrekcji / Zarządu —</option>
                    {recipients.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} {u.roleName ? `(${u.roleName})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-extrabold text-slate-900">
                    Notatka Biura do raportu (opcjonalnie)
                  </label>
                  <input
                    type="text"
                    value={biuroNote}
                    onChange={(e) => setBiuroNote(e.target.value)}
                    placeholder="np. Testbud rozliczony bez protokołu — zaakceptowano kwotę z FV"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="md:col-span-2 space-y-1.5">
                  <label className="block text-[11px] font-extrabold text-slate-900">
                    Na co zwrócić uwagę w raporcie AI dla Dyrekcji? (opcjonalnie)
                  </label>
                  <input
                    type="text"
                    value={reportFocusPrompt}
                    onChange={(e) => setReportFocusPrompt(e.target.value)}
                    placeholder="np. Podkreśl różnice na materiałach i brak stawek we wzorze umowy Testbud"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <label className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={signConfirmed}
                  onChange={(e) => setSignConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 cursor-pointer accent-emerald-600"
                />
                <div className="text-[11px] text-emerald-950 space-y-0.5">
                  <div className="font-extrabold">
                    Potwierdzam gotowość paczki do podglądu raportu AI jako {activeOperator.name} (BIURO)
                  </div>
                  <div className="text-emerald-800">
                    Zaznaczenie odblokowuje przycisk podglądu raportu AI. Faktyczny podpis i wysyłka do Dyrekcji nastąpi dopiero po kliknięciu <strong>„Wyślij do Dyrekcji i zakończ”</strong> w oknie podglądu raportu.
                  </div>
                </div>
              </label>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            {step > 1 ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep((s) => (s === 4 ? 3 : s === 3 ? 2 : 1))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Wstecz
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Zamknij
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {step < 4 ? (() => {
              const activeExpandedIdx =
                step === 1 && expandedSupplierKey
                  ? filteredSuppliers.findIndex((s) => s.supplierKey === expandedSupplierKey)
                  : -1;
              const hasNextCompanyInStep1 =
                step === 1 &&
                activeExpandedIdx >= 0 &&
                activeExpandedIdx < filteredSuppliers.length - 1;
              return (
                <>
                  {hasNextCompanyInStep1 ? (
                    <button
                      type="button"
                      disabled={submitting || buildingSchemas}
                      onClick={() =>
                        setExpandedSupplierKey(
                          filteredSuppliers[activeExpandedIdx + 1].supplierKey
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Następna firma ({activeExpandedIdx + 2}/{filteredSuppliers.length})
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting || buildingSchemas}
                      onClick={() => requestGoToStep(step === 1 ? 2 : step === 2 ? 3 : 4)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {step === 1
                        ? pendingDecisionsCount > 0
                          ? `Przejdź do decyzji (${pendingDecisionsCount})`
                          : 'Przejdź do podglądu'
                        : step === 2
                          ? 'Podgląd („co widzę”)'
                          : 'Przejdź do zapisu i podpisu'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              );
            })() : (
              <>
                <button
                  type="button"
                  disabled={submitting || includedSuppliers.length === 0}
                  onClick={() => void handleSubmit(true)}
                  className={
                    signConfirmed
                      ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 text-xs font-bold cursor-pointer'
                      : 'inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer'
                  }
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Zapisz roboczo (bez wysyłki)
                </button>
                <button
                  type="button"
                  disabled={submitting || includedSuppliers.length === 0 || !signConfirmed}
                  onClick={() => void handleSubmit(false)}
                  className={
                    signConfirmed
                      ? 'inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-extrabold shadow-xs cursor-pointer'
                      : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 text-emerald-900 text-xs font-bold cursor-pointer'
                  }
                  title="Wymaga zaznaczenia potwierdzenia powyżej"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Wygeneruj raport AI do podglądu →
                </button>
              </>
            )}
          </div>
        </footer>
      </div>

      {/* In-wizard friendly 3-step AI schema creator modal */}
      {discoverySupplierKey && renderSchemaDiscoveryModal && (() => {
        const targetSup = batch.suppliers.find((s) => s.supplierKey === discoverySupplierKey);
        if (!targetSup) return null;
        return renderSchemaDiscoveryModal({
          supplier: targetSup,
          onCloseModal: () => setDiscoverySupplierKey(null),
          onSaved: (schema) => {
            setCompiledSchemas((prev) => ({ ...prev, [targetSup.supplierKey]: schema }));
            onSaveSchema?.(schema);
            setDiscoverySupplierKey(null);
            setSubmitStatus(`✅ Zapisano schemat AI dla: ${targetSup.supplierName}.`);
            setTimeout(() => setSubmitStatus(null), 4000);
          },
        });
      })()}

      {/* In-wizard full desk overlay so opening scans never closes the wizard! */}
      {fullDeskSupplierKey && renderFullDesk && (() => {
        const targetSup = batch.suppliers.find((s) => s.supplierKey === fullDeskSupplierKey);
        if (!targetSup) return null;
        return (
          <div
            className="fixed inset-0 z-[150] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setFullDeskSupplierKey(null);
            }}
          >
            <div className="bg-white w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
              <header className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                    Pełny stół ze skanami: {targetSup.supplierName}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Po zamknięciu wrócisz dokładnie do tego samego kroku kreatora budowy.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFullDeskSupplierKey(null)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  Wróć do kreatora
                </button>
              </header>
              <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                {renderFullDesk(targetSup)}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Friendly confirmation dialog so new users never accidentally skip AI schemas */}
      {askCreateSchemasTargetStep !== null && (
        <div className="fixed inset-0 z-[140] bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-purple-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <span className="p-2 rounded-xl bg-purple-100 text-purple-700 shrink-0">
                <Sparkles className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <h4 className="text-sm font-black text-slate-900">
                  {newSchemaSuppliers.length}{' '}
                  {newSchemaSuppliers.length === 1
                    ? 'nowa firma nie ma'
                    : 'nowe firmy nie mają'}{' '}
                  jeszcze schematu AI
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Utworzenie schematów AI pozwala dokładniej powiązać dokumenty i zapisuje się na stałe dla kolejnych miesięcy. Czy chcesz utworzyć je teraz przed przejściem dalej?
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = askCreateSchemasTargetStep;
                  setSkippedSchemaPrompt(true);
                  setAskCreateSchemasTargetStep(null);
                  setStep(target);
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Pomiń (użyj wstępnego)
              </button>
              <button
                type="button"
                onClick={() => void handleCompileAllNewSchemas(askCreateSchemasTargetStep)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Utwórz schematy AI teraz
              </button>
            </div>
          </div>
        </div>
      )}
      {comparatorModalState && (
        <ContractComparatorModal
          open={Boolean(comparatorModalState)}
          onClose={() => setComparatorModalState(null)}
          record={comparatorModalState.record}
          constructionSites={constructionSites}
          canManageTemplates
          isFieldOnly={false}
          getAuthToken={getAuthToken}
          initialWizardStep={2}
          initialFocusFieldId={comparatorModalState.focusFieldId ?? null}
          onRecordUpdated={(updated) => {
            setLocalContextOverrides((prev) => ({
              ...prev,
              [updated.meta.documentId]: updated,
            }));
          }}
        />
      )}
    </div>
  );
}
