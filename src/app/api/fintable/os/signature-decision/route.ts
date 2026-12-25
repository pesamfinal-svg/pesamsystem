// src/app/api/fintable/os/signature-decision/route.ts
//
// Serwerowe API dla decyzji Biura/Zaopatrzenia o podpisie kierownika budowy
// oraz Etapu 2: podpinania dokumentów wspierających (INNY, PROFORMA, PARAGON, WZ)
// do niesparowanych faktur w osobnej kolekcji `document_links`.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { computePermissionsFromOsRoles } from '@/lib/fintable/osAccess';
import type {
  ContractorTemplate,
  DocumentApprovalWorkflow,
  IncomingDocumentRecord,
  StoredOsDesktop,
  TemplateSignaturePolicy,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 140);
}

async function canActorDecideSignature(uid: string, role?: string): Promise<boolean> {
  const lowRole = String(role || '').toLowerCase();
  if (lowRole.includes('admin')) return true;
  try {
    const deskSnap = await adminDb.collection('qdlaty_os_desktops').doc(uid).get();
    if (deskSnap.exists) {
      const desk = deskSnap.data() as StoredOsDesktop;
      if (typeof desk.permissions?.canDecideManagerSignature === 'boolean') {
        return desk.permissions.canDecideManagerSignature;
      }
      if (Array.isArray(desk.osRoles) && desk.osRoles.length > 0) {
        return Boolean(computePermissionsFromOsRoles(desk.osRoles).canDecideManagerSignature);
      }
    }
  } catch {
    // Fallback below
  }
  return lowRole.includes('biuro') || lowRole.includes('zaopatrzen');
}

export interface StoredDocumentLinkEntry {
  documentId: string;
  linkedByUid: string;
  linkedByName: string;
  linkedAtIso: string;
  note?: string;
}

