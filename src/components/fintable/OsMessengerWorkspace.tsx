'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Building2,
  CheckCheck,
  CheckCircle2,
  Crown,
  FileText,
  HardHat,
  Link2,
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
  X,
} from 'lucide-react';
import {
  formatMessengerCategoryLabel,
  formatMessengerKindLabel,
  MESSENGER_CASE_CATEGORIES,
  MESSENGER_QUICK_TEMPLATES,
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

interface OsMessengerWorkspaceProps {
  activeOperator: OperatorProfile;
  constructionSites: ConstructionSite[];
  records: IncomingDocumentRecord[];
  getAuthToken?: () => Promise<string | null>;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?';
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

type ContactDepartment = 'OFFICE_AND_WAREHOUSE' | 'MANAGEMENT' | 'SITE_MANAGERS';
type ThreadDocStatus = 'PENDING_SIGNATURE' | 'APPROVED' | 'GENERAL';
type CaseFilter = 'ALL' | 'NEEDS_SIGNATURE' | 'APPROVED' | 'GENERAL';

const DEPARTMENT_META: Record<
  ContactDepartment,
  { title: string; order: number }
> = {
  OFFICE_AND_WAREHOUSE: { title: '🏢 BIURO & MAGAZYN', order: 0 },
  MANAGEMENT: { title: '👑 ZARZĄD & PRZEŁOŻENI', order: 1 },
  SITE_MANAGERS: { title: '👷 KIEROWNICY BUDÓW', order: 2 },
};

function classifyDepartment(displayName: string, roleName: string): {
  department: ContactDepartment;
  isWarehouse: boolean;
} {
  const hay = `${displayName} ${roleName}`.toLowerCase();
  const isWarehouse =
    hay.includes('magazyn') || hay.includes('sprzęt') || hay.includes('sprzet') || hay.includes('logist');
  const isOffice =
    hay.includes('biur') || hay.includes('księg') || hay.includes('ksieg') || hay.includes('faktur') || hay.includes('sekretar');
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

  if (isManagement && !isOffice && !isWarehouse) {
    return { department: 'MANAGEMENT', isWarehouse: false };
  }
  if (isWarehouse) return { department: 'OFFICE_AND_WAREHOUSE', isWarehouse: true };
  if (isOffice) return { department: 'OFFICE_AND_WAREHOUSE', isWarehouse: false };
  return { department: 'SITE_MANAGERS', isWarehouse: false };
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
  if (isWarehouse) {
    return (
      <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
        <Store className="w-4 h-4" />
      </div>
    );
  }
  if (department === 'OFFICE_AND_WAREHOUSE') {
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
  return (
    <div className="w-9 h-9 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
      <HardHat className="w-4 h-4" />
    </div>
  );
}

interface CaseThread {
  key: string;
  isGeneral: boolean;
  title: string;
  subtitle: string;
  status: ThreadDocStatus;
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
  siteName?: string;
  messages: OsMessengerMessage[];
}

export const OsMessengerWorkspace: React.FC<OsMessengerWorkspaceProps> = ({
  constructionSites,
  records,
  getAuthToken,
}) => {
  const [currentUserUid, setCurrentUserUid] = useState('');
  const [contacts, setContacts] = useState<OsMessengerContact[]>([]);
  const [messages, setMessages] = useState<OsMessengerMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [mainTab, setMainTab] = useState<'DOCS' | 'PEOPLE'>('DOCS');
  const [caseFilter, setCaseFilter] = useState<CaseFilter>('ALL');
  const [contactSearch, setContactSearch] = useState('');
  const [contactFilter, setContactFilter] = useState<'ALL' | 'WITH_APP' | 'MANAGERS'>('ALL');
  const [activeThreadKey, setActiveThreadKey] = useState<string | null>(null);
  const [activePeerUid, setActivePeerUid] = useState<string | null>(null);
  const [activeDocSession, setActiveDocSession] = useState<string>('ALL');
  const [readThreadKeys, setReadThreadKeys] = useState<Set<string>>(() => new Set());
  const [docSignedOverrides, setDocSignedOverrides] = useState<Record<string, boolean>>({});
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState('');

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [draftKind, setDraftKind] = useState<OsMessengerMessageKind>('TEXT');
  const [draftCategory, setDraftCategory] = useState<OsMessengerCategory | ''>('');
  const [transcribedFromVoice, setTranscribedFromVoice] = useState(false);
  const [sendPush, setSendPush] = useState(true);
  const [linkToKnowledge, setLinkToKnowledge] = useState(false);
  const [attachedSiteName, setAttachedSiteName] = useState('');
  const [attachedDocId, setAttachedDocId] = useState('');
  const [sending, setSending] = useState(false);
  const [linkingId, setLinkingId] = useState<string | null>(null);

  // Document preview & signing modal state
  const [docPreviewOpen, setDocPreviewOpen] = useState(false);
  const [docPreviewLoading, setDocPreviewLoading] = useState(false);
  const [docPreviewError, setDocPreviewError] = useState<string | null>(null);
  const [docActionBusy, setDocActionBusy] = useState(false);
  const [showDisputeInput, setShowDisputeInput] = useState(false);
  const [disputeComment, setDisputeComment] = useState('');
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
    signatureStatus: string;
    signedBy: string;
  } | null>(null);

  const openDocumentPreview = async (documentId: string) => {
    setDocPreviewOpen(true);
    setDocPreviewLoading(true);
    setDocPreviewError(null);
    setDocPreview(null);
    setShowDisputeInput(false);
    setDisputeComment('');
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
    } catch (err) {
      setDocPreviewError(err instanceof Error ? err.message : 'Błąd ładowania dokumentu.');
    } finally {
      setDocPreviewLoading(false);
    }
  };

  const submitDocAcceptance = async (action: 'SIGN' | 'DISPUTE', documentId: string) => {
    setDocActionBusy(true);
    setDocPreviewError(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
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
          ...(action === 'DISPUTE' && disputeComment.trim()
            ? { comment: disputeComment.trim() }
            : {}),
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać decyzji.');
      }
      setDocPreviewOpen(false);
      if (action === 'SIGN') {
        setDocSignedOverrides((prev) => ({ ...prev, [documentId]: true }));
      }
      setNoticeMsg(
        action === 'SIGN'
          ? 'Dokument został podpisany / zaakceptowany.'
          : 'Zgłoszono uwagę / odrzucenie dokumentu.'
      );
      setTimeout(() => setNoticeMsg(null), 4000);
    } catch (err) {
      setDocPreviewError(err instanceof Error ? err.message : 'Błąd zapisu decyzji.');
    } finally {
      setDocActionBusy(false);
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
    async (withUid?: string | null) => {
      setErrorMsg(null);
      try {
        const token = getAuthToken ? await getAuthToken() : null;
        const qs = withUid ? `?withUid=${encodeURIComponent(withUid)}` : '';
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
        setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania komunikatora.');
      } finally {
        setLoading(false);
      }
    },
    [getAuthToken]
  );

  useEffect(() => {
    void loadData(null);
  }, [loadData]);

  const activeContact = useMemo(
    () => contacts.find((c) => c.uid === activePeerUid) ?? null,
    [contacts, activePeerUid]
  );

  useEffect(() => {
    if (activeContact) {
      setSendPush(activeContact.hasMobileApp);
    }
  }, [activeContact]);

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
      if (m.senderUid !== currentUserUid && m.recipientUid !== currentUserUid) continue;
      const peerUid = m.senderUid === currentUserUid ? m.recipientUid : m.senderUid;
      const docKey = m.context?.documentId || m.context?.documentNumber;
      const groupKey = docKey || `GENERAL:${peerUid}`;
      const list = grouped.get(groupKey);
      if (list) list.push(m);
      else grouped.set(groupKey, [m]);
    }

    const result: CaseThread[] = [];
    for (const [groupKey, threadMsgs] of grouped.entries()) {
      const sorted = [...threadMsgs].sort((a, b) =>
        String(a.createdAtIso || '').localeCompare(String(b.createdAtIso || ''))
      );
      const lastMsg = sorted[sorted.length - 1];
      const isGeneral = groupKey.startsWith('GENERAL:');
      const peerUid = lastMsg.senderUid === currentUserUid ? lastMsg.recipientUid : lastMsg.senderUid;
      const peerContact = contactsByUid.get(peerUid);
      const peerName =
        peerContact?.displayName ||
        (lastMsg.senderUid === currentUserUid ? lastMsg.recipientName : lastMsg.senderName) ||
        'Pracownik';
      const peerRole = peerContact?.roleName || 'Biuro';

      const ctxMsg = [...sorted]
        .reverse()
        .find((m) => Boolean(m.context?.documentId || m.context?.documentNumber));
      const ctx = ctxMsg?.context ?? lastMsg.context;
      const documentId = ctx?.documentId;
      const docRec = documentId ? recordsById.get(documentId) : undefined;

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

      let status: ThreadDocStatus = 'GENERAL';
      if (!isGeneral) {
        if (documentId && Object.prototype.hasOwnProperty.call(docSignedOverrides, documentId)) {
          status = docSignedOverrides[documentId] ? 'APPROVED' : 'PENDING_SIGNATURE';
        } else if (docRec) {
          const obieg = (docRec as unknown as { obiegPodpisow?: { status?: string } }).obiegPodpisow;
          const mgr = (docRec as unknown as { manager_signature?: { is_signed?: boolean } }).manager_signature;
          const signed =
            Boolean(mgr?.is_signed) ||
            obieg?.status === 'PODPISANY' ||
            obieg?.status === 'PODPISANY_AUTOMATYCZNIE';
          status = signed ? 'APPROVED' : 'PENDING_SIGNATURE';
        } else {
          status = inferStatusFromMessages(false, sorted);
        }
      }

      const categoryLabel =
        [...sorted]
          .reverse()
          .map(
            (m) =>
              formatMessengerCategoryLabel(m.category) ||
              (m.kind === 'SIGN_REMINDER' ? 'Brakujący podpis WZ' : '')
          )
          .find(Boolean) || '';

      const lastSenderLabel =
        lastMsg.senderUid === currentUserUid
          ? 'Ty'
          : peerRole.toLowerCase().includes('biuro') || lastMsg.senderName.toLowerCase().includes('biuro')
          ? 'Biuro'
          : lastMsg.senderName.split(/\s+/)[0] || 'Biuro';

      const unreadCount = readThreadKeys.has(groupKey)
        ? 0
        : sorted.filter((m) => m.recipientUid === currentUserUid && !m.readAtIso).length;

      result.push({
        key: groupKey,
        isGeneral,
        title,
        subtitle,
        status,
        categoryLabel,
        lastSenderLabel,
        lastMessageText: String(lastMsg.text || '').replace(/\s+/g, ' ').trim(),
        lastMessageAtIso: lastMsg.createdAtIso,
        unreadCount,
        peerUid,
        peerName,
        peerRole,
        documentId,
        documentNumber: ctx?.documentNumber || docRec?.dokument?.numer,
        siteName,
        messages: sorted,
      });
    }

    return result.sort((a, b) => {
      if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
      if ((a.status === 'PENDING_SIGNATURE') !== (b.status === 'PENDING_SIGNATURE')) {
        return a.status === 'PENDING_SIGNATURE' ? -1 : 1;
      }
      return String(b.lastMessageAtIso || '').localeCompare(String(a.lastMessageAtIso || ''));
    });
  }, [currentUserUid, contacts, messages, recordsById, docSignedOverrides, readThreadKeys]);

  const caseCounts = useMemo(
    () => ({
      all: allCaseThreads.length,
      pending: allCaseThreads.filter((t) => t.status === 'PENDING_SIGNATURE').length,
      approved: allCaseThreads.filter((t) => t.status === 'APPROVED').length,
      general: allCaseThreads.filter((t) => t.isGeneral).length,
    }),
    [allCaseThreads]
  );

  const filteredCaseThreads = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return allCaseThreads.filter((t) => {
      if (caseFilter === 'NEEDS_SIGNATURE' && t.status !== 'PENDING_SIGNATURE') return false;
      if (caseFilter === 'APPROVED' && t.status !== 'APPROVED') return false;
      if (caseFilter === 'GENERAL' && !t.isGeneral) return false;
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
      if (contactFilter === 'MANAGERS' && c.operatorRole !== 'KIEROWNIK') return false;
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
      OFFICE_AND_WAREHOUSE: [],
      MANAGEMENT: [],
      SITE_MANAGERS: [],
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
    () => allCaseThreads.reduce((s, t) => s + t.unreadCount, 0),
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
      OFFICE_AND_WAREHOUSE: [],
      MANAGEMENT: [],
      SITE_MANAGERS: [],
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
    if (activeDocSession === 'ALL') return peerMessages;
    if (activeDocSession === 'GENERAL') {
      return peerMessages.filter((m) => !m.context?.documentId && !m.context?.documentNumber);
    }
    return peerMessages.filter(
      (m) => (m.context?.documentId || m.context?.documentNumber) === activeDocSession
    );
  }, [peerMessages, activeDocSession]);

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
      const otherUnreadSamePeer = allCaseThreads.some(
        (other) => other.key !== t.key && other.peerUid === t.peerUid && other.unreadCount > 0
      );
      if (!otherUnreadSamePeer) {
        void loadData(t.peerUid);
      }
    }
  };

  const handleSendMessage = async () => {
    if (!activeContact || !draftText.trim() || sending) return;
    setSending(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const docMeta = attachedDocId ? attachableDocs.find((d) => d.id === attachedDocId) : undefined;
      const effectiveSite = attachedSiteName || docMeta?.siteName || undefined;
      const hasContext = Boolean(effectiveSite || docMeta);

      const res = await fetch('/api/fintable/os/messenger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'SEND_MESSAGE',
          recipientUid: activeContact.uid,
          recipientName: activeContact.displayName,
          recipientRole: activeContact.roleName,
          kind: draftKind,
          ...(draftCategory ? { category: draftCategory } : {}),
          text: draftText.trim(),
          transcribedFromVoice,
          sendPush,
          linkToKnowledge: hasContext && linkToKnowledge,
          context: hasContext
            ? {
                ...(effectiveSite ? { siteName: effectiveSite } : {}),
                ...(docMeta
                  ? {
                      documentId: docMeta.id,
                      documentNumber: docMeta.number,
                      documentType: docMeta.type,
                    }
                  : {}),
              }
            : undefined,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: OsMessengerMessage;
        error?: string;
      };
      if (!res.ok || !json.success || !json.message) {
        throw new Error(json.error || 'Nie udało się wysłać wiadomości.');
      }

      setMessages((prev) => [...prev, json.message!]);
      setDraftText('');
      setDraftKind('TEXT');
      setDraftCategory('');
      setTranscribedFromVoice(false);

      const parts: string[] = ['Wysłano wiadomość'];
      if (json.message.pushDelivery?.requested) {
        parts.push(
          json.message.pushDelivery.sentCount > 0
            ? `Push FCM: ${json.message.pushDelivery.sentCount}/${json.message.pushDelivery.attemptedTokens}`
            : `Push: brak aktywnego urządzenia`
        );
      }
      if (json.message.knowledgeLink?.linkedToDocJson || json.message.knowledgeLink?.linkedToSiteChain) {
        parts.push('dopisano do JSON / Łańcucha Wiedzy');
      }
      setNoticeMsg(parts.join(' · '));
      setTimeout(() => setNoticeMsg(null), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd wysyłania wiadomości.');
    } finally {
      setSending(false);
    }
  };

  const handleLinkMessageToKnowledge = async (msgId: string) => {
    setLinkingId(msgId);
    setErrorMsg(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/messenger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'LINK_TO_KNOWLEDGE',
          messageId: msgId,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: OsMessengerMessage;
        error?: string;
      };
      if (!res.ok || !json.success || !json.message) {
        throw new Error(json.error || 'Nie udało się dopisać do grafu wiedzy.');
      }
      setMessages((prev) => prev.map((m) => (m.id === msgId ? json.message! : m)));
      setNoticeMsg('Dopisano wiadomość do JSON dokumentu / Łańcucha Wiedzy Budowy.');
      setTimeout(() => setNoticeMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd dopisywania do wiedzy.');
    } finally {
      setLinkingId(null);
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
    <div className="flex flex-col md:flex-row h-[calc(100vh-155px)] min-h-[500px] bg-white overflow-hidden">
      {/* LEWA KOLUMNA: Hybrydowy przełącznik (Sprawy & WZ / Osoby & Zespoły) */}
      <aside className="w-full md:w-[340px] border-b md:border-b-0 md:border-r border-slate-200 flex flex-col bg-slate-50/80 shrink-0 max-h-72 md:max-h-none">
        <div className="p-3 border-b border-slate-200 space-y-2.5 bg-white">
          {/* Nagłówek + przycisk nowej konwersacji */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-black text-slate-900 truncate">Komunikator PESAM</div>
              <div className="text-[10px] text-slate-500 truncate">Sprawy WZ/FV, Biuro &amp; Zespoły</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewChatSearch('');
                setNewChatOpen(true);
              }}
              title="Nowa konwersacja"
              className="w-7 h-7 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* 2 główne zakładki: Sprawy & WZ / Osoby & Zespoły */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setMainTab('DOCS')}
              className={`relative px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer flex items-center justify-center gap-1 ${
                mainTab === 'DOCS'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span className="truncate">📄 Sprawy &amp; WZ ({caseCounts.all})</span>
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
                  { id: 'ALL', label: `Wszystkie (${caseCounts.all})` },
                  { id: 'NEEDS_SIGNATURE', label: `⚠️ Podpis (${caseCounts.pending})` },
                  { id: 'APPROVED', label: `✅ OK (${caseCounts.approved})` },
                  { id: 'GENERAL', label: `💬 Ogólne (${caseCounts.general})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCaseFilter(f.id)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                    caseFilter === f.id
                      ? 'bg-indigo-700 text-white border-indigo-700'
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
                  { id: 'MANAGERS', label: 'Kierownicy' },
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
              <div className="p-6 text-center text-xs text-slate-500">
                Brak wątków dokumentów spełniających filtr.
              </div>
            ) : (
              filteredCaseThreads.map((t) => {
                const isActive = activeThreadKey === t.key;
                const isPending = t.status === 'PENDING_SIGNATURE';
                const isApproved = t.status === 'APPROVED';
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelectCaseThread(t)}
                    className={`w-full text-left rounded-xl p-3 bg-white border transition cursor-pointer space-y-1.5 ${
                      isActive
                        ? 'ring-2 ring-indigo-500 border-indigo-400 shadow-xs'
                        : isPending
                        ? 'border-rose-300 hover:border-rose-400'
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
                              isPending ? 'text-rose-600' : 'text-emerald-600'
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
                        {isPending && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[9px] font-black uppercase tracking-wide">
                            OCZEKUJE NA PODPIS
                          </span>
                        )}
                        {isApproved && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-black uppercase tracking-wide">
                            ZATWIERDZONO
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
                          t.unreadCount > 0 ? 'font-bold text-slate-900' : 'text-slate-600'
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
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {!activeContact ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center space-y-2">
            <MessageSquare className="w-10 h-10 opacity-40" />
            <div className="text-sm font-bold text-slate-600">
              Wybierz osobę z listy po lewej
            </div>
            <div className="text-xs max-w-sm">
              Wyślij ponaglenie o podpis na WZ, nagraj notatkę głosową (zamiana na tekst) i dopisz ustalenie do JSON-a dokumentu lub Łańcucha Wiedzy budowy.
            </div>
          </div>
        ) : (
          <>
            {/* Nagłówek rozmowy + pasek podpięcia kontekstu */}
            <div className="px-4 py-2.5 border-b border-slate-200 bg-white space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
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
                      <span>·</span>
                      {activeContact.hasMobileApp ? (
                        <span className="text-emerald-700 font-bold inline-flex items-center gap-0.5">
                          <Smartphone className="w-3 h-3" />
                          Push aktywny ({activeContact.deviceModel || `${activeContact.fcmTokenCount} urz.`})
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Brak tokenu aplikacji mobilnej (zostanie w skrzynce WWW)</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadData(activeContact.uid)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Odśwież
                </button>
              </div>

              {/* Przyklejony nagłówek aktywnej sprawy WZ/FV z opcją podglądu i podpisu */}
              {activeCaseThread && !activeCaseThread.isGeneral && activeCaseThread.documentId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <FileText
                      className={`w-4 h-4 shrink-0 ${
                        activeCaseThread.status === 'APPROVED' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    />
                    <span className="text-xs font-black text-slate-900 truncate">
                      {activeCaseThread.title}
                    </span>
                    {activeCaseThread.status === 'APPROVED' ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                        ZATWIERDZONO
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-black uppercase">
                        OCZEKUJE NA PODPIS
                      </span>
                    )}
                    {activeCaseThread.siteName && (
                      <span className="text-[11px] text-slate-500 truncate">
                        • {activeCaseThread.siteName}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void openDocumentPreview(activeCaseThread.documentId!)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer shrink-0 ${
                      activeCaseThread.status === 'APPROVED'
                        ? 'border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50'
                        : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                    }`}
                  >
                    {activeCaseThread.status === 'APPROVED' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Podgląd
                      </>
                    ) : (
                      <>
                        <FileText className="w-3.5 h-3.5" />
                        Podgląd / Akceptuj
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Podpięcie kontekstu: Budowa + Dokument WZ/FV */}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-bold text-slate-500 inline-flex items-center gap-1">
                  <Link2 className="w-3 h-3" /> Kontekst:
                </span>
                <select
                  value={attachedSiteName}
                  onChange={(e) => setAttachedSiteName(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800 max-w-[200px]"
                >
                  <option value="">Bez konkretnej budowy</option>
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
                    if (id) setLinkToKnowledge(true);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800 max-w-[280px]"
                >
                  <option value="">Bez konkretnego WZ / FV</option>
                  {attachableDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <select
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value as OsMessengerCategory | '')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800 max-w-[250px]"
                  title="Kategoria sprawy (zapisywana w notatkiKomunikatora i Teczce Budowy)"
                >
                  <option value="">Kategoria: automatycznie</option>
                  {MESSENGER_CASE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              {docSessions.items.length > 0 && (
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
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 bg-slate-50/50">
              {threadMessages.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-400">
                  Brak wcześniejszych wiadomości z {activeContact.displayName}. Użyj szablonu ponaglenia poniżej lub nagraj notatkę głosową.
                </div>
              ) : (
                threadMessages.map((m) => {
                  const isMine = m.senderUid === currentUserUid;
                  const isLinked = Boolean(
                    m.knowledgeLink?.linkedToDocJson || m.knowledgeLink?.linkedToSiteChain
                  );
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs space-y-1 ${
                          isMine
                            ? 'bg-indigo-700 text-white rounded-br-sm'
                            : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        {(m.kind !== 'TEXT' || m.transcribedFromVoice || m.category) && (
                          <div
                            className={`text-[10px] font-black uppercase tracking-wide flex flex-wrap items-center gap-1 ${
                              isMine ? 'text-indigo-200' : 'text-indigo-700'
                            }`}
                          >
                            {m.kind === 'SIGN_REMINDER' && <BellRing className="w-3 h-3" />}
                            {m.transcribedFromVoice && <Mic className="w-3 h-3" />}
                            {formatMessengerKindLabel(m.kind)}
                            {m.category ? ` · ${formatMessengerCategoryLabel(m.category)}` : ''}
                            {m.transcribedFromVoice ? ' · Transkrypcja' : ''}
                          </div>
                        )}
                        <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>

                        {m.context && (m.context.siteName || m.context.documentNumber) && (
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
                        {m.context && (m.context.documentId || m.context.siteName) && (
                          isLinked ? (
                            <span className="text-emerald-700 font-bold">
                              ✓ W JSON / Łańcuchu{m.knowledgeLink?.blockSeq ? ` (#${m.knowledgeLink.blockSeq})` : ''}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={linkingId === m.id}
                              onClick={() => void handleLinkMessageToKnowledge(m.id)}
                              className="text-indigo-700 hover:underline font-bold cursor-pointer disabled:opacity-50"
                            >
                              {linkingId === m.id ? 'Zapisuję...' : 'Dopisz do JSON WZ / Grafu Wiedzy'}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={threadEndRef} />
            </div>

            {/* Szybkie szablony ponagleń */}
            <div className="px-4 py-1.5 border-t border-slate-100 bg-white flex flex-wrap gap-1.5">
              {MESSENGER_QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setDraftText(tpl.text);
                    setDraftKind(tpl.kind);
                    setDraftCategory(tpl.category);
                    setTranscribedFromVoice(false);
                  }}
                  className="px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>

            {/* Kompozytor wiadomości + nagrywanie głosowe */}
            <div className="p-3 border-t border-slate-200 bg-white space-y-2">
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  disabled={transcribing}
                  onClick={() => void handleToggleVoiceRecord()}
                  title={isRecording ? 'Zatrzymaj i zamień na tekst' : 'Nagraj notatkę głosową (zamiana na tekst)'}
                  className={`shrink-0 inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2.5 text-xs font-bold border cursor-pointer transition disabled:opacity-50 ${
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

                <textarea
                  rows={2}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  placeholder={
                    transcribing
                      ? 'Przetwarzam nagranie głosowe na tekst...'
                      : `Napisz wiadomość do ${activeContact.displayName} (Enter = wyślij, Shift+Enter = nowa linia)...`
                  }
                  className="flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                />

                <button
                  type="button"
                  disabled={sending || !draftText.trim() || transcribing}
                  onClick={() => void handleSendMessage()}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-4 py-2.5 text-xs font-black text-white cursor-pointer disabled:opacity-40"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Wyślij</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendPush}
                      onChange={(e) => setSendPush(e.target.checked)}
                    />
                    Wyślij powiadomienie Push na telefon
                  </label>
                  <label
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      hasContextAttached ? 'text-indigo-800 cursor-pointer' : 'text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!hasContextAttached}
                      checked={hasContextAttached && linkToKnowledge}
                      onChange={(e) => setLinkToKnowledge(e.target.checked)}
                    />
                    Dopisz też do JSON WZ / Łańcucha Wiedzy
                  </label>
                </div>
                {transcribedFromVoice && (
                  <span className="text-[10px] font-bold text-indigo-700">
                    🎙️ Tekst z notatki głosowej — możesz poprawić przed wysłaniem
                  </span>
                )}
              </div>
            </div>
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

      {/* Modal podglądu i podpisu dokumentu */}
      {docPreviewOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => { if (!docActionBusy) setDocPreviewOpen(false); }}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  {docPreview ? `${docPreview.docType} ${docPreview.docNumber}` : 'Podgląd dokumentu'}
                </h3>
                {docPreview?.supplierName && (
                  <p className="text-xs text-slate-500">{docPreview.supplierName}</p>
                )}
              </div>
              <button
                type="button"
                disabled={docActionBusy}
                onClick={() => setDocPreviewOpen(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                Zamknij
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              {docPreviewLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Pobieram pozycje dokumentu...
                </div>
              ) : docPreviewError ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-semibold">
                  {docPreviewError}
                </div>
              ) : docPreview ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        docPreview.isSigned
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {docPreview.isSigned
                        ? `PODPISANY${docPreview.signedBy ? ` (${docPreview.signedBy})` : ''}`
                        : 'OCZEKUJE NA PODPIS'}
                    </span>
                    {docPreview.siteName && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                        Budowa: {docPreview.siteName}
                      </span>
                    )}
                    {docPreview.issueDate && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                        Data: {docPreview.issueDate}
                      </span>
                    )}
                  </div>

                  {docPreview.items.length > 0 ? (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-3 py-2 font-bold">Lp</th>
                            <th className="px-3 py-2 font-bold">Pozycja</th>
                            <th className="px-3 py-2 font-bold text-right">Ilość</th>
                            <th className="px-3 py-2 font-bold text-right">Cena netto</th>
                            <th className="px-3 py-2 font-bold text-right">Wartość netto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {docPreview.items.map((it) => (
                            <tr key={`${it.lp}-${it.name}`} className="hover:bg-slate-50/70">
                              <td className="px-3 py-2 text-slate-400 font-mono">{it.lp}</td>
                              <td className="px-3 py-2 font-semibold text-slate-900">{it.name}</td>
                              <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                                {it.quantity} {it.unit}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                                {it.unitPriceNet.toFixed(2)} {docPreview.currency}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                {it.totalNet.toFixed(2)} {docPreview.currency}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-slate-500">
                      Brak odczytanych pozycji na tym dokumencie.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-4 pt-1 font-mono text-xs">
                    <span className="text-slate-600">
                      Netto: <strong className="text-slate-900">{docPreview.totalNet.toFixed(2)} {docPreview.currency}</strong>
                    </span>
                    <span className="text-slate-600">
                      VAT: <strong className="text-slate-900">{docPreview.totalVat.toFixed(2)} {docPreview.currency}</strong>
                    </span>
                    <span className="text-slate-800">
                      Brutto: <strong className="text-indigo-800">{docPreview.totalGross.toFixed(2)} {docPreview.currency}</strong>
                    </span>
                  </div>

                  {showDisputeInput && !docPreview.isSigned && (
                    <div className="space-y-1.5 pt-1">
                      <label className="text-[11px] font-bold text-rose-700">Powód / uwaga do dokumentu</label>
                      <textarea
                        rows={2}
                        value={disputeComment}
                        onChange={(e) => setDisputeComment(e.target.value)}
                        placeholder="Opisz, co się nie zgadza (ilość, cena, budowa)..."
                        className="w-full rounded-xl border border-rose-300 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                  )}
                </>
              ) : null}
            </div>

            {docPreview && !docPreview.isSigned && (
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
                {showDisputeInput ? (
                  <>
                    <button
                      type="button"
                      disabled={docActionBusy}
                      onClick={() => setShowDisputeInput(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
                    >
                      Anuluj
                    </button>
                    <button
                      type="button"
                      disabled={docActionBusy || !disputeComment.trim()}
                      onClick={() => void submitDocAcceptance('DISPUTE', docPreview.documentId)}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-black text-white cursor-pointer disabled:opacity-40"
                    >
                      {docActionBusy ? 'Zapisuję...' : 'Wyślij uwagę'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={docActionBusy}
                      onClick={() => setShowDisputeInput(true)}
                      className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                    >
                      Odrzuć / Uwaga
                    </button>
                    <button
                      type="button"
                      disabled={docActionBusy}
                      onClick={() => void submitDocAcceptance('SIGN', docPreview.documentId)}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-black text-white cursor-pointer disabled:opacity-40"
                    >
                      {docActionBusy ? 'Podpisuję...' : 'Podpisz / Akceptuj'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
