'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Building2,
  CheckCheck,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  FileText,
  HardHat,
  Loader2,
  MessageSquare,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Square,
  Store,
  Truck,
  User,
  X,
} from 'lucide-react';
import {
  type CaseWorkflowBucket,
  type CaseWorkflowStatus,
  deduplicateBroadcastMessages,
  deriveCaseWorkflowState,
  formatMessengerCategoryLabel,
  formatMessengerKindLabel,
  isCaseHiddenForCoManager,
  MESSENGER_CASE_CATEGORIES,
} from '@/lib/fintable/messengerHelpers';
import type {
  ConstructionSite,
  IncomingDocumentRecord,
  OperatorProfile,
  OsMessengerCategory,
  OsMessengerContact,
  OsMessengerMessage,
  OsMessengerMessageKind,
} from '@/lib/fintable/types';

export interface PendingMessengerDraft {
  documentId: string;
  siteId?: string;
  siteName?: string;
  nonce: number;
}

interface OsMessengerWorkspaceProps {
  activeOperator: OperatorProfile;
  constructionSites: ConstructionSite[];
  records: IncomingDocumentRecord[];
  getAuthToken?: () => Promise<string | null>;
  pendingDraft?: PendingMessengerDraft | null;
  onConsumePendingDraft?: () => void;
}

function getInitials(name: string): string {
  const cleaned = name.replace(/\([^)]*\)/g, '').trim();
  return (
    cleaned
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || '?'
  );
}

function fmtTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('pl-PL', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

type ContactDepartment =
  | 'MANAGEMENT'
  | 'OFFICE'
  | 'WAREHOUSE'
  | 'SITE_MANAGERS'
  | 'DRIVERS'
  | 'OTHER';
type ContactRoleFilter =
  | 'ALL'
  | 'WITH_APP'
  | 'SITE_MANAGERS'
  | 'MANAGEMENT'
  | 'OFFICE'
  | 'WAREHOUSE'
  | 'DRIVERS'
  | 'OTHER';
type ThreadDocStatus = 'PENDING_SIGNATURE' | 'APPROVED' | 'GENERAL';
type CaseFilter = 'TODO' | 'WAITING' | 'DONE' | 'ALL';

const DEPARTMENT_META: Record<
  ContactDepartment,
  { title: string; shortLabel: string; order: number }
> = {
  MANAGEMENT: { title: '👑 ZARZĄD & DYREKCJA', shortLabel: 'Zarząd', order: 0 },
  OFFICE: { title: '🏢 BIURO & KSIĘGOWOŚĆ', shortLabel: 'Biuro', order: 1 },
  WAREHOUSE: { title: '📦 MAGAZYN & SPRZĘT', shortLabel: 'Magazyn', order: 2 },
  SITE_MANAGERS: { title: '👷 KIEROWNICY BUDÓW', shortLabel: 'Kierownicy', order: 3 },
  DRIVERS: { title: '🚚 KIEROWCY & ZAOPATRZENIE', shortLabel: 'Kierowcy', order: 4 },
  OTHER: { title: '👤 POZOSTALI', shortLabel: 'Pozostali', order: 5 },
};

function classifyDepartment(displayName: string, roleName: string): {
  department: ContactDepartment;
  isWarehouse: boolean;
} {
  const hay = `${displayName} ${roleName}`.toLowerCase();
  const isWarehouse =
    hay.includes('magazyn') ||
    hay.includes('sprzęt') ||
    hay.includes('sprzet') ||
    hay.includes('logist');
  const isOffice =
    hay.includes('biur') ||
    hay.includes('księg') ||
    hay.includes('ksieg') ||
    hay.includes('faktur') ||
    hay.includes('sekretar');
  const isManager =
    hay.includes('kierownik') || hay.includes('manager') || hay.includes('majster');
  const isDriver =
    hay.includes('kierowc') ||
    hay.includes('zaopatrzen') ||
    hay.includes('dostaw') ||
    hay.includes('plac');
  const isManagement =
    hay.includes('szef') ||
    hay.includes('zarząd') ||
    hay.includes('zarzad') ||
    hay.includes('prezes') ||
    hay.includes('dyrektor') ||
    hay.includes('właściciel') ||
    hay.includes('wlasciciel') ||
    hay.includes('przełożon') ||
    hay.includes('przelozon') ||
    hay.includes('owner') ||
    hay.includes('ceo') ||
    hay.includes('admin');

  if (isWarehouse) return { department: 'WAREHOUSE', isWarehouse: true };
  if (isOffice) return { department: 'OFFICE', isWarehouse: false };
  if (isManager) return { department: 'SITE_MANAGERS', isWarehouse: false };
  if (isDriver) return { department: 'DRIVERS', isWarehouse: false };
  if (isManagement) return { department: 'MANAGEMENT', isWarehouse: false };
  return { department: 'OTHER', isWarehouse: false };
}

function shortCardTime(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const now = new Date();
    const isToday =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (isToday) {
      return d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' });
  } catch {
    return iso.slice(11, 16);
  }
}

function inferStatusFromMessages(
  isGeneral: boolean,
  threadMsgs: OsMessengerMessage[]
): ThreadDocStatus {
  if (isGeneral) return 'GENERAL';
  let latestSignActionIdx = -1;
  let latestSignReminderIdx = -1;
  let hasMissingSig = false;

  threadMsgs.forEach((m, idx) => {
    if (m.category === 'MISSING_SIGNATURE') hasMissingSig = true;
    if (m.kind === 'SIGN_REMINDER') latestSignReminderIdx = idx;
    if (m.kind === 'SYSTEM_ACTION') {
      const lower = (m.text || '').toLowerCase();
      if (lower.includes('podpis') || lower.includes('zatwierdz') || lower.includes('zaakcept')) {
        latestSignActionIdx = idx;
      }
    }
  });

  if (latestSignActionIdx > latestSignReminderIdx && latestSignActionIdx >= 0) {
    return 'APPROVED';
  }
  if (latestSignReminderIdx >= 0 || hasMissingSig) {
    return 'PENDING_SIGNATURE';
  }
  return 'PENDING_SIGNATURE';
}

function DepartmentBadgeIcon({
  department,
  isWarehouse,
}: {
  department: ContactDepartment;
  isWarehouse: boolean;
}) {
  if (isWarehouse || department === 'WAREHOUSE') {
    return (
      <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
        <Store className="w-4 h-4" />
      </div>
    );
  }
  if (department === 'OFFICE') {
    return (
      <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
        <Building2 className="w-4 h-4" />
      </div>
    );
  }
  if (department === 'MANAGEMENT') {
    return (
      <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
        <Crown className="w-4 h-4" />
      </div>
    );
  }
  if (department === 'DRIVERS') {
    return (
      <div className="w-9 h-9 rounded-full bg-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
        <Truck className="w-4 h-4" />
      </div>
    );
  }
  if (department === 'SITE_MANAGERS') {
    return (
      <div className="w-9 h-9 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
        <HardHat className="w-4 h-4" />
      </div>
    );
  }
  return (
    <div className="w-9 h-9 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
      <User className="w-4 h-4" />
    </div>
  );
}

interface CaseThread {
  key: string;
  isGeneral: boolean;
  title: string;
  subtitle: string;
  status: ThreadDocStatus;
  workflowStatus: CaseWorkflowStatus;
  bucket: CaseWorkflowBucket;
  isSigned: boolean;
  isDisputed: boolean;
  signedByUid?: string;
  resolvedByName?: string;
  resolvedAction?: 'SIGNED' | 'DISPUTED' | 'REPLIED';
  hasOpenQuestion: boolean;
  latestQuestionCategory?: OsMessengerCategory;
  categoryLabel: string;
  lastSenderLabel: string;
  lastMessageText: string;
  lastMessageAtIso: string;
  unreadCount: number;
  peerUid: string;
  peerName: string;
  peerRole: string;
  documentId?: string;
  documentNumber?: string;
  docType?: string;
  supplierName?: string;
  siteName?: string;
  messages: OsMessengerMessage[];
}

const MANAGER_QUICK_REPLIES = [
  'Towar zgodny, można rozliczać.',
  'Niezgodna ilość / braki w dostawie.',
  'To dotyczy innej budowy.',
  'Proszę o korektę faktury / WZ.',
];

const TOPIC_PILLS: Array<{
  id: OsMessengerCategory;
  label: string;
  kind: OsMessengerMessageKind;
  placeholder: string;
}> = [
  {
    id: 'MISSING_SIGNATURE',
    label: '✍️ Podpis',
    kind: 'SIGN_REMINDER',
    placeholder: 'Proszę o sprawdzenie i podpisanie dokumentu.',
  },
  {
    id: 'QTY_ITEMS_CHECK',
    label: '📦 Ilość / pozycje',
    kind: 'DOC_QUESTION',
    placeholder: 'Proszę wyjaśnić ilość lub pozycje na dokumencie.',
  },
  {
    id: 'PRICE_DISCOUNT_CHECK',
    label: '💰 Cena / rabat',
    kind: 'DOC_QUESTION',
    placeholder: 'Proszę wyjaśnić cenę, rabat lub korektę.',
  },
  {
    id: 'SITE_ASSIGNMENT',
    label: '🏗️ Budowa',
    kind: 'DOC_QUESTION',
    placeholder: 'Czy ten dokument na pewno dotyczy wskazanej budowy?',
  },
  {
    id: 'MISSING_SCAN',
    label: '📷 Skan',
    kind: 'DOC_QUESTION',
    placeholder: 'Proszę dosłać wyraźniejsze zdjęcie / skan dokumentu.',
  },
  {
    id: 'GENERAL_NOTE',
    label: '💬 Inne',
    kind: 'DOC_QUESTION',
    placeholder: 'Proszę o krótkie wyjaśnienie do tego dokumentu.',
  },
];

export const OsMessengerWorkspace: React.FC<OsMessengerWorkspaceProps> = ({
  activeOperator,
  constructionSites,
  records,
  getAuthToken,
  pendingDraft,
  onConsumePendingDraft,
}) => {
  const [currentUserUid, setCurrentUserUid] = useState('');
  const [contacts, setContacts] = useState<OsMessengerContact[]>([]);
  const [messages, setMessages] = useState<OsMessengerMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [mainTab, setMainTab] = useState<'DOCS' | 'PEOPLE'>('DOCS');
  const [caseFilter, setCaseFilter] = useState<CaseFilter>('TODO');
  const [contactSearch, setContactSearch] = useState('');
  const [contactFilter, setContactFilter] = useState<ContactRoleFilter>('ALL');
  const [recipientDeptFilter, setRecipientDeptFilter] = useState<'ALL' | 'ASSIGNED' | ContactDepartment>('ALL');
  const [selectedRecipientUids, setSelectedRecipientUids] = useState<string[]>([]);
  const [activeThreadKey, setActiveThreadKey] = useState<string | null>(null);
  const [activePeerUid, setActivePeerUid] = useState<string | null>(null);
  const [activeDocSession, setActiveDocSession] = useState<string>('ALL');
  const [readThreadKeys, setReadThreadKeys] = useState<Set<string>>(() => new Set());
  const [docSignedOverrides, setDocSignedOverrides] = useState<Record<string, boolean>>({});
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState('');
  const [showTopicPicker, setShowTopicPicker] = useState(false);
  const [quickSigningDocId, setQuickSigningDocId] = useState<string | null>(null);
  const [focusReplyOnOpen, setFocusReplyOnOpen] = useState(false);
  const initialFilterPickedRef = useRef(false);

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [draftKind, setDraftKind] = useState<OsMessengerMessageKind>('TEXT');
  const [selectedCategories, setSelectedCategories] = useState<OsMessengerCategory[]>([]);
  const [transcribedFromVoice, setTranscribedFromVoice] = useState(false);
  const [attachedSiteName, setAttachedSiteName] = useState('');
  const [attachedDocId, setAttachedDocId] = useState('');
  const [sending, setSending] = useState(false);
  const [resolvingAliasKey, setResolvingAliasKey] = useState<string | null>(null);

  const canResolveAliasProposals =
    activeOperator.role === 'BIURO' ||
    activeOperator.role === 'SZEF' ||
    activeOperator.role === 'ZAOPATRZENIE';

  const handleResolveSiteAliasProposal = async (
    proposal: NonNullable<NonNullable<OsMessengerMessage['context']>['siteAliasProposal']>,
    decision: 'ADD_ALIAS' | 'DISMISS'
  ) => {
    setResolvingAliasKey(proposal.proposalKey);
    setErrorMsg(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/sync-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'RESOLVE_SITE_ALIAS_PROPOSAL',
          proposalKey: proposal.proposalKey,
          decision,
          targetSiteId: proposal.targetSiteId,
          targetSiteName: proposal.targetSiteName,
          proposedAlias: proposal.proposedAlias,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        addedAlias?: string | null;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Nie udało się zapisać decyzji o aliasie.');
      }
      setMessages((prev) =>
        prev.filter((msg) => msg.context?.siteAliasProposal?.proposalKey !== proposal.proposalKey)
      );
      setNoticeMsg(
        decision === 'ADD_ALIAS'
          ? `Dopisano alias „${proposal.proposedAlias}” do budowy „${proposal.targetSiteName}” i zamknięto powiadomienie u pozostałych księgowych.`
          : `Odrzucono propozycję aliasu „${proposal.proposedAlias}”.`
      );
      setTimeout(() => setNoticeMsg(null), 5000);
      if (decision === 'ADD_ALIAS' && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pesam-site-alias-added', {
            detail: {
              siteId: proposal.targetSiteId,
              siteName: proposal.targetSiteName,
              alias: proposal.proposedAlias,
            },
          })
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu decyzji o aliasie.');
    } finally {
      setResolvingAliasKey(null);
    }
  };

  // Document preview & signing modal state (Split-View)
  const [docPreviewOpen, setDocPreviewOpen] = useState(false);
  const [docPreviewLoading, setDocPreviewLoading] = useState(false);
  const [docPreviewError, setDocPreviewError] = useState<string | null>(null);
  const [docActionBusy, setDocActionBusy] = useState(false);
  const [previewReplyText, setPreviewReplyText] = useState('');
  const [previewScanUrl, setPreviewScanUrl] = useState<string | null>(null);
  const [previewScanMime, setPreviewScanMime] = useState('');
  const [previewScanLoading, setPreviewScanLoading] = useState(false);
  const [previewScanZoom, setPreviewScanZoom] = useState(1);
  const [docPreview, setDocPreview] = useState<{
    documentId: string;
    docType: string;
    docNumber: string;
    issueDate: string;
    supplierName: string;
    supplierNip: string;
    siteName: string;
    totalNet: number;
    totalVat: number;
    totalGross: number;
    currency: string;
    items: Array<{
      lp: number;
      name: string;
      quantity: number;
      unit: string;
      unitPriceNet: number;
      totalNet: number;
    }>;
    isSigned: boolean;
    isDisputed?: boolean;
    signatureStatus: string;
    signedBy: string;
    signedByUid?: string;
    storagePath?: string;
    driveFileId?: string;
  } | null>(null);

  const openDocumentPreview = async (documentId: string, opts?: { focusDispute?: boolean }) => {
    setDocPreviewOpen(true);
    setDocPreviewLoading(true);
    setDocPreviewError(null);
    setDocPreview(null);
    setPreviewReplyText('');
    setFocusReplyOnOpen(Boolean(opts?.focusDispute));
    setPreviewScanZoom(1);
    setPreviewScanUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setPreviewScanMime('');
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch(
        `/api/fintable/os/messenger/document?documentId=${encodeURIComponent(documentId)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          cache: 'no-store',
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        document?: NonNullable<typeof docPreview>;
        error?: string;
      };
      if (!res.ok || !json.success || !json.document) {
        throw new Error(json.error || 'Nie udało się pobrać podglądu dokumentu.');
      }
      setDocPreview(json.document);

      const fallbackRecord = records.find((r) => r.meta?.documentId === documentId);
      const storagePath =
        json.document.storagePath ||
        (typeof fallbackRecord?.polaDodatkowe?.storagePath === 'string'
          ? fallbackRecord.polaDodatkowe.storagePath
          : '');
      if (storagePath) {
        setPreviewScanLoading(true);
        void (async () => {
          try {
            const pRes = await fetch(
              `/api/shared/document-preview?path=${encodeURIComponent(storagePath)}`,
              token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
            );
            if (pRes.ok) {
              const blob = await pRes.blob();
              const objUrl = URL.createObjectURL(blob);
              setPreviewScanUrl(objUrl);
              setPreviewScanMime(blob.type || 'image/jpeg');
            }
          } catch {
            // brak skanu — pokaże czytelny komunikat
          } finally {
            setPreviewScanLoading(false);
          }
        })();
      }
    } catch (err) {
      setDocPreviewError(err instanceof Error ? err.message : 'Błąd ładowania dokumentu.');
    } finally {
      setDocPreviewLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (previewScanUrl && previewScanUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewScanUrl);
      }
    };
  }, [previewScanUrl]);

  const sendAutoLinkedReply = async (params: {
    documentId: string;
    docNumber: string;
    docType: string;
    siteName?: string;
    text: string;
    category?: OsMessengerCategory;
    kind?: OsMessengerMessageKind;
  }) => {
    const recipientUid = activeContact?.uid || currentUserUid;
    if (!recipientUid || !params.text.trim()) return;
    const token = getAuthToken ? await getAuthToken() : null;
    const res = await fetch('/api/fintable/os/messenger', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        action: 'SEND_MESSAGE',
        recipientUid,
        recipientName: activeContact?.displayName || 'Biuro',
        recipientRole: activeContact?.roleName || 'Biuro',
        kind: params.kind || 'DOC_QUESTION',
        ...(params.category ? { category: params.category } : {}),
        text: params.text.trim(),
        sendPush: Boolean(activeContact?.hasMobileApp),
        linkToKnowledge: true,
        context: {
          ...(params.siteName ? { siteName: params.siteName } : {}),
          documentId: params.documentId,
          documentNumber: params.docNumber,
          documentType: params.docType,
        },
      }),
    });
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      message?: OsMessengerMessage;
    } | null;
    if (res.ok && json?.success && json.message) {
      setMessages((prev) => [...prev, json.message!]);
    }
  };

  const submitDocAcceptance = async (action: 'SIGN' | 'DISPUTE' | 'REPLY_ONLY', documentId: string) => {
    if (!docPreview) return;
    const reply = previewReplyText.trim();
    const thread = allCaseThreads.find((t) => t.documentId === documentId);
    const hasQuestion = Boolean(thread?.hasOpenQuestion);
    const inheritedCat = thread?.latestQuestionCategory;

    if (action === 'DISPUTE' && !reply) {
      setDocPreviewError('Wpisz krótki powód odrzucenia lub problemu.');
      return;
    }
    if (action === 'REPLY_ONLY' && !reply) {
      setDocPreviewError('Wpisz odpowiedź na pytanie przed wysłaniem.');
      return;
    }

    setDocActionBusy(true);
    setDocPreviewError(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;

      if (action === 'REPLY_ONLY') {
        await sendAutoLinkedReply({
          documentId,
          docNumber: docPreview.docNumber,
          docType: docPreview.docType,
          siteName: docPreview.siteName || thread?.siteName,
          text: reply,
          category: inheritedCat || 'GENERAL_NOTE',
          kind: 'TEXT',
        });
        setPreviewReplyText('');
        if (docPreview.isSigned) {
          setDocPreviewOpen(false);
          setNoticeMsg('Wysłano wyjaśnienie.');
          advanceAfterResolve(documentId);
        } else {
          setNoticeMsg('Odpowiedź wysłana. Dokument możesz podpisać w dowolnej chwili.');
        }
        setTimeout(() => setNoticeMsg(null), 4000);
        window.dispatchEvent(new Event('pesam-messenger-updated'));
        return;
      }

      if (action === 'SIGN' && reply) {
        await sendAutoLinkedReply({
          documentId,
          docNumber: docPreview.docNumber,
          docType: docPreview.docType,
          siteName: docPreview.siteName || thread?.siteName,
          text: reply,
          category: inheritedCat || 'GENERAL_NOTE',
          kind: 'TEXT',
        });
      }

      if (action === 'DISPUTE' && reply) {
        await sendAutoLinkedReply({
          documentId,
          docNumber: docPreview.docNumber,
          docType: docPreview.docType,
          siteName: docPreview.siteName || thread?.siteName,
          text: `Odrzucono / problem: ${reply}`,
          category: inheritedCat || 'QTY_ITEMS_CHECK',
          kind: 'TEXT',
        });
      }

      const res = await fetch('/api/acceptances', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action,
          collectionType: 'FINTABLE_DOC',
          docId: documentId,
          ...(action === 'DISPUTE' && reply ? { comment: reply } : {}),
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać decyzji.');
      }

      if (action === 'SIGN') {
        setDocSignedOverrides((prev) => ({ ...prev, [documentId]: true }));
        setDocPreview((prev) => (prev ? { ...prev, isSigned: true } : prev));
        if (hasQuestion && !reply) {
          setNoticeMsg('Dokument podpisany. Pamiętaj jeszcze odpowiedzieć na pytanie.');
        } else {
          setDocPreviewOpen(false);
          setPreviewReplyText('');
          setNoticeMsg('Dokument został podpisany.');
          advanceAfterResolve(documentId);
        }
      } else {
        setDocPreviewOpen(false);
        setPreviewReplyText('');
        setNoticeMsg('Zgłoszono problem / odrzucenie dokumentu.');
        advanceAfterResolve(documentId);
      }
      setTimeout(() => setNoticeMsg(null), 4000);
      window.dispatchEvent(new Event('pesam-acceptances-updated'));
      window.dispatchEvent(new Event('pesam-messenger-updated'));
    } catch (err) {
      setDocPreviewError(err instanceof Error ? err.message : 'Błąd zapisu decyzji.');
    } finally {
      setDocActionBusy(false);
    }
  };

  const quickSignDocument = async (documentId: string) => {
    if (!documentId || quickSigningDocId) return;
    setQuickSigningDocId(documentId);
    setErrorMsg(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/acceptances', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'SIGN',
          collectionType: 'FINTABLE_DOC',
          docId: documentId,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się podpisać dokumentu.');
      }
      setDocSignedOverrides((prev) => ({ ...prev, [documentId]: true }));
      const thread = allCaseThreads.find((t) => t.documentId === documentId);
      if (thread?.hasOpenQuestion) {
        setNoticeMsg('Dokument podpisany. Możesz teraz odpowiedzieć na pytanie.');
      } else {
        setNoticeMsg('Dokument został podpisany.');
        advanceAfterResolve(documentId);
      }
      setTimeout(() => setNoticeMsg(null), 4000);
      window.dispatchEvent(new Event('pesam-acceptances-updated'));
      window.dispatchEvent(new Event('pesam-messenger-updated'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd podpisywania dokumentu.');
    } finally {
      setQuickSigningDocId(null);
    }
  };

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const loadData = useCallback(
    async (withUid?: string | null, opts?: { silent?: boolean; markDocId?: string | null }) => {
      if (!opts?.silent) setErrorMsg(null);
      try {
        const token = getAuthToken ? await getAuthToken() : null;
        const params = new URLSearchParams();
        if (opts?.markDocId) params.set('markDocId', opts.markDocId);
        else if (withUid) params.set('withUid', withUid);
        const qs = params.toString() ? `?${params.toString()}` : '';
        const res = await fetch(`/api/fintable/os/messenger${qs}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          cache: 'no-store',
        });
        const json = (await res.json()) as {
          success?: boolean;
          currentUserUid?: string;
          contacts?: OsMessengerContact[];
          messages?: OsMessengerMessage[];
          error?: string;
        };
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Nie udało się załadować Messengera.');
        }
        if (json.currentUserUid) setCurrentUserUid(json.currentUserUid);
        const cList = Array.isArray(json.contacts) ? json.contacts : [];
        setContacts(cList);
        setMessages(Array.isArray(json.messages) ? json.messages : []);
        setActivePeerUid((prev) => prev || cList[0]?.uid || null);
      } catch (err) {
        if (!opts?.silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania komunikatora.');
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [getAuthToken]
  );

  useEffect(() => {
    void loadData(null);
  }, [loadData]);

  // Auto-odświeżanie w tle (live feel) + reakcja na zdarzenia z innych zakładek / Centrum Akceptacji
  useEffect(() => {
    const onExternalUpdate = () => {
      void loadData(null, { silent: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadData(null, { silent: true });
      }
    };
    window.addEventListener('pesam-messenger-updated', onExternalUpdate);
    window.addEventListener('pesam-acceptances-updated', onExternalUpdate);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !isRecording && !sending) {
        void loadData(null, { silent: true });
      }
    }, 15000);
    return () => {
      window.removeEventListener('pesam-messenger-updated', onExternalUpdate);
      window.removeEventListener('pesam-acceptances-updated', onExternalUpdate);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, [loadData, isRecording, sending]);

  const activeContact = useMemo<OsMessengerContact | null>(() => {
    if (!activePeerUid) return null;
    const found = contacts.find((c) => c.uid === activePeerUid);
    if (found) return found;
    // Obsługa wątku „do samego siebie” (np. test admina lub gdy użytkownik jest jednocześnie Biurem i Kierownikiem budowy)
    const fallbackMsg = [...messages]
      .reverse()
      .find(
        (m) =>
          (m.senderUid === activePeerUid || m.recipientUid === activePeerUid) &&
          (m.senderUid === currentUserUid || m.recipientUid === currentUserUid)
      );
    if (activePeerUid === currentUserUid || fallbackMsg) {
      const displayName =
        activePeerUid === currentUserUid
          ? `${activeOperator.name || fallbackMsg?.recipientName || fallbackMsg?.senderName || 'Ja'} (Ty)`
          : (fallbackMsg?.senderUid === currentUserUid
              ? fallbackMsg?.recipientName
              : fallbackMsg?.senderName) || 'Użytkownik';
      return {
        uid: activePeerUid,
        displayName,
        email: activePeerUid === currentUserUid ? activeOperator.email || '' : '',
        roleName:
          activePeerUid === currentUserUid
            ? activeOperator.role || fallbackMsg?.recipientRole || fallbackMsg?.senderRole || 'Kierownik / Biuro'
            : 'Kierownik / Biuro',
        operatorRole: activeOperator.role || 'BIURO',
        hasMobileApp: false,
        fcmTokenCount: 0,
        unreadCount: 0,
      };
    }
    return null;
  }, [contacts, activePeerUid, messages, currentUserUid]);

  const recordsById = useMemo(() => {
    const map = new Map<string, IncomingDocumentRecord>();
    for (const r of records) {
      if (r.meta?.documentId) map.set(r.meta.documentId, r);
    }
    return map;
  }, [records]);

  const allCaseThreads = useMemo<CaseThread[]>(() => {
    if (!currentUserUid) return [];
    const contactsByUid = new Map(contacts.map((c) => [c.uid, c]));
    const grouped = new Map<string, OsMessengerMessage[]>();

    for (const m of messages) {
      const isParticipant =
        m.senderUid === currentUserUid ||
        m.recipientUid === currentUserUid ||
        (Array.isArray(m.participantUids) && m.participantUids.includes(currentUserUid));
      if (!isParticipant) continue;
      const peerUid = m.senderUid === currentUserUid ? m.recipientUid : m.senderUid;
      const docKey = m.context?.documentId || m.context?.documentNumber;
      const groupKey = docKey || `GENERAL:${peerUid}`;
      const list = grouped.get(groupKey);
      if (list) list.push(m);
      else grouped.set(groupKey, [m]);
    }

    const result: CaseThread[] = [];
    for (const [groupKey, threadMsgs] of grouped.entries()) {
      const sortedRaw = [...threadMsgs].sort((a, b) =>
        String(a.createdAtIso || '').localeCompare(String(b.createdAtIso || ''))
      );
      const isGeneral = groupKey.startsWith('GENERAL:');
      const ctxMsg = [...sortedRaw]
        .reverse()
        .find((m) => Boolean(m.context?.documentId || m.context?.documentNumber));
      const ctx = ctxMsg?.context ?? sortedRaw[sortedRaw.length - 1].context;
      const documentId = ctx?.documentId;
      const docRec = documentId ? recordsById.get(documentId) : undefined;

      const obieg = (
        docRec as unknown as { obiegPodpisow?: { status?: string; podpisalUid?: string } } | undefined
      )?.obiegPodpisow;
      const mgr = (
        docRec as unknown as { manager_signature?: { is_signed?: boolean; signed_by_uid?: string } } | undefined
      )?.manager_signature;
      const disputeObj = (
        docRec as unknown as { manager_dispute?: { status?: string } } | undefined
      )?.manager_dispute;

      let isSigned = false;
      if (!isGeneral) {
        if (documentId && Object.prototype.hasOwnProperty.call(docSignedOverrides, documentId)) {
          isSigned = docSignedOverrides[documentId];
        } else if (docRec) {
          isSigned =
            Boolean(mgr?.is_signed) ||
            obieg?.status === 'PODPISANY' ||
            obieg?.status === 'PODPISANY_AUTOMATYCZNIE' ||
            obieg?.status === 'PODPISANY_RECZNIE' ||
            obieg?.status === 'NIE_WYMAGA_PODPISU';
        } else {
          isSigned = inferStatusFromMessages(false, sortedRaw) === 'APPROVED';
        }
      }
      const signedByUid = mgr?.signed_by_uid || obieg?.podpisalUid || undefined;
      const isDisputed =
        !isGeneral &&
        !isSigned &&
        (obieg?.status === 'ZAKWESTIONOWANY' || disputeObj?.status === 'OPEN');

      // Jeśli drugi kierownik na tej samej budowie już podpisał / załatwił sprawę,
      // ukryj ją z listy współ-kierownika (Biuro i autor podpisu nadal ją widzą).
      if (
        isCaseHiddenForCoManager({
          isGeneral,
          messages: sortedRaw,
          currentUserUid,
          docIsSigned: isSigned,
          docSignedByUid: signedByUid,
        })
      ) {
        continue;
      }

      const sorted = deduplicateBroadcastMessages(sortedRaw, currentUserUid);
      const lastMsg = sorted[sorted.length - 1];
      const peerUid = lastMsg.senderUid === currentUserUid ? lastMsg.recipientUid : lastMsg.senderUid;
      const peerContact = contactsByUid.get(peerUid);
      const peerName =
        peerContact?.displayName ||
        (lastMsg.senderUid === currentUserUid ? lastMsg.recipientName : lastMsg.senderName) ||
        'Pracownik';
      const peerRole = peerContact?.roleName || 'Biuro';

      const title = isGeneral
        ? peerName.toLowerCase().includes('biuro') || peerRole.toLowerCase().includes('biuro')
          ? 'Biuro — Sprawy Ogólne'
          : `${peerName} — Sprawy Ogólne`
        : ctx?.documentNumber || docRec?.dokument?.numer || groupKey;

      const siteName =
        String(docRec?.polaDodatkowe?.przypisanaBudowa || '').trim() ||
        ctx?.siteName ||
        undefined;
      const supplierName = String(docRec?.dostawca?.nazwa || '').trim() || undefined;
      const docType = String(docRec?.dokument?.typ || ctx?.documentType || '').trim() || undefined;

      const subtitle = isGeneral
        ? [peerName, peerRole].filter(Boolean).join(' • ')
        : [siteName, supplierName || docType].filter(Boolean).join(' • ') || peerName;

      const wf = deriveCaseWorkflowState({
        isGeneral,
        isSigned,
        isDisputed,
        messages: sorted,
        currentUserUid,
      });

      const status: ThreadDocStatus = isGeneral
        ? 'GENERAL'
        : isSigned
          ? 'APPROVED'
          : 'PENDING_SIGNATURE';

      const lastSenderLabel =
        lastMsg.senderUid === currentUserUid
          ? 'Ty'
          : peerRole.toLowerCase().includes('biuro') || lastMsg.senderName.toLowerCase().includes('biuro')
          ? 'Biuro'
          : lastMsg.senderName.split(/\s+/)[0] || 'Biuro';

      const unreadCount = readThreadKeys.has(groupKey)
        ? 0
        : sortedRaw.filter(
            (m) => m.recipientUid === currentUserUid && !m.readAtIso && !m.resolvedAtIso
          ).length;

      result.push({
        key: groupKey,
        isGeneral,
        title,
        subtitle,
        status,
        workflowStatus: wf.status,
        bucket: wf.bucket,
        isSigned,
        isDisputed,
        signedByUid,
        resolvedByName: wf.resolvedByName,
        resolvedAction: wf.resolvedAction,
        hasOpenQuestion: wf.hasOpenQuestion,
        latestQuestionCategory: wf.latestQuestionCategory,
        categoryLabel: wf.displayCategoryLabel,
        lastSenderLabel,
        lastMessageText: String(lastMsg.text || '').replace(/\s+/g, ' ').trim(),
        lastMessageAtIso: lastMsg.createdAtIso,
        unreadCount,
        peerUid,
        peerName,
        peerRole,
        documentId,
        documentNumber: ctx?.documentNumber || docRec?.dokument?.numer,
        docType,
        supplierName,
        siteName,
        messages: sorted,
      });
    }

    return result.sort((a, b) => {
      if ((a.bucket === 'TODO') !== (b.bucket === 'TODO')) return a.bucket === 'TODO' ? -1 : 1;
      if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
      if (a.hasOpenQuestion !== b.hasOpenQuestion) return a.hasOpenQuestion ? -1 : 1;
      return String(b.lastMessageAtIso || '').localeCompare(String(a.lastMessageAtIso || ''));
    });
  }, [currentUserUid, contacts, messages, recordsById, docSignedOverrides, readThreadKeys]);

  const advanceAfterResolve = useCallback(
    (resolvedDocId: string) => {
      if (caseFilter !== 'TODO') return;
      const nextTodo = allCaseThreads.find(
        (t) => t.bucket === 'TODO' && t.documentId !== resolvedDocId && t.key !== resolvedDocId
      );
      setActiveThreadKey(nextTodo ? nextTodo.key : null);
      if (nextTodo) {
        setActivePeerUid(nextTodo.peerUid);
        setActiveDocSession(nextTodo.key);
        if (nextTodo.documentId) setAttachedDocId(nextTodo.documentId);
      } else {
        setAttachedDocId('');
      }
      void loadData(null, { silent: true });
    },
    [allCaseThreads, caseFilter, loadData]
  );

  // Po pierwszym załadowaniu: jeśli są sprawy w TODO, otwórz pierwszą; jeśli brak — pokaż czysty ekran Inbox Zero
  useEffect(() => {
    if (loading || initialFilterPickedRef.current) return;
    if (pendingDraft) {
      initialFilterPickedRef.current = true;
      return;
    }
    initialFilterPickedRef.current = true;
    const firstTodo = allCaseThreads.find((t) => t.bucket === 'TODO');
    if (firstTodo) {
      setCaseFilter('TODO');
      setActiveThreadKey(firstTodo.key);
      setActivePeerUid(firstTodo.peerUid);
      setActiveDocSession(firstTodo.isGeneral ? 'GENERAL' : firstTodo.key);
      if (firstTodo.documentId) setAttachedDocId(firstTodo.documentId);
      if (firstTodo.siteName) setAttachedSiteName(firstTodo.siteName);
    } else if (allCaseThreads.length > 0) {
      setCaseFilter('TODO');
      setActiveThreadKey(null);
      setAttachedDocId('');
    }
  }, [loading, allCaseThreads, pendingDraft]);

  // Obsługa przejścia prosto z tabeli Dokumenty (Opcja B)
  useEffect(() => {
    if (!pendingDraft || loading) return;
    const rec = records.find((r) => r.meta?.documentId === pendingDraft.documentId);
    const siteId =
      pendingDraft.siteId ||
      (typeof rec?.polaDodatkowe?.budowaId === 'string' ? rec.polaDodatkowe.budowaId : '');
    const siteName =
      pendingDraft.siteName ||
      String(rec?.polaDodatkowe?.przypisanaBudowa || '').trim() ||
      '';

    const assignedManagers = siteId
      ? contacts.filter((c) => (c.managedSiteIds ?? []).includes(siteId)).map((c) => c.uid)
      : [];
    const targetPeer =
      assignedManagers[0] || activePeerUid || currentUserUid || contacts[0]?.uid || null;

    setMainTab('DOCS');
    setCaseFilter('ALL');
    setShowTopicPicker(true);
    setAttachedDocId(pendingDraft.documentId);
    setRecipientDeptFilter(assignedManagers.length > 0 ? 'ASSIGNED' : 'ALL');
    if (siteName) setAttachedSiteName(siteName);
    if (targetPeer) setActivePeerUid(targetPeer);
    setSelectedRecipientUids(
      assignedManagers.length > 0 ? assignedManagers : targetPeer ? [targetPeer] : []
    );

    const existingDocThread = allCaseThreads.find((t) => t.documentId === pendingDraft.documentId);
    if (existingDocThread) {
      setActiveThreadKey(existingDocThread.key);
      setActiveDocSession(existingDocThread.key);
    } else {
      setActiveThreadKey(pendingDraft.documentId);
      setActiveDocSession(pendingDraft.documentId);
    }

    const obieg = (rec as unknown as { obiegPodpisow?: { status?: string } } | undefined)?.obiegPodpisow;
    const mgr = (rec as unknown as { manager_signature?: { is_signed?: boolean } } | undefined)?.manager_signature;
    const isSigned =
      Boolean(mgr?.is_signed) ||
      obieg?.status === 'PODPISANY' ||
      obieg?.status === 'PODPISANY_AUTOMATYCZNIE' ||
      obieg?.status === 'PODPISANY_RECZNIE' ||
      obieg?.status === 'NIE_WYMAGA_PODPISU';
    if (!isSigned) {
      setDraftKind('SIGN_REMINDER');
      setSelectedCategories(['MISSING_SIGNATURE']);
    } else {
      setDraftKind('DOC_QUESTION');
      setSelectedCategories(['PRICE_DISCOUNT_CHECK']);
    }

    onConsumePendingDraft?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDraft, loading]);

  const caseCounts = useMemo(
    () => ({
      all: allCaseThreads.length,
      todo: allCaseThreads.filter((t) => t.bucket === 'TODO').length,
      waiting: allCaseThreads.filter((t) => t.bucket === 'WAITING').length,
      done: allCaseThreads.filter((t) => t.bucket === 'DONE').length,
    }),
    [allCaseThreads]
  );

  const filteredCaseThreads = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return allCaseThreads.filter((t) => {
      if (caseFilter === 'TODO' && t.bucket !== 'TODO') return false;
      if (caseFilter === 'WAITING' && t.bucket !== 'WAITING') return false;
      if (caseFilter === 'DONE' && t.bucket !== 'DONE') return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        t.lastMessageText.toLowerCase().includes(q) ||
        t.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [allCaseThreads, caseFilter, contactSearch]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (contactFilter === 'WITH_APP' && !c.hasMobileApp) return false;
      if (
        contactFilter !== 'ALL' &&
        contactFilter !== 'WITH_APP'
      ) {
        const { department } = classifyDepartment(c.displayName, c.roleName);
        if (department !== contactFilter) return false;
      }
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        c.roleName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [contacts, contactSearch, contactFilter]);

  const groupedContacts = useMemo(() => {
    const groups: Record<ContactDepartment, Array<OsMessengerContact & { isWarehouse: boolean }>> = {
      MANAGEMENT: [],
      OFFICE: [],
      WAREHOUSE: [],
      SITE_MANAGERS: [],
      DRIVERS: [],
      OTHER: [],
    };
    for (const c of filteredContacts) {
      const { department, isWarehouse } = classifyDepartment(c.displayName, c.roleName);
      groups[department].push({ ...c, isWarehouse });
    }
    return (Object.keys(DEPARTMENT_META) as ContactDepartment[])
      .sort((a, b) => DEPARTMENT_META[a].order - DEPARTMENT_META[b].order)
      .map((dept) => ({
        dept,
        title: DEPARTMENT_META[dept].title,
        items: groups[dept].sort((a, b) => {
          if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
          return String(b.lastMessageAtIso || '').localeCompare(String(a.lastMessageAtIso || ''));
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredContacts]);

  const totalDocsUnread = useMemo(
    () => allCaseThreads.filter((t) => t.bucket === 'TODO').length,
    [allCaseThreads]
  );
  const totalPeopleUnread = useMemo(
    () => contacts.reduce((s, c) => s + (c.unreadCount || 0), 0),
    [contacts]
  );

  const activeCaseThread = useMemo(
    () => (activeThreadKey ? allCaseThreads.find((t) => t.key === activeThreadKey) ?? null : null),
    [activeThreadKey, allCaseThreads]
  );

  const newChatGroupedContacts = useMemo(() => {
    const q = newChatSearch.trim().toLowerCase();
    const list = q
      ? contacts.filter(
          (c) =>
            c.displayName.toLowerCase().includes(q) ||
            c.roleName.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q)
        )
      : contacts;
    const groups: Record<ContactDepartment, Array<OsMessengerContact & { isWarehouse: boolean }>> = {
      MANAGEMENT: [],
      OFFICE: [],
      WAREHOUSE: [],
      SITE_MANAGERS: [],
      DRIVERS: [],
      OTHER: [],
    };
    for (const c of list) {
      const { department, isWarehouse } = classifyDepartment(c.displayName, c.roleName);
      groups[department].push({ ...c, isWarehouse });
    }
    return (Object.keys(DEPARTMENT_META) as ContactDepartment[])
      .sort((a, b) => DEPARTMENT_META[a].order - DEPARTMENT_META[b].order)
      .map((dept) => ({
        dept,
        title: DEPARTMENT_META[dept].title,
        items: groups[dept],
      }))
      .filter((g) => g.items.length > 0);
  }, [contacts, newChatSearch]);

  const peerMessages = useMemo(() => {
    if (!activePeerUid || !currentUserUid) return [];
    return messages.filter(
      (m) =>
        (m.senderUid === currentUserUid && m.recipientUid === activePeerUid) ||
        (m.senderUid === activePeerUid && m.recipientUid === currentUserUid)
    );
  }, [messages, activePeerUid, currentUserUid]);

  const docSessions = useMemo(() => {
    const map = new Map<string, { key: string; docId?: string; label: string; count: number }>();
    let generalCount = 0;
    for (const m of peerMessages) {
      const docKey = m.context?.documentId || m.context?.documentNumber;
      if (!docKey) {
        generalCount += 1;
        continue;
      }
      const existing = map.get(docKey);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(docKey, {
          key: docKey,
          docId: m.context?.documentId,
          label: m.context?.documentNumber || m.context?.documentId || 'Dokument',
          count: 1,
        });
      }
    }
    return { items: Array.from(map.values()), generalCount };
  }, [peerMessages]);

  const threadMessages = useMemo(() => {
    if (mainTab === 'DOCS' && activeCaseThread) {
      return activeCaseThread.messages;
    }
    if (activeDocSession === 'ALL') return peerMessages;
    if (activeDocSession === 'GENERAL') {
      return peerMessages.filter((m) => !m.context?.documentId && !m.context?.documentNumber);
    }
    return peerMessages.filter(
      (m) => (m.context?.documentId || m.context?.documentNumber) === activeDocSession
    );
  }, [mainTab, activeCaseThread, peerMessages, activeDocSession]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length, activePeerUid]);

  const attachableDocs = useMemo(() => {
    return records.slice(0, 80).map((r) => ({
      id: r.meta.documentId,
      label: `${r.dokument.typ} ${r.dokument.numer} · ${r.dostawca.nazwa}`,
      number: r.dokument.numer,
      type: r.dokument.typ,
      siteName: String(r.polaDodatkowe?.przypisanaBudowa || ''),
    }));
  }, [records]);

  const handleSelectContact = (uid: string) => {
    setActiveThreadKey(null);
    setActivePeerUid(uid);
    setActiveDocSession('ALL');
    const contact = contacts.find((c) => c.uid === uid);
    if (contact && contact.unreadCount > 0) {
      void loadData(uid);
    }
  };

  const handleSelectCaseThread = (t: CaseThread) => {
    setActiveThreadKey(t.key);
    setActivePeerUid(t.peerUid);
    setActiveDocSession(t.isGeneral ? 'GENERAL' : t.key);
    setShowTopicPicker(false);
    setSelectedCategories([]);
    if (!t.isGeneral && t.documentId) {
      setAttachedDocId(t.documentId);
    }
    if (!t.isGeneral && t.siteName) {
      setAttachedSiteName(t.siteName);
    }
    if (t.unreadCount > 0) {
      setReadThreadKeys((prev) => {
        const next = new Set(prev);
        next.add(t.key);
        return next;
      });
      if (!t.isGeneral) {
        void loadData(null, { silent: true, markDocId: t.documentId || t.key });
      } else {
        void loadData(t.peerUid, { silent: true });
      }
    }
  };

  const handleSendMessage = async (alsoSign = false) => {
    const isMultiSendMode = !activeCaseThread && Boolean(attachedDocId) && selectedRecipientUids.length > 0;
    const recipientTargets: Array<{ uid: string; displayName: string; roleName: string; hasMobileApp: boolean }> =
      isMultiSendMode
        ? selectedRecipientUids.map((uid) => {
            if (uid === currentUserUid) {
              return {
                uid,
                displayName: `${activeOperator.name || 'Ja'} (Ty)`,
                roleName: activeOperator.role || 'Kierownik / Admin',
                hasMobileApp: false,
              };
            }
            const c = contacts.find((item) => item.uid === uid);
            return {
              uid,
              displayName: c?.displayName || 'Użytkownik',
              roleName: c?.roleName || 'Pracownik',
              hasMobileApp: Boolean(c?.hasMobileApp),
            };
          })
        : activeContact
          ? [
              {
                uid: activeContact.uid,
                displayName: activeContact.displayName,
                roleName: activeContact.roleName,
                hasMobileApp: Boolean(activeContact.hasMobileApp),
              },
            ]
          : [];

    if (recipientTargets.length === 0 || !draftText.trim() || sending) return;
    setSending(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const docMeta = attachedDocId ? attachableDocs.find((d) => d.id === attachedDocId) : undefined;
      const effectiveDocId = docMeta?.id || activeCaseThread?.documentId || '';
      const effectiveDocNumber = docMeta?.number || activeCaseThread?.documentNumber || '';
      const effectiveDocType = docMeta?.type || 'WZ';
      const effectiveSite = attachedSiteName || docMeta?.siteName || activeCaseThread?.siteName || undefined;
      const hasContext = Boolean(effectiveSite || effectiveDocId);

      // Jeśli wybrano wiele wątków (np. Podpis + Ilość/pozycje), wyślij wszystkie w `categories`,
      // a jako główną `category` ustaw pierwsze pytanie (żeby wątek dostał też flagę DO WYJAŚNIENIA).
      const extraQuestionCategories = selectedCategories.filter((c) => c !== 'MISSING_SIGNATURE');
      const effectiveCategories: OsMessengerCategory[] =
        selectedCategories.length > 0
          ? selectedCategories
          : activeCaseThread?.latestQuestionCategory
            ? [activeCaseThread.latestQuestionCategory]
            : effectiveDocId
              ? ['GENERAL_NOTE']
              : [];
      const effectiveCategory =
        extraQuestionCategories[0] || effectiveCategories[0] || undefined;
      const effectiveKind: OsMessengerMessageKind = selectedCategories.includes('MISSING_SIGNATURE')
        ? 'SIGN_REMINDER'
        : extraQuestionCategories.length > 0
          ? 'DOC_QUESTION'
          : draftKind;

      const res = await fetch('/api/fintable/os/messenger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'SEND_MESSAGE',
          recipientUid: recipientTargets[0].uid,
          recipientName: recipientTargets[0].displayName,
          recipientRole: recipientTargets[0].roleName,
          recipientTargets: recipientTargets.map((t) => ({
            uid: t.uid,
            name: t.displayName,
            role: t.roleName,
          })),
          kind: effectiveKind,
          ...(effectiveCategory ? { category: effectiveCategory } : {}),
          ...(effectiveCategories.length > 0 ? { categories: effectiveCategories } : {}),
          text: draftText.trim(),
          transcribedFromVoice,
          // Push i zapis do dokumentu / Księgi Budowy dzieją się automatycznie pod maską
          sendPush: recipientTargets.some((t) => t.hasMobileApp),
          linkToKnowledge: hasContext,
          context: hasContext
            ? {
                ...(effectiveSite ? { siteName: effectiveSite } : {}),
                ...(effectiveDocId
                  ? {
                      documentId: effectiveDocId,
                      documentNumber: effectiveDocNumber || effectiveDocId,
                      documentType: effectiveDocType,
                    }
                  : {}),
              }
            : undefined,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: OsMessengerMessage;
        messages?: OsMessengerMessage[];
        error?: string;
      };
      if (!res.ok || !json.success || !json.message) {
        throw new Error(json.error || 'Nie udało się wysłać wiadomości.');
      }
      const sentMessages =
        Array.isArray(json.messages) && json.messages.length > 0
          ? json.messages
          : [json.message];

      setMessages((prev) => [...prev, ...sentMessages]);
      setDraftText('');
      setDraftKind('TEXT');
      setSelectedCategories([]);
      setShowTopicPicker(false);
      setTranscribedFromVoice(false);

      if (alsoSign && effectiveDocId) {
        const signRes = await fetch('/api/acceptances', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            action: 'SIGN',
            collectionType: 'FINTABLE_DOC',
            docId: effectiveDocId,
          }),
        });
        const signJson = (await signRes.json().catch(() => null)) as { success?: boolean } | null;
        if (signRes.ok && signJson?.success) {
          setDocSignedOverrides((prev) => ({ ...prev, [effectiveDocId]: true }));
          setNoticeMsg('Wysłano odpowiedź i podpisano dokument.');
          advanceAfterResolve(effectiveDocId);
        } else {
          setNoticeMsg('Wysłano odpowiedź (nie udało się automatycznie podpisać).');
        }
        window.dispatchEvent(new Event('pesam-acceptances-updated'));
      } else {
        setNoticeMsg(
          sentMessages.length > 1
            ? `Wysłano do ${sentMessages.length} odbiorców.`
            : 'Wysłano.'
        );
        if (
          activeCaseThread &&
          activeCaseThread.isSigned &&
          activeCaseThread.workflowStatus === 'NEEDS_REPLY' &&
          activeCaseThread.documentId
        ) {
          advanceAfterResolve(activeCaseThread.documentId);
        }
      }
      window.dispatchEvent(new Event('pesam-messenger-updated'));
      setTimeout(() => setNoticeMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd wysyłania wiadomości.');
    } finally {
      setSending(false);
    }
  };

  const stopRecordingAndTranscribe = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleToggleVoiceRecord = async () => {
    if (isRecording) {
      stopRecordingAndTranscribe();
      return;
    }
    setErrorMsg(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Twoja przeglądarka nie obsługuje nagrywania głosu.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) return;
        setTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const s = String(reader.result || '');
              const idx = s.indexOf(',');
              resolve(idx >= 0 ? s.slice(idx + 1) : s);
            };
            reader.onerror = () => reject(new Error('Błąd odczytu nagrania.'));
            reader.readAsDataURL(blob);
          });
          const token = getAuthToken ? await getAuthToken() : null;
          const res = await fetch('/api/fintable/os/messenger/transcribe', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
            }),
          });
          const json = (await res.json()) as {
            success?: boolean;
            text?: string;
            error?: string;
          };
          if (!res.ok || !json.success || !json.text) {
            throw new Error(json.error || 'Nie udało się zamienić mowy na tekst.');
          }
          setDraftText((prev) => (prev.trim() ? `${prev.trim()} ${json.text!}` : json.text!));
          setDraftKind('VOICE_NOTE');
          setTranscribedFromVoice(true);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Błąd transkrypcji głosu.');
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecordingSec(0);
      setIsRecording(true);
      recordTimerRef.current = setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('Brak dostępu do mikrofonu — sprawdź uprawnienia w przeglądarce.');
    }
  };

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    };
  }, []);

  const hasContextAttached = Boolean(attachedSiteName || attachedDocId);

  return (
    <div className="flex flex-col md:flex-row h-[calc(100dvh-215px)] min-h-[520px] max-h-[860px] min-w-0 bg-white overflow-hidden">
      {/* LEWA KOLUMNA: Hybrydowy przełącznik (Sprawy & WZ / Osoby) */}
      <aside className="w-full md:w-[340px] border-b md:border-b-0 md:border-r border-slate-200 flex flex-col bg-slate-50/80 shrink-0 min-h-0 overflow-hidden max-h-64 md:max-h-none">
        <div className="p-2.5 border-b border-slate-200 space-y-2 bg-white">
          {/* 2 główne zakładki + przycisk nowej konwersacji */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setMainTab('DOCS')}
                className={`relative px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center justify-center gap-1 ${
                  mainTab === 'DOCS'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="truncate">📄 Sprawy &amp; WZ ({caseCounts.todo})</span>
                {totalDocsUnread > 0 && mainTab !== 'DOCS' && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setMainTab('PEOPLE')}
                className={`relative px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center justify-center gap-1 ${
                  mainTab === 'PEOPLE'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="truncate">💬 Osoby ({contacts.length})</span>
                {totalPeopleUnread > 0 && mainTab !== 'PEOPLE' && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewChatSearch('');
                setNewChatOpen(true);
              }}
              title="Nowa konwersacja"
              className="w-8 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Wyszukiwarka kontekstowa */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              placeholder={
                mainTab === 'DOCS'
                  ? 'Szukaj numeru WZ/FV, budowy...'
                  : 'Szukaj osoby, magazynu, roli...'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-7 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {contactSearch && (
              <button
                type="button"
                onClick={() => setContactSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Pasek filtrów zależny od zakładki */}
          {mainTab === 'DOCS' ? (
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'TODO' as const, label: `🔥 Do załatwienia (${caseCounts.todo})`, show: true },
                  {
                    id: 'WAITING' as const,
                    label: `⏳ W toku (${caseCounts.waiting})`,
                    show: caseCounts.waiting > 0 || caseFilter === 'WAITING',
                  },
                  { id: 'DONE' as const, label: `✅ Załatwione (${caseCounts.done})`, show: true },
                  { id: 'ALL' as const, label: `Wszystkie (${caseCounts.all})`, show: true },
                ]
              )
                .filter((f) => f.show)
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCaseFilter(f.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition ${
                      caseFilter === f.id
                        ? f.id === 'TODO'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : f.id === 'WAITING'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-indigo-700 text-white border-indigo-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'ALL', label: 'Wszyscy' },
                  { id: 'WITH_APP', label: 'Z aplikacją' },
                  { id: 'MANAGEMENT', label: 'Zarząd' },
                  { id: 'OFFICE', label: 'Biuro' },
                  { id: 'WAREHOUSE', label: 'Magazyn' },
                  { id: 'SITE_MANAGERS', label: 'Kierownicy' },
                  { id: 'DRIVERS', label: 'Kierowcy' },
                  { id: 'OTHER', label: 'Pozostali' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setContactFilter(f.id)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                    contactFilter === f.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Ładowanie komunikatora...
            </div>
          ) : mainTab === 'DOCS' ? (
            filteredCaseThreads.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                {caseFilter === 'TODO' && !contactSearch.trim() ? (
                  <>
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                    <div className="text-xs font-extrabold text-slate-800">
                      Wszystkie sprawy załatwione ✓
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Nie masz żadnych niepodpisanych dokumentów ani otwartych pytań.
                    </div>
                    <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                      {caseCounts.waiting > 0 && (
                        <button
                          type="button"
                          onClick={() => setCaseFilter('WAITING')}
                          className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-bold cursor-pointer hover:bg-amber-100"
                        >
                          W toku ({caseCounts.waiting})
                        </button>
                      )}
                      {caseCounts.done > 0 && (
                        <button
                          type="button"
                          onClick={() => setCaseFilter('DONE')}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer hover:bg-slate-100"
                        >
                          Zobacz załatwione ({caseCounts.done})
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-slate-500">
                    Brak wątków dokumentów spełniających filtr.
                  </div>
                )}
              </div>
            ) : (
              filteredCaseThreads.map((t) => {
                const isActive = activeThreadKey === t.key;
                const wf = t.workflowStatus;
                const needsAction = wf === 'NEEDS_SIGNATURE' || wf === 'NEEDS_REPLY' || wf === 'DISPUTED';
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelectCaseThread(t)}
                    className={`w-full text-left rounded-xl p-3 bg-white border transition cursor-pointer space-y-1.5 ${
                      isActive
                        ? 'ring-2 ring-indigo-500 border-indigo-400 shadow-xs'
                        : wf === 'NEEDS_SIGNATURE' || wf === 'DISPUTED'
                          ? 'border-rose-300 hover:border-rose-400'
                          : wf === 'NEEDS_REPLY'
                            ? 'border-amber-300 hover:border-amber-400'
                            : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {t.isGeneral ? (
                          <MessageSquare className="w-4 h-4 text-blue-600 shrink-0" />
                        ) : (
                          <FileText
                            className={`w-4 h-4 shrink-0 ${
                              wf === 'NEEDS_SIGNATURE' || wf === 'DISPUTED'
                                ? 'text-rose-600'
                                : wf === 'NEEDS_REPLY'
                                  ? 'text-amber-600'
                                  : wf === 'WAITING_FOR_PEER'
                                    ? 'text-blue-600'
                                    : 'text-emerald-600'
                            }`}
                          />
                        )}
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {t.title}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {shortCardTime(t.lastMessageAtIso)}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 truncate">{t.subtitle}</div>

                    {(!t.isGeneral || t.categoryLabel) && (
                      <div className="flex flex-wrap items-center gap-1">
                        {wf === 'NEEDS_SIGNATURE' && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[9px] font-black uppercase tracking-wide">
                            ✍️ DO PODPISU
                          </span>
                        )}
                        {wf === 'NEEDS_SIGNATURE' && t.hasOpenQuestion && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-800 text-[9px] font-black uppercase tracking-wide">
                            ❓ PYTANIE
                          </span>
                        )}
                        {wf === 'NEEDS_REPLY' && (
                          <>
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900 text-[9px] font-black uppercase tracking-wide">
                              ❓ DO WYJAŚNIENIA
                            </span>
                            {t.isSigned && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold">
                                ✓ Podpisany
                              </span>
                            )}
                          </>
                        )}
                        {wf === 'DISPUTED' && (
                          <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-300 text-orange-800 text-[9px] font-black uppercase tracking-wide">
                            ⚠️ ZGŁOSZONO PROBLEM
                          </span>
                        )}
                        {wf === 'WAITING_FOR_PEER' && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[9px] font-black uppercase tracking-wide">
                            ⏳ CZEKA NA {t.isSigned ? 'ODPOWIEDŹ' : 'PODPIS'}
                          </span>
                        )}
                        {wf === 'RESOLVED' && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-black uppercase tracking-wide">
                            ✅ ZAŁATWIONE{t.resolvedByName ? ` · ${t.resolvedByName.split(' ')[0]}` : ''}
                          </span>
                        )}
                        {t.categoryLabel && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold truncate max-w-full">
                            {t.categoryLabel}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] truncate ${
                          t.unreadCount > 0 || needsAction ? 'font-bold text-slate-900' : 'text-slate-600'
                        }`}
                      >
                        {t.lastSenderLabel}: {t.lastMessageText}
                      </span>
                      {t.unreadCount > 0 && (
                        <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          {t.unreadCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )
          ) : groupedContacts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Brak pasujących osób.
            </div>
          ) : (
            groupedContacts.map((group) => (
              <div key={group.dept} className="space-y-1.5">
                <div className="px-1 pt-1.5 text-[10px] font-black tracking-wide text-slate-500 uppercase">
                  {group.title}
                </div>
                {group.items.map((c) => {
                  const active = !activeThreadKey && c.uid === activePeerUid;
                  return (
                    <button
                      key={c.uid}
                      type="button"
                      onClick={() => handleSelectContact(c.uid)}
                      className={`w-full text-left rounded-xl px-2.5 py-2 flex items-start gap-2.5 bg-white border transition cursor-pointer ${
                        active
                          ? 'ring-2 ring-indigo-500 border-indigo-400'
                          : c.unreadCount > 0
                          ? 'border-blue-300'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <DepartmentBadgeIcon
                          department={group.dept}
                          isWarehouse={c.isWarehouse}
                        />
                        {c.hasMobileApp && (
                          <span
                            title={`Aplikacja mobilna aktywna (${c.deviceModel || 'Android'})`}
                            className="w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white absolute -bottom-0.5 -right-0.5"
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold text-slate-900 truncate">
                            {c.displayName}
                          </span>
                          {c.lastMessageAtIso && (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {shortCardTime(c.lastMessageAtIso)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] mt-0.5">
                          <span className="truncate font-semibold text-blue-600">
                            {c.roleName}
                          </span>
                          {c.hasMobileApp ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 font-bold shrink-0">
                              <Smartphone className="w-2.5 h-2.5" />
                              Push
                            </span>
                          ) : (
                            <span className="text-slate-400 shrink-0">WWW</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1.5 mt-0.5">
                          <span className="text-[11px] text-slate-600 truncate">
                            {c.lastMessagePreview || 'Rozpocznij rozmowę'}
                          </span>
                          {c.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black shrink-0">
                              {c.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </aside>

      {/* PRAWA KOLUMNA: Rozmowa i kompozytor */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {mainTab === 'DOCS' && !activeCaseThread && !attachedDocId ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-500 p-8 text-center space-y-3 bg-slate-50/40">
            {caseCounts.todo === 0 ? (
              <>
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                </div>
                <div className="text-base font-black text-slate-900">
                  Wszystkie dokumenty i pytania są załatwione ✓
                </div>
                <div className="text-xs text-slate-500 max-w-sm">
                  Nowe prośby o podpis lub pytania z Biura pojawią się tutaj automatycznie w ciągu kilkunastu sekund.
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {caseCounts.waiting > 0 && (
                    <button
                      type="button"
                      onClick={() => setCaseFilter('WAITING')}
                      className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold cursor-pointer hover:bg-amber-100"
                    >
                      Zobacz w toku ({caseCounts.waiting})
                    </button>
                  )}
                  {caseCounts.done > 0 && (
                    <button
                      type="button"
                      onClick={() => setCaseFilter('DONE')}
                      className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-100"
                    >
                      Historia załatwionych ({caseCounts.done})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNewChatSearch('');
                      setNewChatOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer"
                  >
                    + Nowa rozmowa
                  </button>
                </div>
              </>
            ) : (
              <>
                <FileText className="w-10 h-10 opacity-35" />
                <div className="text-sm font-bold text-slate-700">
                  Wybierz sprawę dokumentu z listy po lewej
                </div>
              </>
            )}
          </div>
        ) : !activeContact && !activeCaseThread ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center space-y-2">
            <MessageSquare className="w-10 h-10 opacity-40" />
            <div className="text-sm font-bold text-slate-600">
              Wybierz osobę z listy po lewej
            </div>
            <div className="text-xs max-w-sm">
              Wyślij wiadomość, nagraj notatkę głosową lub podepnij dokument WZ/FV.
            </div>
          </div>
        ) : (
          <>
            {/* Nagłówek prawego panelu: oddzielny, czysty dla Dokumentu vs dla Osoby */}
            {(() => {
              const isDocMode =
                mainTab === 'DOCS' &&
                Boolean((activeCaseThread && !activeCaseThread.isGeneral) || attachedDocId);
              const pinnedDocId = activeCaseThread?.documentId || attachedDocId;
              const pinnedRec = pinnedDocId ? recordsById.get(pinnedDocId) : undefined;
              const pinnedTitle =
                activeCaseThread?.title || pinnedRec?.dokument?.numer || pinnedDocId;
              const pinnedSite =
                activeCaseThread?.siteName ||
                attachedSiteName ||
                String(pinnedRec?.polaDodatkowe?.przypisanaBudowa || '').trim();
              const pinnedSupplier =
                activeCaseThread?.supplierName ||
                String(pinnedRec?.dostawca?.nazwa || '').trim();
              const wf = activeCaseThread?.workflowStatus;
              const pinnedApproved = activeCaseThread
                ? activeCaseThread.isSigned
                : Boolean(pinnedDocId && docSignedOverrides[pinnedDocId]);
              const hasQuestion = Boolean(activeCaseThread?.hasOpenQuestion);

              return (
                <div className="px-4 py-2.5 border-b border-slate-200 bg-white space-y-2 shrink-0">
                  {isDocMode && pinnedDocId ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            wf === 'NEEDS_SIGNATURE' || wf === 'DISPUTED'
                              ? 'bg-rose-50 text-rose-600 border border-rose-200'
                              : wf === 'NEEDS_REPLY'
                                ? 'bg-amber-50 text-amber-600 border border-amber-200'
                                : wf === 'WAITING_FOR_PEER'
                                  ? 'bg-blue-50 text-blue-600 border border-blue-200'
                                  : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                          }`}
                        >
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-slate-900 truncate">
                              {pinnedTitle}
                            </span>
                            {pinnedApproved && !hasQuestion && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase">
                                PODPISANY
                              </span>
                            )}
                            {!pinnedApproved && wf === 'DISPUTED' && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-900 text-[9px] font-black uppercase">
                                ZGŁOSZONO PROBLEM
                              </span>
                            )}
                            {!pinnedApproved && wf !== 'DISPUTED' && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-black uppercase">
                                {wf === 'WAITING_FOR_PEER' ? 'CZEKA NA PODPIS' : 'DO PODPISU'}
                              </span>
                            )}
                            {hasQuestion && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-black uppercase">
                                DO WYJAŚNIENIA
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 truncate">
                            {pinnedSite && <span>📍 {pinnedSite}</span>}
                            {pinnedSupplier && <span>· {pinnedSupplier}</span>}
                            {activeContact && (
                              <span className="inline-flex items-center gap-1">
                                · Rozmowa z: <strong className="text-slate-700">{activeContact.displayName}</strong>
                                {activeContact.hasMobileApp && (
                                  <span
                                    title={`Push aktywny (${activeContact.deviceModel || 'Android'})`}
                                    className="inline-flex items-center text-emerald-600"
                                  >
                                    <Smartphone className="w-3 h-3" />
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void openDocumentPreview(pinnedDocId)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer transition ${
                            pinnedApproved && !hasQuestion
                              ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{pinnedApproved && !hasQuestion ? 'Podgląd skanu' : 'Podgląd i podpis'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadData(null, { silent: true })}
                          title="Odśwież"
                          className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : activeContact ? (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-indigo-700 text-white text-xs font-black flex items-center justify-center shrink-0">
                          {getInitials(activeContact.displayName)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-black text-slate-900 truncate">
                            {activeContact.displayName}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                            <span>{activeContact.roleName}</span>
                            {activeContact.hasMobileApp && (
                              <span
                                title={`Aplikacja mobilna aktywna (${activeContact.deviceModel || 'Android'})`}
                                className="text-emerald-700 font-semibold inline-flex items-center gap-0.5"
                              >
                                · <Smartphone className="w-3 h-3" /> Aplikacja
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadData(activeContact.uid, { silent: true })}
                        title="Odśwież"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Odśwież
                      </button>
                    </div>
                  ) : null}

              {/* Szybki wybór wielu odbiorców (multi-select z podziałem na działy + wysyłka do siebie) */}
              {!activeCaseThread && attachedDocId && (() => {
                const rec = recordsById.get(attachedDocId);
                const siteId =
                  typeof rec?.polaDodatkowe?.budowaId === 'string'
                    ? rec.polaDodatkowe.budowaId
                    : '';
                const selfEntry = currentUserUid
                  ? {
                      uid: currentUserUid,
                      displayName: `${activeOperator.name || 'Ja'} (Ty)`,
                      roleName: activeOperator.role || 'Kierownik / Admin',
                      department: classifyDepartment(
                        activeOperator.name || '',
                        activeOperator.role || ''
                      ).department,
                      isSiteMgr: false,
                      isSelf: true,
                    }
                  : null;
                const mappedContacts = contacts.map((c) => ({
                  uid: c.uid,
                  displayName: c.displayName,
                  roleName: c.roleName,
                  department: classifyDepartment(c.displayName, c.roleName).department,
                  isSiteMgr: Boolean(siteId && (c.managedSiteIds ?? []).includes(siteId)),
                  isSelf: false,
                }));
                const allSelectable = selfEntry ? [selfEntry, ...mappedContacts] : mappedContacts;
                const visibleRecipients = allSelectable.filter((item) => {
                  if (recipientDeptFilter === 'ALL') return true;
                  if (recipientDeptFilter === 'ASSIGNED') return item.isSiteMgr || item.isSelf;
                  return item.department === recipientDeptFilter;
                });
                const toggleRecipient = (uid: string) => {
                  setSelectedRecipientUids((prev) => {
                    const exists = prev.includes(uid);
                    const next = exists ? prev.filter((id) => id !== uid) : [...prev, uid];
                    if (next.length > 0 && !next.includes(activePeerUid || '')) {
                      setActivePeerUid(next[0]);
                    } else if (!exists && prev.length === 0) {
                      setActivePeerUid(uid);
                    }
                    return next;
                  });
                };

                return (
                  <div className="space-y-1.5 pt-0.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-[10px] font-black text-slate-500 uppercase mr-0.5">
                          Do ({selectedRecipientUids.length}):
                        </span>
                        {(
                          [
                            { id: 'ALL', label: 'Wszyscy' },
                            { id: 'ASSIGNED', label: 'Przypisani ★' },
                            { id: 'MANAGEMENT', label: 'Zarząd' },
                            { id: 'OFFICE', label: 'Biuro' },
                            { id: 'WAREHOUSE', label: 'Magazyn' },
                            { id: 'SITE_MANAGERS', label: 'Kierownicy' },
                            { id: 'DRIVERS', label: 'Kierowcy' },
                            { id: 'OTHER', label: 'Pozostali' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setRecipientDeptFilter(tab.id)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                              recipientDeptFilter === tab.id
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                      {visibleRecipients.length > 0 && (() => {
                        const pushCount = visibleRecipients.filter(
                          (v) =>
                            selectedRecipientUids.includes(v.uid) &&
                            contacts.find((c) => c.uid === v.uid)?.hasMobileApp
                        ).length;
                        return (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold shrink-0 ${
                              pushCount > 0 ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                            title="Powiadomienia Push na Androida wysyłane są automatycznie dla wybranych odbiorców z aplikacją"
                          >
                            <Smartphone className="w-3 h-3" />
                            {pushCount > 0 ? `Push auto (${pushCount})` : 'Tylko WWW'}
                          </span>
                        );
                      })()}
                      {visibleRecipients.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const visUids = visibleRecipients.map((v) => v.uid);
                            const allChecked = visUids.every((id) => selectedRecipientUids.includes(id));
                            setSelectedRecipientUids((prev) =>
                              allChecked
                                ? prev.filter((id) => !visUids.includes(id))
                                : Array.from(new Set([...prev, ...visUids]))
                            );
                          }}
                          className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer shrink-0"
                        >
                          {visibleRecipients.every((v) => selectedRecipientUids.includes(v.uid))
                            ? 'Odznacz grupę'
                            : 'Zaznacz grupę'}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {visibleRecipients.length === 0 ? (
                        <span className="text-[11px] text-slate-400 px-1">
                          Brak osób w tej grupie.
                        </span>
                      ) : (
                        visibleRecipients.map((u) => {
                          const isSelected = selectedRecipientUids.includes(u.uid);
                          return (
                            <button
                              key={u.uid}
                              type="button"
                              onClick={() => toggleRecipient(u.uid)}
                              title={u.roleName}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition cursor-pointer ${
                                isSelected
                                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                  : u.isSelf
                                    ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <span>{u.displayName}</span>
                              {u.isSiteMgr && (
                                <span
                                  className={`text-[9px] font-bold ${
                                    isSelected ? 'text-amber-300' : 'text-indigo-600'
                                  }`}
                                >
                                  ★
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Dla nowej rozmowy bez podpiętego dokumentu pozwalamy opcjonalnie wybrać dokument */}
              {!activeCaseThread && !attachedDocId && mainTab === 'PEOPLE' && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <select
                    value={attachedSiteName}
                    onChange={(e) => setAttachedSiteName(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 max-w-[190px]"
                  >
                    <option value="">Bez budowy (luźny czat)</option>
                    {constructionSites.map((s) => (
                      <option key={s.id} value={s.name}>
                        Budowa: {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={attachedDocId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setAttachedDocId(id);
                      const found = attachableDocs.find((d) => d.id === id);
                      if (found?.siteName && !attachedSiteName) {
                        setAttachedSiteName(found.siteName);
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 max-w-[260px]"
                  >
                    <option value="">Podepnij dokument WZ / FV (opcjonalnie)</option>
                    {attachableDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {mainTab === 'PEOPLE' && docSessions.items.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveDocSession('ALL')}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                      activeDocSession === 'ALL'
                        ? 'bg-indigo-700 text-white border-indigo-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Wszystkie ({peerMessages.length})
                  </button>
                  {docSessions.items.map((ds) => (
                    <button
                      key={ds.key}
                      type="button"
                      onClick={() => {
                        setActiveDocSession(ds.key);
                        if (ds.docId) setAttachedDocId(ds.docId);
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                        activeDocSession === ds.key
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                      }`}
                    >
                      📄 {ds.label} ({ds.count})
                    </button>
                  ))}
                  {docSessions.generalCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveDocSession('GENERAL')}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                        activeDocSession === 'GENERAL'
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Ogólne ({docSessions.generalCount})
                    </button>
                  )}
                </div>
              )}
            </div>
              );
            })()}

            {/* Pasek wiadomości / komunikatów */}
            {(noticeMsg || errorMsg) && (
              <div className="px-4 pt-2">
                {noticeMsg && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-900">
                    {noticeMsg}
                  </div>
                )}
                {errorMsg && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-800">
                    {errorMsg}
                  </div>
                )}
              </div>
            )}

            {/* Wątek rozmowy */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5 bg-slate-50/50">
              {threadMessages.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-400">
                  Brak wcześniejszych wiadomości{activeContact ? ` z ${activeContact.displayName}` : ''}.
                </div>
              ) : (
                threadMessages.map((m) => {
                  const isMine = m.senderUid === currentUserUid;
                  if (m.kind === 'SYSTEM_ACTION') {
                    return (
                      <div key={m.id} className="flex justify-center py-0.5">
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs max-w-[90%]">
                          <span>{m.text}</span>
                          <span className="text-[10px] text-slate-400 font-normal shrink-0">
                            {fmtTime(m.createdAtIso)}
                          </span>
                        </div>
                      </div>
                    );
                  }
                  const hasMultipleRecipients =
                    isMine && Array.isArray(m.recipientNames) && m.recipientNames.length > 1;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {!isMine && mainTab === 'DOCS' && (
                        <span className="text-[10px] font-bold text-slate-500 px-1.5 mb-0.5">
                          {m.senderName}
                        </span>
                      )}
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs space-y-1 ${
                          isMine
                            ? 'bg-indigo-700 text-white rounded-br-sm'
                            : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        {(m.kind !== 'TEXT' ||
                          m.transcribedFromVoice ||
                          m.category ||
                          (m.categories && m.categories.length > 0)) && (
                          <div
                            className={`text-[10px] font-black uppercase tracking-wide flex flex-wrap items-center gap-1 ${
                              isMine ? 'text-indigo-200' : 'text-indigo-700'
                            }`}
                          >
                            {m.kind === 'SIGN_REMINDER' && <BellRing className="w-3 h-3" />}
                            {m.transcribedFromVoice && <Mic className="w-3 h-3" />}
                            {formatMessengerKindLabel(m.kind)}
                            {Array.isArray(m.categories) && m.categories.length > 0
                              ? ` · ${m.categories
                                  .map((cat) => formatMessengerCategoryLabel(cat))
                                  .filter(Boolean)
                                  .join(' · ')}`
                              : m.category
                                ? ` · ${formatMessengerCategoryLabel(m.category)}`
                                : ''}
                            {m.transcribedFromVoice ? ' · Transkrypcja' : ''}
                          </div>
                        )}
                        <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>

                        {hasMultipleRecipients && (
                          <div className="text-[10px] text-indigo-200 pt-0.5">
                            Wysłano do: {m.recipientNames!.join(', ')}
                          </div>
                        )}

                        {m.context && mainTab === 'PEOPLE' && (m.context.siteName || m.context.documentNumber) && (
                          <div
                            className={`flex flex-wrap gap-1 pt-1 text-[10px] font-mono ${
                              isMine ? 'text-indigo-100' : 'text-slate-600'
                            }`}
                          >
                            {m.context.siteName && (
                              <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 ${isMine ? 'bg-white/15' : 'bg-slate-100'}`}>
                                <Building2 className="w-2.5 h-2.5" />
                                {m.context.siteName}
                              </span>
                            )}
                            {m.context.documentNumber && (
                              m.context.documentId ? (
                                <button
                                  type="button"
                                  onClick={() => void openDocumentPreview(m.context!.documentId!)}
                                  title="Otwórz podgląd pozycji i podpisz dokument"
                                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 cursor-pointer underline-offset-2 hover:underline ${
                                    isMine ? 'bg-white/20 hover:bg-white/30' : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                                  }`}
                                >
                                  <FileText className="w-2.5 h-2.5" />
                                  {m.context.documentNumber} · Podgląd / Podpisz
                                </button>
                              ) : (
                                <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 ${isMine ? 'bg-white/15' : 'bg-slate-100'}`}>
                                  <FileText className="w-2.5 h-2.5" />
                                  {m.context.documentNumber}
                                </span>
                              )
                            )}
                          </div>
                        )}
                        {m.context?.siteAliasProposal && canResolveAliasProposals && (
                          <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-950 space-y-2">
                            <div className="font-semibold">
                              Propozycja aliasu: <strong className="font-mono">„{m.context.siteAliasProposal.proposedAlias}”</strong> → budowa <strong>„{m.context.siteAliasProposal.targetSiteName}”</strong>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={resolvingAliasKey === m.context.siteAliasProposal.proposalKey}
                                onClick={() =>
                                  void handleResolveSiteAliasProposal(
                                    m.context!.siteAliasProposal!,
                                    'ADD_ALIAS'
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                              >
                                {resolvingAliasKey === m.context.siteAliasProposal.proposalKey
                                  ? 'Zapisuję…'
                                  : '+ Dopisz alias do budowy'}
                              </button>
                              <button
                                type="button"
                                disabled={resolvingAliasKey === m.context.siteAliasProposal.proposalKey}
                                onClick={() =>
                                  void handleResolveSiteAliasProposal(
                                    m.context!.siteAliasProposal!,
                                    'DISMISS'
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 font-semibold cursor-pointer"
                              >
                                Odrzuć
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 px-1 mt-0.5 text-[10px] text-slate-400">
                        <span>{fmtTime(m.createdAtIso)}</span>
                        {isMine && m.pushDelivery?.requested && (
                          <span
                            className={
                              m.pushDelivery.sentCount > 0 ? 'text-emerald-600 font-bold' : 'text-slate-400'
                            }
                          >
                            {m.pushDelivery.sentCount > 0
                              ? `Push ✓ (${m.pushDelivery.sentCount})`
                              : 'Push: brak urz.'}
                          </span>
                        )}
                        {m.readAtIso && isMine && (
                          <span className="inline-flex items-center gap-0.5 text-indigo-600">
                            <CheckCheck className="w-3 h-3" /> Przeczytano
                          </span>
                        )}
                        {m.resolvedByName && (
                          <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            {m.resolvedAction === 'SIGNED'
                              ? `Podpisane przez ${m.resolvedByName}`
                              : m.resolvedAction === 'DISPUTED'
                                ? `Odrzucone / uwaga: ${m.resolvedByName}`
                                : `Odpowiedziane przez ${m.resolvedByName}`}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={threadEndRef} />
            </div>

            {/* Kontekstowy dół ekranu: dopasowany do stanu dokumentu */}
            {(() => {
              const wf = activeCaseThread?.workflowStatus;
              const docId = activeCaseThread?.documentId || attachedDocId;
              const isNewMultiSend = !activeCaseThread && Boolean(attachedDocId);
              const showUnsignedBar =
                activeCaseThread &&
                !activeCaseThread.isGeneral &&
                !activeCaseThread.isSigned &&
                wf !== 'WAITING_FOR_PEER' &&
                Boolean(docId);
              const showNeedsReplyBar =
                activeCaseThread &&
                !activeCaseThread.isGeneral &&
                wf === 'NEEDS_REPLY';
              const showTopicBar = isNewMultiSend || showTopicPicker;

              return (
                <div className="border-t border-slate-200 bg-white shrink-0">
                  {/* Stan A: Dokument czeka na podpis — czyste przyciski decyzji */}
                  {showUnsignedBar && docId && (
                    <div className="px-3.5 py-2 border-b border-rose-100 bg-rose-50/70 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openDocumentPreview(docId)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-black cursor-pointer shadow-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Otwórz skan i podpisz
                      </button>
                      <button
                        type="button"
                        disabled={quickSigningDocId === docId}
                        onClick={() => void quickSignDocument(docId)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        {quickSigningDocId === docId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Szybki podpis
                      </button>
                      <button
                        type="button"
                        onClick={() => void openDocumentPreview(docId, { focusDispute: true })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Zgłoś problem
                      </button>
                    </div>
                  )}

                  {/* Stan B: Podpisany, ale przyszło nowe pytanie — szybkie odpowiedzi */}
                  {showNeedsReplyBar && (
                    <div className="px-3.5 py-2 border-b border-amber-200 bg-amber-50/70 space-y-1.5">
                      <div className="text-[11px] font-bold text-amber-950 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        {activeCaseThread.isSigned
                          ? 'Dokument jest już podpisany, ale czeka pytanie do wyjaśnienia:'
                          : 'Nowa odpowiedź w sprawie — możesz odpisać lub otworzyć skan:'}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {MANAGER_QUICK_REPLIES.map((qr) => (
                          <button
                            key={qr}
                            type="button"
                            onClick={() => {
                              setDraftKind('TEXT');
                              setDraftText(qr);
                              setTranscribedFromVoice(false);
                            }}
                            className="px-2 py-0.5 rounded-full border border-emerald-200 bg-white hover:bg-emerald-50 text-[10px] font-semibold text-emerald-800 cursor-pointer"
                          >
                            {qr}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Stan D / rozwinięte tematy (dla Biura zakładającego nowe pytanie) */}
                  {showTopicBar && (
                    <div className="px-3.5 py-1.5 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center gap-1.5">
                      {TOPIC_PILLS.map((pill) => {
                        const isSelected = selectedCategories.includes(pill.id);
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => {
                              setSelectedCategories((prev) => {
                                const exists = prev.includes(pill.id);
                                const next = exists ? prev.filter((id) => id !== pill.id) : [...prev, pill.id];
                                const allAutoPrompts = new Set(TOPIC_PILLS.map((p) => p.placeholder));
                                const isAutoText =
                                  !draftText.trim() ||
                                  allAutoPrompts.has(draftText.trim()) ||
                                  draftText
                                    .trim()
                                    .split('\n')
                                    .every((line) => allAutoPrompts.has(line.trim()));
                                if (isAutoText) {
                                  const nextPrompts = TOPIC_PILLS.filter((p) => next.includes(p.id)).map(
                                    (p) => p.placeholder
                                  );
                                  setDraftText(nextPrompts.join('\n'));
                                }
                                return next;
                              });
                              setTranscribedFromVoice(false);
                            }}
                            className={`px-2.5 py-1 rounded-full border text-[10px] font-bold cursor-pointer transition ${
                              isSelected
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : 'border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-300 text-slate-700'
                            }`}
                          >
                            {pill.label}
                          </button>
                        );
                      })}
                      {!isNewMultiSend && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowTopicPicker(false);
                            setSelectedCategories([]);
                          }}
                          className="ml-auto text-[10px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Ukryj tematy
                        </button>
                      )}
                    </div>
                  )}

                  {/* Stan C / kompaktowe pole odpowiedzi + mikrofon + opcjonalny przycisk nowego pytania */}
                  <div className="p-2.5 space-y-1">
                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        disabled={transcribing}
                        onClick={() => void handleToggleVoiceRecord()}
                        title={isRecording ? 'Zatrzymaj i zamień na tekst' : 'Nagraj notatkę głosową (zamiana na tekst)'}
                        className={`shrink-0 inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold border cursor-pointer transition disabled:opacity-50 ${
                          isRecording
                            ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                            : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-300'
                        }`}
                      >
                        {transcribing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : isRecording ? (
                          <>
                            <Square className="w-3.5 h-3.5 fill-current" />
                            <span className="font-mono text-[11px]">{recordingSec}s</span>
                          </>
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                      </button>

                      {!isNewMultiSend && !showTopicPicker && activeCaseThread && !activeCaseThread.isGeneral && (
                        <button
                          type="button"
                          onClick={() => setShowTopicPicker(true)}
                          title="Otwórz nowe pytanie z tematem (np. cena, ilość, skan)"
                          className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 px-2.5 py-2 text-[11px] font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Temat</span>
                        </button>
                      )}

                      <textarea
                        rows={1}
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleSendMessage(false);
                          }
                        }}
                        placeholder={
                          transcribing
                            ? 'Przetwarzam nagranie głosowe na tekst...'
                            : showUnsignedBar
                              ? 'Odpisz lub dopytaj bez podpisywania… (Enter = wyślij)'
                              : activeCaseThread && !activeCaseThread.isGeneral
                                ? 'Dopisz komentarz lub odpowiedź… (Enter = wyślij)'
                                : `Napisz wiadomość${activeContact ? ` do ${activeContact.displayName}` : ''}… (Enter = wyślij)`
                        }
                        className="flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500 max-h-28"
                      />

                      <button
                        type="button"
                        disabled={
                          sending ||
                          !draftText.trim() ||
                          transcribing ||
                          (!activeCaseThread && Boolean(attachedDocId) && selectedRecipientUids.length === 0)
                        }
                        onClick={() => void handleSendMessage(false)}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-3.5 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        <span>
                          {!activeCaseThread && attachedDocId && selectedRecipientUids.length > 1
                            ? `Wyślij (${selectedRecipientUids.length})`
                            : 'Wyślij'}
                        </span>
                      </button>
                    </div>

                    {transcribedFromVoice && (
                      <div className="text-[10px] font-bold text-indigo-700 px-1">
                        🎙️ Tekst z notatki głosowej — możesz poprawić przed wysłaniem
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </>
        )}
      </div>

      {/* Modal nowej konwersacji (+) z wyszukiwarką i podziałem na działy */}
      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setNewChatOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900">Nowa konwersacja</h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={newChatSearch}
                  onChange={(e) => setNewChatSearch(e.target.value)}
                  placeholder="Szukaj osoby, magazynu, zarządu..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {newChatGroupedContacts.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  Brak pasujących kontaktów.
                </div>
              ) : (
                newChatGroupedContacts.map((group) => (
                  <div key={group.dept} className="space-y-1.5">
                    <div className="px-1 pt-1 text-[10px] font-black tracking-wide text-slate-500 uppercase">
                      {group.title}
                    </div>
                    {group.items.map((c) => (
                      <button
                        key={c.uid}
                        type="button"
                        onClick={() => {
                          setNewChatOpen(false);
                          setMainTab('PEOPLE');
                          handleSelectContact(c.uid);
                        }}
                        className="w-full text-left rounded-xl px-2.5 py-2 flex items-center gap-2.5 border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 transition cursor-pointer"
                      >
                        <DepartmentBadgeIcon
                          department={group.dept}
                          isWarehouse={c.isWarehouse}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            {c.displayName}
                          </div>
                          <div className="text-[10px] text-blue-600 font-semibold truncate">
                            {c.roleName}
                          </div>
                        </div>
                        {c.hasMobileApp && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700 font-bold shrink-0">
                            <Smartphone className="w-3 h-3" /> Push
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Czysty podgląd Split-View (skan po lewej, tylko Potwierdź / Odrzuć po prawej) */}
      {docPreviewOpen && (() => {
        const previewThread = docPreview
          ? allCaseThreads.find((t) => t.documentId === docPreview.documentId) ?? null
          : null;
        const hasOpenQuestion = Boolean(previewThread?.hasOpenQuestion);
        const isSigned = Boolean(docPreview?.isSigned);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
            onClick={() => { if (!docActionBusy) setDocPreviewOpen(false); }}
          >
            <div
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Czysty pasek górny */}
              <div className="px-5 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex items-center justify-center px-2 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-black shrink-0">
                    {docPreview?.docType || 'WZ'}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-black text-slate-900 truncate">
                        {docPreview ? docPreview.docNumber : 'Podgląd dokumentu'}
                      </h3>
                      {docPreview && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            isSigned
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isSigned
                            ? `PODPISANY${docPreview.signedBy ? ` (${docPreview.signedBy})` : ''}`
                            : 'OCZEKUJE NA PODPIS'}
                        </span>
                      )}
                      {hasOpenQuestion && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-black">
                          DO WYJAŚNIENIA
                        </span>
                      )}
                    </div>
                    {docPreview && (
                      <p className="text-[11px] text-slate-500 truncate">
                        {[
                          docPreview.supplierName,
                          docPreview.supplierNip ? `NIP ${docPreview.supplierNip}` : '',
                          docPreview.siteName ? `Budowa: ${docPreview.siteName}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={docActionBusy}
                  onClick={() => setDocPreviewOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
                  title="Zamknij"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Split-View: skan po lewej, dane + pytanie + decyzja po prawej */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
                {/* LEWA KOLUMNA: Oryginał dokumentu */}
                <div className="lg:col-span-6 bg-slate-100/90 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-[260px] overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-slate-200 bg-white/80 flex items-center justify-between gap-2 text-[11px] shrink-0">
                    <span className="font-semibold text-slate-600 truncate">Oryginał dokumentu</span>
                    {previewScanUrl && !previewScanMime.includes('pdf') && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewScanZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                          className="w-6 h-6 rounded border border-slate-300 bg-white font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-11 text-center font-mono text-[10px] font-bold text-slate-700">
                          {Math.round(previewScanZoom * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => setPreviewScanZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                          className="w-6 h-6 rounded border border-slate-300 bg-white font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 overflow-auto p-3 flex">
                    {previewScanLoading ? (
                      <div className="m-auto flex items-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Ładowanie skanu...
                      </div>
                    ) : previewScanUrl ? (
                      previewScanMime.includes('pdf') ? (
                        <iframe
                          src={previewScanUrl}
                          title={docPreview?.docNumber || 'Dokument'}
                          className="w-full h-full border-0 rounded bg-white shadow"
                        />
                      ) : (
                        <img
                          src={previewScanUrl}
                          alt={docPreview?.docNumber || 'Dokument'}
                          style={{ transform: `scale(${previewScanZoom})`, transformOrigin: 'top center' }}
                          className="max-w-full rounded shadow-sm bg-white transition-transform mx-auto"
                        />
                      )
                    ) : (
                      <div className="m-auto text-center text-xs text-slate-400 p-6">
                        Brak podpiętego skanu dla tego dokumentu. Pozycje widzisz po prawej stronie.
                      </div>
                    )}
                  </div>
                </div>

                {/* PRAWA KOLUMNA: Podsumowanie, pozycje, pytanie i decyzja */}
                <div className="lg:col-span-6 flex flex-col min-h-0 overflow-hidden bg-white">
                  <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
                    {docPreviewLoading ? (
                      <div className="py-16 flex items-center justify-center gap-2 text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Pobieram dokument...
                      </div>
                    ) : docPreview ? (
                      <>
                        {/* KPI */}
                        <div className="grid grid-cols-3 gap-2">
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Brutto</div>
                            <div className="text-sm font-mono font-black text-slate-900 mt-0.5">
                              {docPreview.totalGross.toFixed(2)} {docPreview.currency}
                            </div>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Netto</div>
                            <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                              {docPreview.totalNet.toFixed(2)} {docPreview.currency}
                            </div>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Data</div>
                            <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                              {docPreview.issueDate || '—'}
                            </div>
                          </div>
                        </div>

                        {/* Checklista spraw do załatwienia przy tym dokumencie */}
                        {(!isSigned || hasOpenQuestion) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            {!isSigned && (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 font-extrabold text-rose-900">
                                <span>✍️</span>
                                <span>{hasOpenQuestion ? '1. Podpisz lub odrzuć dokument' : 'Podpisz lub odrzuć dokument'}</span>
                              </span>
                            )}
                            {hasOpenQuestion && (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-100 px-2.5 py-1 font-extrabold text-amber-950">
                                <span>⏳</span>
                                <span>{!isSigned ? '2. Wyślij odpowiedź na pytanie' : 'Odpowiedz na pytanie'}</span>
                              </span>
                            )}
                          </div>
                        )}

                        {/* Pytanie / historia rozmowy — wyraźnie wyróżnione */}
                        {previewThread && previewThread.messages.length > 0 && (
                          <div
                            className={`rounded-xl p-3.5 space-y-2.5 ${
                              hasOpenQuestion
                                ? 'border-2 border-amber-400 bg-amber-50 shadow-xs'
                                : 'border border-slate-200 bg-slate-50'
                            }`}
                          >
                            <div
                              className={`text-xs font-black uppercase tracking-wide flex items-center gap-1.5 ${
                                hasOpenQuestion ? 'text-amber-950' : 'text-slate-700'
                              }`}
                            >
                              <MessageSquare className="w-4 h-4 shrink-0" />
                              {hasOpenQuestion
                                ? 'Pytanie do wyjaśnienia'
                                : `Historia rozmowy (${previewThread.messages.length})`}
                            </div>
                            {previewThread.categoryLabel && hasOpenQuestion && (
                              <div className="text-[11px] font-bold text-amber-900">
                                Tematy: {previewThread.categoryLabel}
                              </div>
                            )}
                            <div className="max-h-40 overflow-y-auto space-y-2">
                              {previewThread.messages.slice(-4).map((pm) => (
                                <div
                                  key={pm.id}
                                  className={`rounded-lg px-3 py-2.5 ${
                                    hasOpenQuestion
                                      ? 'bg-white border border-amber-300 shadow-2xs'
                                      : 'bg-white border border-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500 mb-1">
                                    <span>{pm.senderName}</span>
                                    <span>{fmtTime(pm.createdAtIso)}</span>
                                  </div>
                                  <div className="text-[13px] leading-snug font-semibold text-slate-900 whitespace-pre-wrap">
                                    {pm.text}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tabela pozycji */}
                        {docPreview.items.length > 0 && (
                          <div className="border border-slate-200 rounded-xl overflow-hidden">
                            <table className="w-full text-left border-collapse">
                              <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                                <tr>
                                  <th className="px-2.5 py-2 font-bold">Lp</th>
                                  <th className="px-2.5 py-2 font-bold">Pozycja</th>
                                  <th className="px-2.5 py-2 font-bold text-right">Ilość</th>
                                  <th className="px-2.5 py-2 font-bold text-right">Netto</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {docPreview.items.map((it) => (
                                  <tr key={`${it.lp}-${it.name}`} className="hover:bg-slate-50/70">
                                    <td className="px-2.5 py-2 text-slate-400 font-mono">{it.lp}</td>
                                    <td className="px-2.5 py-2 font-semibold text-slate-900">{it.name}</td>
                                    <td className="px-2.5 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                                      {it.quantity} {it.unit}
                                    </td>
                                    <td className="px-2.5 py-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                      {it.totalNet.toFixed(2)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {docPreviewError && (
                          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-semibold">
                            {docPreviewError}
                          </div>
                        )}

                        {/* Pole odpowiedzi / powodu odrzucenia */}
                        {(!isSigned || hasOpenQuestion) && (
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold text-slate-700">
                              {hasOpenQuestion
                                ? 'Twoja odpowiedź / wyjaśnienie (wymagane przy pytaniu):'
                                : 'Komentarz lub powód odrzucenia (opcjonalnie przy podpisie):'}
                            </label>
                            <textarea
                              rows={3}
                              autoFocus={focusReplyOnOpen}
                              value={previewReplyText}
                              onChange={(e) => setPreviewReplyText(e.target.value)}
                              placeholder={
                                hasOpenQuestion
                                  ? 'Wpisz krótką odpowiedź dla Biura…'
                                  : 'np. Towar zgodny / brakowało 2 szt…'
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                            <div className="flex flex-wrap gap-1">
                              {MANAGER_QUICK_REPLIES.map((qr) => (
                                <button
                                  key={qr}
                                  type="button"
                                  onClick={() => setPreviewReplyText(qr)}
                                  className="px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-indigo-50 text-[10px] font-semibold text-slate-700 cursor-pointer"
                                >
                                  {qr}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : null}
                  </div>

                  {/* Jasne, niezależne akcje: można odpowiedzieć przed podpisem albo podpisać razem z komentarzem */}
                  {docPreview && (!isSigned || hasOpenQuestion) && (
                    <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 space-y-2 shrink-0">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <button
                          type="button"
                          disabled={docActionBusy}
                          onClick={() => void submitDocAcceptance('DISPUTE', docPreview.documentId)}
                          className="px-4 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          Odrzuć / Zgłoś problem
                        </button>

                        <div className="flex flex-wrap items-center gap-2">
                          {hasOpenQuestion && (
                            <button
                              type="button"
                              disabled={docActionBusy || !previewReplyText.trim()}
                              title="Wyślij odpowiedź na pytanie (nie wymaga wcześniejszego podpisu)"
                              onClick={() => void submitDocAcceptance('REPLY_ONLY', docPreview.documentId)}
                              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer disabled:opacity-40 shadow-sm"
                            >
                              {docActionBusy ? 'Wysyłam...' : 'Wyślij odpowiedź'}
                            </button>
                          )}
                          {!isSigned && (
                            <button
                              type="button"
                              disabled={docActionBusy}
                              title="Podpisz dokument (z ewentualnym komentarzem z pola wyżej)"
                              onClick={() => void submitDocAcceptance('SIGN', docPreview.documentId)}
                              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer disabled:opacity-40 shadow-sm"
                            >
                              {docActionBusy
                                ? 'Zapisuję...'
                                : previewReplyText.trim()
                                  ? '✓ Podpisz i wyślij'
                                  : '✓ Podpisz dokument'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
