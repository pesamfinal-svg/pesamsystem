import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { normalizeNip } from './mathEngine';
import type {
  ContractorTemplate,
  DocumentAuditRecord,
  ExtractedFinancialDocument,
  MathVerificationReport,
} from './types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export async function fetchUserTemplates(uid: string): Promise<ContractorTemplate[]> {
  const path = 'contractorTemplates';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        contractorNip: String(data.contractorNip ?? ''),
        contractorName: String(data.contractorName ?? ''),
        documentType:
          data.extractionRules?.classificationProfile?.documentType === 'FAKTURA_ZALICZKOWA'
            ? 'FAKTURA_ZALICZKOWA'
            : data.documentType,
        templateName: String(data.templateName ?? ''),
        verbalDescription: String(data.verbalDescription ?? ''),
        mathMode: data.mathMode,
        vatAggregationMode: data.vatAggregationMode,
        columns: Array.isArray(data.columns) ? data.columns : [],
        mathProfile: data.extractionRules?.mathProfile ?? undefined,
        extractionRules: {
          headerKeywords: data.extractionRules?.headerKeywords ?? [],
          unitMultipliers: data.extractionRules?.unitMultipliers ?? {},
          priceBasisPerUnit: data.extractionRules?.priceBasisPerUnit ?? 'PER_STATED_UNIT',
          discountHandling: data.extractionRules?.discountHandling ?? 'NONE',
          currencyDefault: data.extractionRules?.currencyDefault ?? 'PLN',
          summaryKeywords: data.extractionRules?.summaryKeywords ?? [],
          ...(data.extractionRules?.layoutBlueprint
            ? { layoutBlueprint: data.extractionRules.layoutBlueprint }
            : {}),
          ...(Array.isArray(data.extractionRules?.customMetadataRules)
            ? { customMetadataRules: data.extractionRules.customMetadataRules }
            : {}),
          ...(data.extractionRules?.classificationProfile
            ? { classificationProfile: data.extractionRules.classificationProfile }
            : {}),
          ...(data.extractionRules?.versioning
            ? { versioning: data.extractionRules.versioning }
            : {}),
          ...(Array.isArray(data.extractionRules?.columnInterpretations)
            ? { columnInterpretations: data.extractionRules.columnInterpretations }
            : {}),
        },
        sampleCount: Number(data.sampleCount ?? 1),
        ...((data.signaturePolicy ?? data.extractionRules?.versioning?.signaturePolicy)
          ? {
              signaturePolicy:
                data.signaturePolicy ?? data.extractionRules?.versioning?.signaturePolicy,
            }
          : {}),
        source: 'firestore',
      } as ContractorTemplate;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTemplateToFirestore(
  uid: string,
  template: ContractorTemplate,
  isExistingInFirestore: boolean
): Promise<ContractorTemplate> {
  const cleanNip = normalizeNip(template.contractorNip);
  const cleanName = (template.contractorName ?? '').trim();
  if (
    !/^\d{10}$/.test(cleanNip) ||
    !cleanName ||
    /^nieznany sprzedawca$/i.test(cleanName)
  ) {
    console.warn(
      `[saveTemplateToFirestore] Pominięto zapis wzorca bez poprawnego NIP-u lub nazwy sprzedawcy (id=${template.id}, nip=${cleanNip || 'BRAK'}, name=${cleanName || 'brak'}).`
    );
    return template;
  }

  const safeId = sanitizeId(template.id);
  const path = `contractorTemplates/${safeId}`;
  const docRef = doc(db, 'contractorTemplates', safeId);

  const boundedColumns = template.columns.slice(0, 24).map((col) => ({
    sourceHeader: String(col.sourceHeader).slice(0, 120),
    canonicalField: col.canonicalField,
    dataType: col.dataType,
    required: Boolean(col.required),
    verbalRule: String(col.verbalRule).slice(0, 400),
    ...(col.columnSource ? { columnSource: col.columnSource } : {}),
    ...(col.formulaExpression ? { formulaExpression: String(col.formulaExpression).slice(0, 300) } : {}),
  }));

  const payload = {
    ownerId: uid,
    contractorNip: normalizeNip(template.contractorNip).slice(0, 20),
    contractorName: template.contractorName.slice(0, 200),
    documentType:
      template.documentType === 'FAKTURA_ZALICZKOWA' ? 'FAKTURA_VAT' : template.documentType,
    templateName: template.templateName.slice(0, 160),
    verbalDescription: template.verbalDescription.slice(0, 2000),
    mathMode: template.mathMode,
    vatAggregationMode: template.vatAggregationMode,
    columns: boundedColumns,
    extractionRules: {
      headerKeywords: (template.extractionRules.headerKeywords ?? []).slice(0, 24),
      unitMultipliers: template.extractionRules.unitMultipliers ?? {},
      priceBasisPerUnit: template.extractionRules.priceBasisPerUnit ?? 'PER_STATED_UNIT',
      discountHandling: template.extractionRules.discountHandling ?? 'NONE',
      currencyDefault: String(template.extractionRules.currencyDefault ?? 'PLN').slice(0, 8),
      summaryKeywords: (template.extractionRules.summaryKeywords ?? []).slice(0, 16),
      ...(template.extractionRules.layoutBlueprint
        ? { layoutBlueprint: template.extractionRules.layoutBlueprint }
        : {}),
      ...(template.extractionRules.customMetadataRules &&
      template.extractionRules.customMetadataRules.length > 0
        ? { customMetadataRules: template.extractionRules.customMetadataRules.slice(0, 20) }
        : {}),
      ...(template.extractionRules.classificationProfile
        ? { classificationProfile: template.extractionRules.classificationProfile }
        : {}),
      ...(template.extractionRules.versioning
        ? {
            versioning: {
              ...template.extractionRules.versioning,
              ...(template.signaturePolicy && !template.extractionRules.versioning.signaturePolicy
                ? { signaturePolicy: template.signaturePolicy }
                : {}),
            },
          }
        : {}),
      ...(template.extractionRules.columnInterpretations &&
      template.extractionRules.columnInterpretations.length > 0
        ? { columnInterpretations: template.extractionRules.columnInterpretations.slice(0, 24) }
        : {}),
      ...(template.mathProfile ? { mathProfile: template.mathProfile } : {}),
    },
    ...(template.signaturePolicy ? { signaturePolicy: template.signaturePolicy } : {}),
    sampleCount: Math.max(1, Math.min(1000000, Math.round(template.sampleCount || 1))),
    updatedAt: serverTimestamp(),
    ...(isExistingInFirestore ? {} : { createdAt: serverTimestamp() }),
  };

  try {
    if (isExistingInFirestore) {
      await setDoc(docRef, payload, { merge: true });
    } else {
      await setDoc(docRef, payload);
    }
    return {
      ...template,
      id: safeId,
      ownerId: uid,
      source: 'firestore',
    };
  } catch (error) {
    handleFirestoreError(error, isExistingInFirestore ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTemplateFromFirestore(templateId: string): Promise<void> {
  const safeId = sanitizeId(templateId);
  const path = `contractorTemplates/${safeId}`;
  try {
    await deleteDoc(doc(db, 'contractorTemplates', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserAudits(uid: string): Promise<DocumentAuditRecord[]> {
  const path = 'documentAudits';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        documentNumber: String(data.documentNumber ?? ''),
        documentType: data.documentType,
        contractorNip: String(data.contractorNip ?? ''),
        contractorName: String(data.contractorName ?? ''),
        templateId: String(data.templateId ?? ''),
        mathVerified: Boolean(data.mathVerified),
        mathSummary: String(data.mathSummary ?? ''),
        totalNet: Number(data.totalNet ?? 0),
        totalVat: Number(data.totalVat ?? 0),
        totalGross: Number(data.totalGross ?? 0),
        currency: String(data.currency ?? 'PLN'),
        lineItemCount: Number(data.lineItemCount ?? 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDocumentAuditToFirestore(
  uid: string,
  extractedDoc: ExtractedFinancialDocument,
  mathReport: MathVerificationReport,
  templateId: string
): Promise<DocumentAuditRecord> {
  const auditId = sanitizeId(`aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `documentAudits/${auditId}`;
  const docRef = doc(db, 'documentAudits', auditId);

  const payload = {
    ownerId: uid,
    documentNumber: (extractedDoc.documentNumber || 'BRAK').slice(0, 120),
    documentType:
      extractedDoc.documentType === 'FAKTURA_ZALICZKOWA'
        ? 'FAKTURA_VAT'
        : extractedDoc.documentType,
    contractorNip: normalizeNip(extractedDoc.seller.nip).slice(0, 20),
    contractorName: (extractedDoc.seller.name || 'Nieznany').slice(0, 200),
    templateId: sanitizeId(templateId),
    mathVerified: mathReport.isVerified,
    mathSummary: mathReport.summaryMessage.slice(0, 600),
    totalNet: mathReport.computedTotalNet,
    totalVat: mathReport.computedTotalVat,
    totalGross: mathReport.computedTotalGross,
    currency: (extractedDoc.currency || 'PLN').slice(0, 8),
    lineItemCount: extractedDoc.lineItems.length,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    return {
      id: auditId,
      ownerId: uid,
      documentNumber: payload.documentNumber,
      documentType: payload.documentType,
      contractorNip: payload.contractorNip,
      contractorName: payload.contractorName,
      templateId: payload.templateId,
      mathVerified: payload.mathVerified,
      mathSummary: payload.mathSummary,
      totalNet: payload.totalNet,
      totalVat: payload.totalVat,
      totalGross: payload.totalGross,
      currency: payload.currency,
      lineItemCount: payload.lineItemCount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