export interface StoredDocumentLinksRecord {
  invoiceDocumentId: string;
  linkedDocs: StoredDocumentLinkEntry[];
  updatedAtIso: string;
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      action?:
        | 'SET_DOCUMENT_SIGNATURE_DECISION'
        | 'SAVE_TEMPLATE_SIGNATURE_POLICY'
        | 'LINK_SUPPORTING_DOCUMENT'
        | 'UNLINK_SUPPORTING_DOCUMENT';
      // SET_DOCUMENT_SIGNATURE_DECISION
      documentIds?: string[];
      decision?: 'SEND_TO_MANAGER' | 'NOT_REQUIRED' | 'PAPER_SIGNED';
      reason?: string;
      paperSignerName?: string;
      saveToTemplateId?: string;
      // SAVE_TEMPLATE_SIGNATURE_POLICY
      templateId?: string;
      managerSignature?: 'REQUIRED' | 'NOT_REQUIRED';
      // LINK / UNLINK
      invoiceDocumentId?: string;
      supportingDocumentId?: string;
      note?: string;
      reassignSiteTo?: { siteName: string; siteId?: string };
    };

    const action = body.action;
    const nowIso = new Date().toISOString();
    const actorUid = auth.actor.uid || 'unknown';
    const actorName = auth.actor.name || auth.actor.email || 'Użytkownik';
    const actorRole = auth.actor.role || 'BIURO';

    const allowed = await canActorDecideSignature(actorUid, actorRole);
    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Brak uprawnienia „Decyzja o podpisie kierownika” — skontaktuj się z administratorem.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'SET_DOCUMENT_SIGNATURE_DECISION') {
      const docIds = Array.from(
        new Set((body.documentIds ?? []).map((id) => String(id || '').trim()).filter(Boolean))
      );
      const decision = body.decision;
      if (docIds.length === 0 || !decision) {
        return NextResponse.json(
          { success: false, error: 'Wymagane documentIds oraz decision.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const reason = String(body.reason || '').trim().slice(0, 260);
      const paperSignerName = String(body.paperSignerName || '').trim().slice(0, 140);
      const updatedDocIds: string[] = [];
      const blockedDriverDocs: string[] = [];

      for (const rawDocId of docIds.slice(0, 50)) {
        const docRef = adminDb.collection('fintable_documents').doc(sanitizeId(rawDocId));
        let snap = await docRef.get();
        let targetRef = docRef;
        if (!snap.exists && sanitizeId(rawDocId) !== rawDocId) {
          targetRef = adminDb.collection('fintable_documents').doc(rawDocId);
          snap = await targetRef.get();
        }
        if (!snap.exists) continue;

        const existing = snap.data() as IncomingDocumentRecord;
        const isDriverDelivery = existing.polaDodatkowe?.zrodloTerenowe === 'DRIVER_APP';
        if (isDriverDelivery && decision === 'NOT_REQUIRED') {
          blockedDriverDocs.push(existing.dokument?.numer || rawDocId);
          continue;
        }

        const prevObieg = existing.obiegPodpisow;
        const managerLabel = prevObieg?.przypisanyKierownikBudowy;
        let nextObieg: DocumentApprovalWorkflow;
        const decyzjaPrzez = {
          uid: actorUid,
          osoba: actorName,
          rola: actorRole,
          czasIso: nowIso,
        };

        if (decision === 'NOT_REQUIRED') {
          const finalReason = reason || 'Decyzja Biura — nie wymaga podpisu kierownika';
          nextObieg = {
            status: 'NIE_WYMAGA_PODPISU',
            wprowadzil: prevObieg?.wprowadzil ?? {
              osoba: actorName,
              rola: actorRole,
              czasIso: nowIso,
            },
            ...(managerLabel ? { przypisanyKierownikBudowy: managerLabel } : {}),
            zrodloDecyzji: 'BIURO_MANUAL',
            powodBrakuWymogu: finalReason,
            decyzjaPrzez,
            powodStatusu: `Nie wymaga podpisu kierownika — ${finalReason} (${actorName}).`,
          };
          await targetRef.set(
            {
              obiegPodpisow: nextObieg,
              'meta.updatedAtIso': nowIso,
            },
            { merge: true }
          );
        } else if (decision === 'PAPER_SIGNED') {
          const signer = paperSignerName || managerLabel || actorName;
          nextObieg = {
            status: 'PODPISANY_RECZNIE',
            wprowadzil: prevObieg?.wprowadzil ?? {
              osoba: actorName,
              rola: actorRole,
              czasIso: nowIso,
            },
            ...(managerLabel ? { przypisanyKierownikBudowy: managerLabel } : {}),
            podpisal: signer,
            podpisanoIso: nowIso,
            podpisNaPapierzePotwierdzony: true,
            zrodloDecyzji: 'PAPER_CONFIRMED',
            decyzjaPrzez,
            powodStatusu: `Podpis kierownika na papierze potwierdzony przez ${actorName}.`,
          };
          await targetRef.set(
            {
              obiegPodpisow: nextObieg,
              manager_signature: {
                is_signed: true,
                signed_at: nowIso,
                signed_by: signer,
                signed_by_uid: actorUid,
                physical_signature_on_scan: true,
                confirmed_by_name: actorName,
              },
              'meta.updatedAtIso': nowIso,
            },
            { merge: true }
          );
        } else {
          nextObieg = {
            status: 'OCZEKUJE_NA_PODPIS',
            wprowadzil: prevObieg?.wprowadzil ?? {
              osoba: actorName,
              rola: actorRole,
              czasIso: nowIso,
            },
            ...(managerLabel ? { przypisanyKierownikBudowy: managerLabel } : {}),
            zrodloDecyzji: 'BIURO_MANUAL',
            decyzjaPrzez,
            powodStatusu: managerLabel
              ? `Wysłano do podpisu kierownika budowy (${managerLabel}) przez ${actorName}.`
              : `Wysłano do podpisu kierownika przez ${actorName}.`,
          };
          await targetRef.set(
            {
              obiegPodpisow: nextObieg,
              manager_signature: { is_signed: false },
              'meta.updatedAtIso': nowIso,
            },
            { merge: true }
          );
        }

        updatedDocIds.push(snap.id);
      }

      if (updatedDocIds.length === 0 && blockedDriverDocs.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Dokumenty z dostawy kierowcy (${blockedDriverDocs.join(', ')}) wymagają potwierdzenia kierownika budowy i nie mogą być oznaczone jako niewymagające podpisu.`,
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      let templatePolicySaved = false;
      if (body.saveToTemplateId && decision !== 'PAPER_SIGNED') {
        const tplRef = adminDb.collection('fintable_templates').doc(sanitizeId(body.saveToTemplateId));
        const tplSnap = await tplRef.get();
        if (tplSnap.exists) {
          const tpl = tplSnap.data() as ContractorTemplate;
          const policy: TemplateSignaturePolicy = {
            managerSignature: decision === 'NOT_REQUIRED' ? 'NOT_REQUIRED' : 'REQUIRED',
            ...(decision === 'NOT_REQUIRED' && reason ? { reason } : {}),
            decidedByName: actorName,
            decidedByUid: actorUid,
            decidedAtIso: nowIso,
            decidedOnVersion: tpl.extractionRules?.versioning?.schemaVersion ?? 1,
          };
          await tplRef.set(
            {
              signaturePolicy: policy,
              extractionRules: {
                ...(tpl.extractionRules ?? {}),
                versioning: {
                  ...(tpl.extractionRules?.versioning ?? {}),
                  signaturePolicy: policy,
                },
              },
              updatedAt: nowIso,
            },
            { merge: true }
          );
          templatePolicySaved = true;
        }
      }

      return NextResponse.json(
        {
          success: true,
          updatedDocIds,
          blockedDriverDocs,
          templatePolicySaved,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'SAVE_TEMPLATE_SIGNATURE_POLICY') {
      const templateId = String(body.templateId || '').trim();
      if (!templateId || !body.managerSignature) {
        return NextResponse.json(
          { success: false, error: 'Wymagane templateId oraz managerSignature.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const tplRef = adminDb.collection('fintable_templates').doc(sanitizeId(templateId));
      const tplSnap = await tplRef.get();
      if (!tplSnap.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono szablonu.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      const tpl = tplSnap.data() as ContractorTemplate;
      const reason = String(body.reason || '').trim().slice(0, 260);
      const policy: TemplateSignaturePolicy = {
        managerSignature: body.managerSignature,
        ...(body.managerSignature === 'NOT_REQUIRED' && reason ? { reason } : {}),
        decidedByName: actorName,
        decidedByUid: actorUid,
        decidedAtIso: nowIso,
        decidedOnVersion: tpl.extractionRules?.versioning?.schemaVersion ?? 1,
      };
      await tplRef.set(
        {
          signaturePolicy: policy,
          extractionRules: {
            ...(tpl.extractionRules ?? {}),
            versioning: {
              ...(tpl.extractionRules?.versioning ?? {}),
              signaturePolicy: policy,
            },
          },
          updatedAt: nowIso,
        },
        { merge: true }
      );
      return NextResponse.json({ success: true, policy }, { headers: NO_STORE_HEADERS });
    }

    if (action === 'LINK_SUPPORTING_DOCUMENT') {
      const invoiceDocumentId = String(body.invoiceDocumentId || '').trim();
      const supportingDocumentId = String(body.supportingDocumentId || '').trim();
      if (!invoiceDocumentId || !supportingDocumentId) {
        return NextResponse.json(
          { success: false, error: 'Wymagane invoiceDocumentId oraz supportingDocumentId.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (invoiceDocumentId === supportingDocumentId) {
        return NextResponse.json(
          { success: false, error: 'Nie można podpiąć dokumentu do samego siebie.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const linkRef = adminDb.collection('document_links').doc(sanitizeId(invoiceDocumentId));
      const linkSnap = await linkRef.get();
      const existingLinks: StoredDocumentLinkEntry[] = linkSnap.exists
        ? Array.isArray((linkSnap.data() as StoredDocumentLinksRecord)?.linkedDocs)
          ? (linkSnap.data() as StoredDocumentLinksRecord).linkedDocs
          : []
        : [];

      const filtered = existingLinks.filter((l) => l.documentId !== supportingDocumentId);
      const newEntry: StoredDocumentLinkEntry = {
        documentId: supportingDocumentId,
        linkedByUid: actorUid,
        linkedByName: actorName,
        linkedAtIso: nowIso,
        ...(body.note?.trim() ? { note: body.note.trim().slice(0, 260) } : {}),
      };
      const nextPayload: StoredDocumentLinksRecord = {
        invoiceDocumentId,
        linkedDocs: [...filtered, newEntry],
        updatedAtIso: nowIso,
      };
      await linkRef.set(nextPayload, { merge: true });

      let siteReassigned = false;
      if (body.reassignSiteTo?.siteName?.trim()) {
        const supId = sanitizeId(supportingDocumentId);
        const supRef = adminDb.collection('fintable_documents').doc(supId);
        const supSnap = await supRef.get();
        if (supSnap.exists) {
          const prevData = supSnap.data() as IncomingDocumentRecord;
          await supRef.set(
            {
              polaDodatkowe: {
                ...(prevData.polaDodatkowe ?? {}),
                przypisanaBudowa: body.reassignSiteTo.siteName.trim(),
                ...(body.reassignSiteTo.siteId ? { budowaId: body.reassignSiteTo.siteId } : {}),
                budowaPrzepisanaPrzez: actorName,
                budowaPrzepisanaIso: nowIso,
              },
            },
            { merge: true }
          );
          siteReassigned = true;
        }
      }

      return NextResponse.json(
        { success: true, link: nextPayload, siteReassigned },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'UNLINK_SUPPORTING_DOCUMENT') {
      const invoiceDocumentId = String(body.invoiceDocumentId || '').trim();
      const supportingDocumentId = String(body.supportingDocumentId || '').trim();
      if (!invoiceDocumentId || !supportingDocumentId) {
        return NextResponse.json(
          { success: false, error: 'Wymagane invoiceDocumentId oraz supportingDocumentId.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const linkRef = adminDb.collection('document_links').doc(sanitizeId(invoiceDocumentId));
      const linkSnap = await linkRef.get();
      if (linkSnap.exists) {
        const existingLinks = Array.isArray((linkSnap.data() as StoredDocumentLinksRecord)?.linkedDocs)
          ? (linkSnap.data() as StoredDocumentLinksRecord).linkedDocs
          : [];
        const nextDocs = existingLinks.filter((l) => l.documentId !== supportingDocumentId);
        await linkRef.set(
          {
            invoiceDocumentId,
            linkedDocs: nextDocs,
            updatedAtIso: nowIso,
          },
          { merge: true }
        );
      }

      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      { success: false, error: 'Nieznana akcja API signature-decision.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/signature-decision POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd zapisu decyzji o podpisie.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
