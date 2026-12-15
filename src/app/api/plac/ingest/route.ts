import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { runFinancialDocumentAgent } from '@/lib/fintable/server/agentEngine';
import { verifyDocumentMath } from '@/lib/fintable/mathEngine';
import { getTodayWarsaw, getYearMonth } from '@/lib/shared/date-utils';
import { createPendingSiteExpense, detectRepairIntentFromNote } from '@/lib/shared/site-expense-sync';
import type { CanonicalIngestPayload } from '@/types/shared/canonicalDocument';
import type { ConstructionSite, ExtractedFinancialDocument } from '@/lib/fintable/types';

export const maxDuration = 120;

function mapFintableToCanonical(
  doc: ExtractedFinancialDocument,
  opts: {
    explicitDocType?: string | null;
    explicitSiteId?: string | null;
    explicitSiteName?: string | null;
    explicitEventDate?: string | null;
    explicitWzRef?: string | null;
    driverSubmissionMode?: string | null;
    executionTimeMs: number;
  }
): CanonicalIngestPayload {
  const mappedType: CanonicalIngestPayload['document']['type'] =
    opts.explicitDocType === 'WZ' || doc.documentType === 'WZ'
      ? 'WZ'
      : doc.documentType === 'KOREKTA'
        ? 'FAKTURA_KORYGUJACA'
        : 'FAKTURA';

  return {
    meta: {
      ingest_id: `FT-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      source_type: 'SCAN_VISION',
      processed_by_agent: 'FinTable-AI',
      fallback_occurred: false,
      cost_usd: 0,
      confidence_score: 0.92,
      execution_time_ms: opts.executionTimeMs,
    },
    document: {
      type: mappedType,
      number: opts.explicitWzRef || doc.documentNumber || null,
      issue_date: doc.issueDate || opts.explicitEventDate || getTodayWarsaw(),
      delivery_date: doc.deliveryDate || doc.issueDate || null,
      is_correction: doc.documentType === 'KOREKTA',
      seller: {
        name: doc.seller?.name || null,
        nip: doc.seller?.nip || null,
      },
      buyer: {
        name: doc.buyer?.name || null,
        nip: doc.buyer?.nip || null,
      },
      target_site_hint:
        opts.explicitSiteName || doc.siteMatch?.matchedSiteName || doc.siteMatch?.rawText || null,
      printed_site_hint: doc.siteMatch?.rawText || null,
      declared_site_id: opts.explicitSiteId || null,
      declared_site_name: opts.explicitSiteName || null,
      site_hint_source: opts.explicitSiteId ? 'MANUAL' : 'DOCUMENT_TEXT',
      invoice_category:
        opts.driverSubmissionMode === 'DIRECT_NO_WZ' ? 'MATERIAL_PURCHASE' : 'UNKNOWN',
    },
    items: (doc.lineItems || []).map((item, idx) => ({
      lp: item.lineNo || idx + 1,
      raw_name: item.productName || '',
      quantity: Number(item.quantity ?? 0),
      raw_unit: item.unit || 'szt',
      unit_price_net: item.unitNetPrice ?? null,
      total_net: item.netValue ?? null,
      vat_rate: item.vatRateDecimal ?? null,
      discount_pct: item.discountPercent ?? null,
    })),
    totals: {
      total_net: Number(doc.summary?.totalNet ?? 0),
      total_vat: Number(doc.summary?.totalVat ?? 0),
      total_gross: Number(doc.summary?.totalGross ?? 0),
      currency: doc.currency === 'EUR' ? 'EUR' : 'PLN',
    },
  };
}

async function loadActiveSites(): Promise<ConstructionSite[]> {
  try {
    const snap = await adminDb.collection('sites').limit(150).get();
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || data.siteName || d.id),
        aliases: Array.isArray(data.aliases) ? data.aliases.map(String) : [],
      };
    });
  } catch {
    return [];
  }
}

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const authResult = await verifyApiRequestAuth(req);
    if (!authResult.ok) {
      return authResult.response;
    }

    const contentType = req.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { error: 'Wymagane żądanie multipart/form-data z plikami.' },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const previewOnly = formData.get('previewOnly') === 'true';
    const explicitSiteId = (formData.get('explicitSiteId') as string | null)?.trim() || null;
    const explicitSiteName = (formData.get('explicitSiteName') as string | null)?.trim() || null;
    const explicitDocType = (formData.get('explicitDocType') as string | null)?.trim() || null;
    const driverSubmissionMode =
      (formData.get('driverSubmissionMode') as string | null)?.trim() || null;
    const explicitEventDate = (formData.get('explicitEventDate') as string | null)?.trim() || null;
    const explicitWzRef = (formData.get('explicitWzRef') as string | null)?.trim() || null;
    const submittedByUid =
      (formData.get('submittedByUid') as string | null)?.trim() || authResult.actor?.uid || null;
    const driverName = (formData.get('driverName') as string | null)?.trim() || 'Kierowca';
    const driverNoteComment =
      (formData.get('driverNoteComment') as string | null)?.trim() || '';
    const driverAudioTranscript =
      (formData.get('driverAudioTranscript') as string | null)?.trim() || '';
    const preParsedPayloadsRaw = formData.get('preParsedPayloads') as string | null;

    const files = formData
      .getAll('files')
      .concat(formData.getAll('file'))
      .filter((f): f is File => f instanceof File && f.size > 0);

    let payloads: CanonicalIngestPayload[] = [];
    const extractedDocs: ExtractedFinancialDocument[] = [];

    if (preParsedPayloadsRaw) {
      try {
        const parsed = JSON.parse(preParsedPayloadsRaw);
        if (Array.isArray(parsed)) {
          payloads = parsed;
        }
      } catch {
        // fallback to AI extraction below
      }
    }

    if (payloads.length === 0) {
      if (files.length === 0) {
        return NextResponse.json({ error: 'Brak plików do analizy.' }, { status: 400 });
      }
      const sites = await loadActiveSites();
      for (const file of files) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const base64 = buffer.toString('base64');
        const mimeType = file.type || 'image/jpeg';

        const agentRes = await runFinancialDocumentAgent({
          imageBase64: base64,
          mimeType,
          knownTemplates: [],
          constructionSites: sites,
          strategy: 'economical',
          uploadedBy: {
            id: submittedByUid || 'driver',
            name: driverName,
            role: 'PRACOWNIK',
          },
        });
        extractedDocs.push(agentRes.document);
        payloads.push(
          mapFintableToCanonical(agentRes.document, {
            explicitDocType,
            explicitSiteId,
            explicitSiteName,
            explicitEventDate,
            explicitWzRef,
            driverSubmissionMode,
            executionTimeMs: Date.now() - startedAt,
          })
        );
      }
    }

    if (previewOnly) {
      return NextResponse.json({
        success: true,
        data: payloads[0] || null,
        extra_payloads: payloads.slice(1),
        a2a_meta: { vendor_checks: [] },
      });
    }

    // Final submission: upload original to Storage & persist documentAudits + driver_wz_notes
    let primaryStoragePath: string | null = null;
    let primaryFileName: string | null = null;
    let primaryMimeType: string | null = null;

    if (files.length > 0) {
      const firstFile = files[0];
      const buf = Buffer.from(await firstFile.arrayBuffer());
      const ym = getYearMonth(explicitEventDate || getTodayWarsaw());
      const prefix = explicitDocType === 'WZ' ? 'WZ' : 'FV';
      const safeRef = (payloads[0]?.document?.number || `DOC_${Date.now()}`)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 60);
      const ext = firstFile.name.split('.').pop() || 'jpg';
      primaryStoragePath = `biuro_originals/${ym}/${prefix}_${safeRef}_${Date.now()}.${ext}`;
      primaryFileName = firstFile.name;
      primaryMimeType = firstFile.type || 'image/jpeg';

      try {
        const bucket = adminStorage.bucket();
        await bucket.file(primaryStoragePath).save(buf, {
          contentType: primaryMimeType,
          resumable: false,
        });
      } catch (storageErr) {
        console.warn('[plac/ingest] Storage upload warning:', storageErr);
      }
    }

    const createdAuditIds: string[] = [];
    const extractedNumbers: string[] = [];
    let queuedForBiuroCount = 0;

    for (let i = 0; i < payloads.length; i++) {
      const p = payloads[i];
      const docNum = p.document.number || `DOC-${Date.now()}-${i + 1}`;
      extractedNumbers.push(docNum);

      const syntheticDoc: ExtractedFinancialDocument = extractedDocs[i] || {
        documentNumber: docNum,
        documentType: p.document.type === 'WZ' ? 'WZ' : 'FAKTURA_VAT',
        issueDate: p.document.issue_date || explicitEventDate || getTodayWarsaw(),
        currency: p.totals.currency || 'PLN',
        mathMode: 'NETTO_DRIVEN',
        vatAggregationMode: 'PER_BUCKET',
        rawHeaders: [],
        seller: {
          name: p.document.seller?.name || 'Nieznany dostawca',
          nip: p.document.seller?.nip || '',
        },
        buyer: {
          name: p.document.buyer?.name || 'PESAM',
          nip: p.document.buyer?.nip || '',
        },
        lineItems: p.items.map((it, idx) => ({
          lineNo: it.lp || idx + 1,
          productName: it.raw_name,
          unit: it.raw_unit || 'szt',
          quantity: Number(it.quantity ?? 0),
          unitNetPrice: it.unit_price_net ?? 0,
          netValue: it.total_net ?? 0,
          vatRateLabel: it.vat_rate != null ? `${it.vat_rate}%` : '23%',
          vatRateDecimal: it.vat_rate ?? 23,
          vatValue: 0,
          grossValue: 0,
        })),
        summary: {
          totalNet: p.totals.total_net,
          totalVat: p.totals.total_vat,
          totalGross: p.totals.total_gross,
          vatBuckets: [],
        },
      };

      const mathReport = verifyDocumentMath(syntheticDoc);
      const needsBiuroReview = !mathReport.isVerified || !p.document.seller?.nip;
      if (needsBiuroReview) queuedForBiuroCount++;

      const auditId = `aud_plac_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      createdAuditIds.push(auditId);

      await adminDb.collection('documentAudits').doc(auditId).set({
        ownerId: submittedByUid || 'driver',
        documentNumber: docNum,
        documentType: p.document.type === 'WZ' ? 'WZ' : 'FAKTURA_VAT',
        contractorNip: (p.document.seller?.nip || '').replace(/\D/g, '').slice(0, 20),
        contractorName: (p.document.seller?.name || 'Nieznany').slice(0, 200),
        templateId: 'plac_driver_upload',
        mathVerified: mathReport.isVerified,
        mathSummary: mathReport.summaryMessage.slice(0, 600),
        totalNet: mathReport.computedTotalNet || p.totals.total_net,
        totalVat: mathReport.computedTotalVat || p.totals.total_vat,
        totalGross: mathReport.computedTotalGross || p.totals.total_gross,
        currency: p.totals.currency || 'PLN',
        lineItemCount: p.items.length,
        sourceOrigin: 'DRIVER_APP',
        driverSubmissionMode: driverSubmissionMode || (p.document.type === 'WZ' ? 'WZ' : 'DIRECT_NO_WZ'),
        submittedByUid: submittedByUid || null,
        driverName,
        driverNoteComment: driverNoteComment || null,
        driverAudioTranscript: driverAudioTranscript || null,
        siteId: explicitSiteId || p.document.declared_site_id || null,
        siteName: explicitSiteName || p.document.declared_site_name || null,
        eventDate: explicitEventDate || p.document.issue_date || getTodayWarsaw(),
        approvalStatus: needsBiuroReview ? 'WAITING_BIURO' : 'BOOKED',
        source_file: primaryStoragePath
          ? {
              storage_path: primaryStoragePath,
              file_name: primaryFileName,
              mime_type: primaryMimeType,
              uploaded_at: new Date().toISOString(),
            }
          : null,
        items: p.items,
        createdAt: FieldValue.serverTimestamp(),
        created_at_iso: new Date().toISOString(),
      });

      // Keep driver_wz_notes synced for WZ submissions
      if (p.document.type === 'WZ') {
        const noteText =
          driverNoteComment ||
          driverAudioTranscript ||
          `WZ ${docNum} (${p.document.seller?.name || 'dostawca'})`;
        await adminDb.collection('driver_wz_notes').add({
          wz_ref: docNum,
          purchase_mode: 'WZ_DELIVERY',
          declared_line_count: p.items.length,
          raw_text: noteText,
          vendor_hint: p.document.seller?.name || null,
          vendor_nip_hint: p.document.seller?.nip || null,
          site_hint: explicitSiteName || p.document.declared_site_name || null,
          site_id: explicitSiteId || null,
          items: p.items.map((it) => ({
            name: it.raw_name,
            quantity: it.quantity,
            unit: it.raw_unit,
          })),
          driver_name: driverName,
          submitted_by_uid: submittedByUid || null,
          source: 'DRIVER_APP_PHOTO',
          event_date: explicitEventDate || p.document.issue_date || getTodayWarsaw(),
          matched_document_no: docNum,
          matched_document_type: 'WZ',
          created_at_iso: new Date().toISOString(),
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      // Check repair expense intent
      const repairDetected =
        driverNoteComment && (await detectRepairIntentFromNote(driverNoteComment));
      if (repairDetected && explicitSiteId) {
        await createPendingSiteExpense({
          siteId: explicitSiteId,
          siteName: explicitSiteName || explicitSiteId,
          title: `Naprawa: ${p.document.seller?.name || docNum}`,
          category: 'NAPRAWA',
          sourceType: p.document.type === 'WZ' ? 'WZ_REPAIR' : 'FV_REPAIR',
          linkedDocType: p.document.type === 'WZ' ? 'WZ' : 'FAKTURA',
          linkedDocId: auditId,
          linkedDocNo: docNum,
          vendorName: p.document.seller?.name || null,
          vendorNip: p.document.seller?.nip || null,
          date: explicitEventDate || getTodayWarsaw(),
          notes: driverNoteComment,
          reportedByUid: submittedByUid || undefined,
          reportedByName: driverName,
          amount: p.totals.total_net || 0,
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: payloads[0] || null,
      extra_payloads: payloads.slice(1),
      queued_for_biuro_count: queuedForBiuroCount,
      reconciled_delivery: {
        reconciliation_id: createdAuditIds[0] || null,
      },
      recovery_queue_id: queuedForBiuroCount > 0 ? createdAuditIds[0] : null,
      extracted_numbers: extractedNumbers,
    });
  } catch (error) {
    console.error('[/api/plac/ingest] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Błąd przetwarzania dokumentu.' },
      { status: 500 }
    );
  }
}
