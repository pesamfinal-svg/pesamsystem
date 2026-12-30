import type { ContextDocumentRecord } from './contextDocumentTypes';

export type DocumentType =
  | 'FAKTURA_VAT'
  | 'FAKTURA_ZALICZKOWA'
  | 'WZ'
  | 'PARAGON'
  | 'KOREKTA'
  | 'RACHUNEK'
  | 'PROFORMA'
  | 'INNY';

export type MathMode = 'NETTO_DRIVEN' | 'BRUTTO_DRIVEN' | 'QUANTITY_ONLY';

export type VatAggregationMode = 'PER_BUCKET' | 'PER_LINE' | 'EXEMPT';

export type LinePricingBasis =
  | 'NET_UNIT_TO_NET_AND_VAT'
  | 'GROSS_UNIT_TO_GROSS_AND_NET'
  | 'GROSS_TOTAL_REVERSE_VAT'
  | 'QUANTITY_ONLY';

export type MathAuditSkillId =
  | 'LINE_NET_QTY_X_PRICE'
  | 'LINE_NET_DISCOUNT_ON_UNIT_PRICE'
  | 'LINE_NET_HIDDEN_4DP_UNIT_PRICE'
  | 'LINE_GROSS_QTY_X_PRICE'
  | 'LINE_GROSS_HIDDEN_4DP_UNIT_PRICE'
  | 'LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS'
  | 'LINE_VAT_STRICT_NET_X_RATE'
  | 'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR'
  | 'LINE_REVERSE_NET_FROM_GROSS'
  | 'LINE_QUANTITY_NONZERO_AND_NAMED'
  | 'BUCKET_VAT_STRICT_PER_RATE'
  | 'DOC_SUM_NET_EQ_TOTAL_NET'
  | 'DOC_SUM_VAT_EQ_TOTAL_VAT'
  | 'DOC_SUM_GROSS_EQ_TOTAL_GROSS'
  | 'DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS';

export interface MathAuditSkillDef {
  id: MathAuditSkillId;
  name: string;
  scope: 'LINE' | 'BUCKET' | 'DOCUMENT';
  category: 'HARD_INVARIANT' | 'PRICING' | 'VAT_AND_ROUNDING' | 'QUANTITY';
  formula: string;
  toleranceRule: string;
  whenToUse: string;
}

export interface MathFormulaRule {
  targetField: string;
  sourceHeader?: string;
  expression: string;
  verbalExplanation: string;
}

export interface ContractorMathProfile {
  proposedByModel: string;
  pricingBasis: LinePricingBasis;
  vatAggregationMode: VatAggregationMode;
  roundingPolicy: 'HALF_UP_2DP' | 'GROSS_UNIT_ROUNDING_ALLOWED';
  scaledVatTolerancePerUnit: number;
  auditSkillIds?: MathAuditSkillId[];
  usesCustomFallbackFormula?: boolean;
  hardInvariants: string[];
  lineFormulas: MathFormulaRule[];
  summaryFormulas: MathFormulaRule[];
  aiRationale: string;
}

export type BoundingBox = [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0..1000

export interface FormulaRowEvaluation {
  lineNo?: number;
  label: string;
  evaluatedValue: number;
  actualValue: number;
  delta: number;
  matched: boolean;
}

export interface FormulaComparisonItem {
  targetField: string;
  expression: string;
  matchedJsChecksCount: number;
  passedJsChecksCount: number;
  infoJsChecksCount: number;
  errorJsChecksCount: number;
  status: 'MATCHED_PASS' | 'MATCHED_INFO_ROUNDING' | 'MISMATCH_ERROR' | 'UNMAPPED';
  evaluatedSample?: string;
  documentSample?: string;
  formulaDelta?: number;
  formulaMatchesDocument?: boolean;
  rowBreakdown?: FormulaRowEvaluation[];
  templateExpression?: string;
  templateComparisonStatus?: 'MATCH' | 'DIFF' | 'NO_BASELINE';
}

export type CanonicalColumnField =
  | 'lineNo'
  | 'productName'
  | 'codePkwiu'
  | 'quantity'
  | 'unit'
  | 'vatRate'
  | 'unitNetPrice'
  | 'unitGrossPrice'
  | 'discountPercent'
  | 'netValue'
  | 'vatValue'
  | 'grossValue'
  | 'custom';

export interface VirtualColumnMapping {
  sourceHeader: string;
  canonicalField: CanonicalColumnField;
  dataType: 'integer' | 'string' | 'decimal' | 'percent' | 'currency';
  required: boolean;
  verbalRule: string;
  columnSource?: 'PRINTED' | 'VIRTUAL';
  formulaExpression?: string;
}

export interface LayoutBlueprint {
  tableStartAnchor: string;
  tableEndAnchor: string;
  rowReadingOrder: string;
  summaryReadingGuide: string;
  tableRegionHint?: BoundingBox;
  summaryRegionHint?: BoundingBox;
}

export interface CustomMetadataRule {
  fieldKey: string;
  label: string;
  dataType: 'boolean' | 'string' | 'number' | 'date';
  verbalInstruction: string;
  regionHint?: BoundingBox;
}

export interface DocumentClassificationProfile {
  documentType: DocumentType;
  documentSubtype: string;
  confidence: number;
  evidencePhrases: string[];
  detectedErpSoftware?: string;
  accountingMeaning: string;
  titleBbox?: BoundingBox;
  webSources?: { title: string; uri: string }[];
}

export type TemplateLifecycleStatus = 'DRAFT' | 'ACTIVE' | 'DEPRECATED';

export interface DocumentTypeSignature {
  documentType: DocumentType;
  titlePatterns: string[];
  numberPrefixes: string[];
  booleanFeatures: {
    hasVatRateColumn: boolean;
    hasGrossColumns: boolean;
    hasVatSummaryTable: boolean;
  };
}

export interface TemplateSignaturePolicy {
  managerSignature: 'REQUIRED' | 'NOT_REQUIRED';
  reason?: string;
  decidedByName: string;
  decidedByUid: string;
  decidedAtIso: string;
  decidedOnVersion: number;
}

export interface TemplateVersioningMetadata {
  schemaVersion: number;
  lifecycleStatus: TemplateLifecycleStatus;
  approvedByHuman: boolean;
  verifiedDocumentCount: number;
  headerFingerprint: string;
  documentSignature: DocumentTypeSignature;
  createdAtIso?: string;
  replacedByVersion?: number;
  signaturePolicy?: TemplateSignaturePolicy;
}

export type ColumnInterpretationKind =
  | 'IGNORE_INTERNAL'
  | 'ACTUAL_SHORTAGE'
  | 'CUSTOM_NOTE';

export interface ColumnInterpretationRule {
  columnKey: string;
  sourceHeader: string;
  interpretation: ColumnInterpretationKind;
  userNote?: string;
  optional?: boolean;
  decidedBy?: string;
  decidedAtIso: string;
}

export interface ExtractionRules {
  headerKeywords: string[];
  unitMultipliers: Record<string, number>;
  priceBasisPerUnit: 'PER_STATED_UNIT' | 'PER_BASE_PIECE';
  discountHandling: 'LINE_PERCENT' | 'GLOBAL_PERCENT' | 'NONE';
  currencyDefault: string;
  summaryKeywords: string[];
  layoutBlueprint?: LayoutBlueprint;
  customMetadataRules?: CustomMetadataRule[];
  classificationProfile?: DocumentClassificationProfile;
  versioning?: TemplateVersioningMetadata;
  columnInterpretations?: ColumnInterpretationRule[];
}

export interface ContractorTemplate {
  id: string;
  ownerId?: string;
  contractorNip: string;
  contractorName: string;
  documentType: DocumentType;
  templateName: string;
  verbalDescription: string;
  mathMode: MathMode;
  vatAggregationMode: VatAggregationMode;
  columns: VirtualColumnMapping[];
  extractionRules: ExtractionRules;
  mathProfile?: ContractorMathProfile;
  sampleCount: number;
  source?: 'firestore' | 'builtin';
  createdAt?: string;
  updatedAt?: string;
  signaturePolicy?: TemplateSignaturePolicy;
}

export interface PartyInfo {
  name: string;
  nip: string;
  address: string;
  phone?: string;
}

export type ItemKind = 'TOWAR' | 'USLUGA' | 'TRANSPORT';

export type CategoryMatchSource =
  | 'CATALOG_EXACT'
  | 'DETERMINISTIC_RULE'
  | 'EMBEDDING'
  | 'AI_FLASH_LITE'
  | 'MANUAL'
  | 'FALLBACK_REVIEW';

export interface ProposedSubcategorySuggestion {
  parentDepartmentId: string;
  suggestedName: string;
  reason: string;
}

export interface LineItemCategoryAssignment {
  categoryId: string;
  departmentId: string;
  itemType: ItemKind;
  usageTag?: string;
  alternativeCategoryId?: string;
  confidence: number;
  source: CategoryMatchSource;
  proposedSubcategory?: ProposedSubcategorySuggestion;
}

export interface ProductCategoryMemoryEntry {
  key: string;
  supplierNip?: string;
  code?: string;
  normalizedName: string;
  sampleName: string;
  categoryId: string;
  itemType: ItemKind;
  usageTag?: string;
  updatedAtIso: string;
}

export interface SitePurchaseRule {
  id: string;
  naturalText: string;
  action: 'FORBID' | 'WARN';
  targetCategoryIds: string[];
  keywords: string[];
  reason: string;
  severity: 'WARNING' | 'BLOCK';
  active: boolean;
  createdAtIso: string;
}

export interface SiteRuleViolation {
  ruleId: string;
  lineLp: number;
  productName: string;
  categoryId: string;
  severity: 'WARNING' | 'BLOCK';
  reason: string;
  naturalRuleText: string;
  matchedBy: 'CATEGORY_AND_KEYWORD' | 'CATEGORY' | 'KEYWORD';
}

export interface SiteRuleAuditSummary {
  maNaruszenia: boolean;
  liczbaOstrzezen: number;
  liczbaBlokad: number;
  naruszenia: SiteRuleViolation[];
}

export type OperatorRole = 'SZEF' | 'KIEROWNIK' | 'BIURO' | 'ZAOPATRZENIE' | 'PRACOWNIK';

export interface EmployeeSignatureReference {
  id: string;
  label: string;
  width: number;
  height: number;
  svgPath: string;
  points: [number, number][];
  sourceDocumentNumber?: string;
  /** Sequential version number per employee: 1 = Oryginał bazowy, 2+ = zatwierdzone warianty */
  versionNumber?: number;
  isOriginal?: boolean;
  approvedByName?: string;
  approvedAtIso?: string;
  matchedFromScore?: number;
  createdAtIso: string;
}

export interface EmployeeProfile {
  id: string;
  /** Powiązanie z kontem użytkownika PESAM (kolekcja `users`) */
  pesamUid?: string;
  name: string;
  role: OperatorRole;
  phone?: string;
  email?: string;
  deviceLabel?: string;
  deviceId?: string;
  signatureReferences: EmployeeSignatureReference[];
  createdAtIso: string;
}

export interface OperatorProfile {
  id: string;
  name: string;
  role: OperatorRole;
  email?: string;
  phone?: string;
  deviceLabel?: string;
}

export interface DeviceOriginInfo {
  deviceId: string;
  deviceLabel: string;
  deviceType: 'DESKTOP' | 'MOBILE' | 'TABLET';
  platform: string;
  browser: string;
  screenResolution?: string;
  language?: string;
  timezone?: string;
  capturedAtIso: string;
}

export interface SignaturePolicyConfig {
  /** Minimum score (0..1) for automatic signature acceptance (default 0.90) */
  autoApproveThreshold: number;
  /** Minimum score (0..1) to enter the human Tak/Nie signature approval queue (default 0.72) */
  reviewMinThreshold: number;
  /** When an authorized reviewer clicks "Tak", also append the signature as a new employee reference version */
  autoAddApprovedAsNewVersion: boolean;
}

export interface PhysicalSignatureVerification {
  status:
    | 'DOPASOWANO_DO_PRACOWNIKA'
    | 'OCZEKUJE_NA_ZATWIERDZENIE'
    | 'ODRZUCONO_PODPIS'
    | 'NIEZNANY_PODPIS';
  pracownikId?: string;
  pracownikNazwa?: string;
  pracownikTelefon?: string;
  wzorzecId?: string;
  wzorzecWersja?: number;
  wzorzecEtykieta?: string;
  score: number;
  skala: number;
  obrotStopnie: number;
  bladSredniPx: number;
  bladProcentRozmiaru: number;
  wycinekEtykieta: string;
  wycinekBbox?: BoundingBox;
  zweryfikowanoIso: string;
  zatwierdzilNazwa?: string;
  zatwierdzilRola?: OperatorRole;
  zatwierdzonoIso?: string;
  /** SVG comparison overlay (black candidate + red aligned reference) for Tak/Nie review */
  overlaySvg?: string;
  /** Candidate vector payload so approving from QDŁATY OS can save v2/v3 reference directly */
  candidateSvgPath?: string;
  candidateWidth?: number;
  candidateHeight?: number;
  candidatePoints?: [number, number][];
}

export type DocumentApprovalStatus =
  | 'PODPISANY_AUTOMATYCZNIE'
  | 'PODPISANY_RECZNIE'
  | 'OCZEKUJE_NA_PODPIS'
  | 'ZAKWESTIONOWANY'
  | 'NIE_WYMAGA_PODPISU'
  | 'DO_DECYZJI_BIURA';

export type ManagerSignatureDecisionSource =
  | 'BIURO_MANUAL'
  | 'TEMPLATE_POLICY'
  | 'PAPER_CONFIRMED';

export interface DocumentApprovalWorkflow {
  status: DocumentApprovalStatus;
  wprowadzil: {
    osoba: string;
    rola: string;
    email?: string;
    czasIso: string;
  };
  przypisanyKierownikBudowy?: string;
  podpisal?: string;
  podpisanoIso?: string;
  powodStatusu: string;
  komentarz?: string;
  zrodloDecyzji?: ManagerSignatureDecisionSource;
  powodBrakuWymogu?: string;
  decyzjaPrzez?: {
    uid?: string;
    osoba: string;
    rola?: string;
    czasIso: string;
  };
  podpisNaPapierzePotwierdzony?: boolean;
}

export interface FinancialLineItem {
  lineNo: number;
  productName: string;
  codePkwiu?: string;
  quantity: number;
  unit: string;
  vatRateLabel: string;
  vatRateDecimal: number;
  unitNetPrice?: number;
  unitGrossPrice?: number;
  discountPercent?: number;
  netValue?: number;
  vatValue?: number;
  grossValue?: number;
  customFields?: Record<string, string | number>;
  virtualValues?: Partial<Record<CanonicalColumnField, string | number>>;
  bbox?: BoundingBox;
  categoryAssignment?: LineItemCategoryAssignment;
}

export interface VatBucketSummary {
  vatRateLabel: string;
  vatRateDecimal: number;
  netTotal: number;
  vatTotal: number;
  grossTotal: number;
}

export interface DocumentSummaryTotals {
  totalNet?: number;
  totalVat?: number;
  totalGross?: number;
  globalDiscountAmount?: number;
  vatBuckets: VatBucketSummary[];
}

export interface ConstructionSite {
  id: string;
  name: string;
  aliases: string[];
  addressHint?: string;
  managerName?: string;
  managerEmail?: string;
  purchaseRules?: SitePurchaseRule[];
  inactive?: boolean;
  createdAt?: string;
}

export interface SiteCandidateSuggestion {
  siteId: string;
  siteName: string;
  score: number;
}

export interface SiteMatchResult {
  rawText: string;
  sourceLabel: string;
  bbox?: BoundingBox;
  alternativeLocations?: { rawText: string; sourceLabel: string; bbox?: BoundingBox }[];
  ruleKey?: string;
  suggestedRule?: CustomMetadataRule;
  matchedSiteId?: string;
  matchedSiteName?: string;
  matchedVia: 'EXACT_NAME' | 'ALIAS' | 'EMBEDDING' | 'SEMANTIC_AMBIGUOUS' | 'UNMATCHED';
  similarityScore?: number;
  status: 'AUTO_MATCHED' | 'NEEDS_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';
  aiReason?: string;
  candidateSites?: SiteCandidateSuggestion[];
}

export interface ExtractedFinancialDocument {
  documentType: DocumentType;
  documentNumber: string;
  issueDate: string;
  deliveryDate?: string;
  currency: string;
  seller: PartyInfo;
  buyer: PartyInfo;
  mathMode: MathMode;
  vatAggregationMode: VatAggregationMode;
  rawHeaders: string[];
  lineItems: FinancialLineItem[];
  summary: DocumentSummaryTotals;
  proposedMathProfile?: ContractorMathProfile;
  proposedColumns?: VirtualColumnMapping[];
  proposedLayoutBlueprint?: LayoutBlueprint;
  proposedCustomMetadataRules?: CustomMetadataRule[];
  classification?: DocumentClassificationProfile;
  customMetadata?: Record<string, string | number | boolean | null>;
  siteMatch?: SiteMatchResult;
  tableBbox?: BoundingBox;
  summaryBbox?: BoundingBox;
  doclingMarkdown?: string;
  doclingLayoutJson?: string;
  gatekeeperClassification?: DocumentGatekeeperClassification;
}

export interface MagnifierResult {
  query: string;
  answer: string;
  found: boolean;
  extractedValue: string | number | boolean | null;
  confidence: number;
  evidenceQuote: string;
  bbox?: BoundingBox;
  modelUsed: string;
  usedWebSearch: boolean;
  durationMs: number;
  webSources?: { title: string; uri: string }[];
  documentForensics?: DocumentClassificationProfile;
  suggestedJsonRule?: CustomMetadataRule;
}

export interface VisualCropRegion {
  id: string;
  label: string;
  bbox: BoundingBox;
  quote?: string;
  confidence?: number;
  source: 'SCHEMA_CUT' | 'VISION_FLASH_LITE' | 'MANUAL';
}

export interface VisualCommandBookmark {
  id: string;
  name: string;
  summary: string;
  commandTriggers: string[];
  searchPrompt: string;
  defaultRegions: { label: string; bbox: BoundingBox }[];
  scope: 'SUPPLIER' | 'GLOBAL';
  contractorNip?: string;
  contractorName?: string;
  templateId?: string;
  documentType?: DocumentType;
  customRule?: CustomMetadataRule;
  createdAtIso: string;
  updatedAtIso?: string;
}

export interface VisualSchemaCandidate {
  id: string;
  kind: 'BOOKMARK' | 'TEMPLATE_CUSTOM_RULE' | 'SCHEMA_ZONE';
  name: string;
  description: string;
  commandTriggers: string[];
  searchPrompt: string;
  regions: { label: string; bbox: BoundingBox }[];
  bookmarkId?: string;
  scope?: 'SUPPLIER' | 'GLOBAL';
}

export type ModalLoupeActionRoute = 'CUT_FROM_SCHEMA' | 'VISION_SCAN_FLASH_LITE';

export interface SuggestedVisualBookmark {
  name: string;
  summary: string;
  commandTriggers: string[];
  searchPrompt: string;
  customRule?: CustomMetadataRule;
}

export interface ModalLoupeInspectionResult {
  route: ModalLoupeActionRoute;
  decisionModel: string;
  decisionConfidence: number;
  decisionRationale: string;
  visionModelUsed?: string;
  matchedCandidateId?: string;
  matchedBookmarkId?: string;
  answer: string;
  found: boolean;
  regions: VisualCropRegion[];
  durationMs: number;
  suggestedBookmark?: SuggestedVisualBookmark;
}

export type MathCheckSeverity = 'PASS' | 'INFO' | 'ERROR';

export type MathDocumentStatus = 'SPÓJNY_MATEMATYCZNIE' | 'BŁĄD_DO_WERYFIKACJI';

export interface MathCheckDetail {
  id: string;
  skillId?: MathAuditSkillId;
  scope: 'LINE' | 'BUCKET' | 'DOCUMENT';
  lineNo?: number;
  targetField?: string;
  label: string;
  formula: string;
  expected: string;
  actual: string;
  delta: number;
  passed: boolean;
  severity?: MathCheckSeverity;
  reasonCode?: string;
  diagnosticNote?: string;
}

export interface MathVerificationReport {
  isVerified: boolean;
  documentStatus: MathDocumentStatus;
  hasRoundingAnnotation: boolean;
  roundingInfoCount: number;
  confidenceScore: number;
  mathModeDetected: MathMode;
  vatAggregationDetected: VatAggregationMode;
  activeAuditSkills?: MathAuditSkillId[];
  checks: MathCheckDetail[];
  computedTotalNet: number;
  computedTotalVat: number;
  computedTotalGross: number;
  deltaNet: number;
  deltaVat: number;
  deltaGross: number;
  summaryMessage: string;
}

export interface AgentTraceStep {
  stepNo: number;
  skillName: string;
  toolName: string;
  modelUsed: string;
  durationMs: number;
  inputSummary: string;
  outputSummary: string;
  status: 'success' | 'warning' | 'error';
}

export type PipelineNodeId =
  | 'incoming_doc'
  | 'module0_router'
  | 'fast_path_flash'
  | 'module1_heavy'
  | 'frozen_audit'
  | 'module2_json';

export type PipelineNodeStatus = 'idle' | 'active' | 'done' | 'warning' | 'skipped' | 'error';

export interface PipelineProgressEvent {
  type: 'progress';
  nodeId: PipelineNodeId;
  status: PipelineNodeStatus;
  detail: string;
  engine?: string;
  branchTaken?: 'fast_path' | 'module1_heavy';
  circuitBreakerEscalated?: boolean;
  durationMs?: number;
  timestampMs: number;
}

export type GatekeeperId = 'INGEST_DOCUMENT_GATEKEEPER';

export type GatekeeperDrawer =
  | 'DRAWER_1_SETTLEMENT_COST'
  | 'DRAWER_2_CONTRACTS_PROTOCOLS'
  | 'DRAWER_3_SITE_KNOWLEDGE';

export type GatekeeperContextDocKind =
  | 'UMOWA'
  | 'ANEKS'
  | 'ZLECENIE'
  | 'PROTOKOL_ODBIORU'
  | 'OFERTA_WARUNKI'
  | 'INNY_KONTEKSTOWY';

export interface GatekeeperDrawer1Framework {
  accountingAndOperationalPurposePl: string;
  settlementRelationshipPl: string;
  identifyingSignals: string[];
  boundaryDisambiguators: string[];
  recommendedSystemDocType: DocumentType;
}

export interface GatekeeperDrawer2Framework {
  contractualConsequencesPl: string;
  verificationAndReportingGoalPl: string;
  identifyingSignals: string[];
  boundaryDisambiguators: string[];
  recommendedContextDocType: GatekeeperContextDocKind;
}

export interface GatekeeperDrawer3TargetField {
  key: string;
  labelPl: string;
  extractionGoalPl: string;
}

export interface GatekeeperDrawer3Framework {
  analyticalGoalForSiteDossierPl: string;
  targetJsonFieldsSpec: GatekeeperDrawer3TargetField[];
  identifyingSignals: string[];
  boundaryDisambiguators: string[];
  recommendedTaxonomyKey: string;
}

export type GatekeeperFrameworkSpec =
  | GatekeeperDrawer1Framework
  | GatekeeperDrawer2Framework
  | GatekeeperDrawer3Framework;

export interface GatekeeperCategoryRecord {
  id: string;
  gatekeeperId: GatekeeperId;
  origin: 'SYSTEM' | 'USER';
  locked: boolean;
  label: string;
  shortUserPrompt: string;
  drawer: GatekeeperDrawer;
  mappedSystemDocType?: DocumentType;
  mappedContextDocType?: GatekeeperContextDocKind;
  mappedDossierTaxonomyKey?: string;
  compiledByModel?: string;
  usedGoogleSearch?: boolean;
  webSources?: { title: string; uri: string }[];
  frameworkSpec: GatekeeperFrameworkSpec;
  createdAtIso: string;
  createdBy?: { uid: string; name: string };
}

export interface GatekeeperSecondaryAssignment {
  categoryId: string;
  categoryLabel: string;
  drawer: GatekeeperDrawer;
  mappedSystemDocType?: DocumentType;
  mappedContextDocType?: GatekeeperContextDocKind;
  mappedDossierTaxonomyKey?: string;
  confidence: number;
  rationalePl: string;
}

export interface DocumentGatekeeperClassification {
  gatekeeperId: GatekeeperId;
  rawTitleFromDoc: string;
  categoryId: string;
  categoryLabel: string;
  drawer: GatekeeperDrawer;
  mappedSystemDocType?: DocumentType;
  mappedContextDocType?: GatekeeperContextDocKind;
  mappedDossierTaxonomyKey?: string;
  confidence: number;
  rationalePl: string;
  decidedBy: 'AI_AUTO' | 'HUMAN_CONFIRMED' | 'HUMAN_NEW_CATEGORY';
  secondaryAssignment?: GatekeeperSecondaryAssignment | null;
}

export interface GatekeeperLowConfidenceProposal {
  proposedLabel: string;
  proposedDrawer: GatekeeperDrawer;
  proposedShortPrompt: string;
  proposedSystemDocType?: DocumentType;
}

export interface GatekeeperDecisionRequiredPayload {
  rawTitleFromDoc: string;
  primaryMatch: GatekeeperSecondaryAssignment;
  secondaryMatch?: GatekeeperSecondaryAssignment | null;
  lowConfidenceProposal?: GatekeeperLowConfidenceProposal | null;
  reason: 'LOW_CONFIDENCE' | 'DUAL_DRAWER_PROPOSAL';
  categoriesSnapshot: GatekeeperCategoryRecord[];
}

export interface GatekeeperResolutionOverride {
  primaryCategoryId: string;
  secondaryCategoryId?: string | null;
  decidedBy?: 'HUMAN_CONFIRMED' | 'HUMAN_NEW_CATEGORY';
  rawTitleFromDoc?: string;
  rationalePl?: string;
  confidence?: number;
}

export type AgentStreamEvent =
  | PipelineProgressEvent
  | { type: 'result'; data: AgentAnalysisResult }
  | {
      type: 'context_document_result';
      record: ContextDocumentRecord;
      trace: AgentTraceStep[];
      totalDurationMs: number;
    }
  | {
      type: 'gatekeeper_decision_required';
      decisionPayload: GatekeeperDecisionRequiredPayload;
      trace: AgentTraceStep[];
      totalDurationMs: number;
    }
  | {
      type: 'site_knowledge_result';
      siteName: string;
      taxonomyKey: string;
      categoryLabel: string;
      entry: SiteDossierCustomEntry;
      classification: DocumentGatekeeperClassification;
      trace: AgentTraceStep[];
      totalDurationMs: number;
    }
  | { type: 'error'; error: string };

export type RoutingPath =
  | 'FAST_PATH'
  | 'ESCALATED_AFTER_CIRCUIT_BREAKER'
  | 'FIRST_SCAN_HEAVY';

export interface RouterDiagnostics {
  nipMatched: boolean;
  matchedNip: string | null;
  supplierSource: 'NIP_EXACT' | 'NAME_FALLBACK' | 'UNMATCHED';
  docTypeStatus: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
  docTypeMatchedVia?: 'PREFIX_OCR' | 'SUPPLIER_SIGNATURE' | 'GLOBAL_DICTIONARY';
  matchedPattern?: string;
  titleEditDistance?: number;
  headerFingerprintMatched: boolean;
  driftReason?: string;
  ambiguousTemplateIds?: string[];
  circuitBreakerTriggered?: boolean;
}

export interface IncomingDocumentLineRow {
  lp: number;
  zWydruku: Record<string, string | number | null>;
  wirtualneWyliczone: Record<string, string | number | null>;
  bbox?: BoundingBox;
  klasyfikacja?: LineItemCategoryAssignment;
  alertyZasad?: SiteRuleViolation[];
}

export interface IncomingDocumentRecord {
  meta: {
    documentId: string;
    processedAtIso: string;
    templateId: string;
    templateName: string;
    templateVersion: number;
    templateLifecycleStatus: TemplateLifecycleStatus;
    routingPath: RoutingPath;
    modelStrategy: string;
    matcherDiagnostics: RouterDiagnostics;
    originalFileName?: string;
    originalMimeType?: string;
    originalSavedAtIso?: string;
    zrodloUrzadzenia?: DeviceOriginInfo;
    klasyfikacjaBramkarza?: DocumentGatekeeperClassification;
  };
  dostawca: {
    nazwa: string;
    nip: string;
    adres?: string;
  };
  nabywca: {
    nazwa: string;
    nip: string;
    adres?: string;
  };
  dokument: {
    typ: DocumentType;
    numer: string;
    dataWystawienia: string;
    dataDostawy?: string;
    waluta: string;
  };
  tabelaPozycji: IncomingDocumentLineRow[];
  podsumowanie: {
    razemNetto: number | null;
    razemVat: number | null;
    razemBrutto: number | null;
    koszykiVat: {
      stawka: string;
      netto: number;
      vat: number;
      brutto: number;
    }[];
  };
  audytMatematyczny: {
    status: MathDocumentStatus;
    zdaneTesty: number;
    wszystkieTesty: number;
    uzyteSkille: MathAuditSkillId[];
    podsumowanie: string;
    zaakceptowanoPrzezBiuro?: {
      osoba: string;
      rola?: string;
      czasIso: string;
      notatka?: string;
    };
  };
  obiegPodpisow?: DocumentApprovalWorkflow;
  obiegKorekty?: DocumentCorrectionWorkflow;
  weryfikacjaPodpisuFizycznego?: PhysicalSignatureVerification;
  /** Structured list of all physical signature cutouts / matches captured on this document */
  fizycznePodpisy?: PhysicalSignatureVerification[];
  kontrolaZasadBudowy?: SiteRuleAuditSummary;
  stanRozliczenia?: DocumentSettlementState;
  notatkiKomunikatora?: DocumentMessengerNote[];
  polaDodatkowe: Record<string, string | number | boolean | null>;
  doclingMarkdown?: string;
  doclingLayoutJson?: string;
  agentTrace?: AgentTraceStep[];
  totalDurationMs?: number;
}

export interface AgentAnalysisResult {
  document: ExtractedFinancialDocument;
  mathReport: MathVerificationReport;
  generatedTemplate: ContractorTemplate;
  matchedExistingTemplateId: string | null;
  trace: AgentTraceStep[];
  modelStrategy: string;
  totalDurationMs: number;
  usedFallback?: boolean;
  routingPath?: RoutingPath;
  routerDiagnostics?: RouterDiagnostics;
  incomingDocumentRecord?: IncomingDocumentRecord;
  isNewVersionFromDrift?: boolean;
  deferredToBiuroSchema?: boolean;
}

export interface DocumentAuditRecord {
  id: string;
  ownerId: string;
  documentNumber: string;
  documentType: DocumentType;
  contractorNip: string;
  contractorName: string;
  templateId: string;
  mathVerified: boolean;
  mathSummary: string;
  totalNet: number;
  totalVat: number;
  totalGross: number;
  currency: string;
  lineItemCount: number;
  createdAt?: string;
}

export type WorkspaceFunctionKind =
  | 'SEARCH_ITEMS'
  | 'SEARCH_DOCUMENTS'
  | 'SEARCH_SIGNATURES'
  | 'SITE_SUMMARY'
  | 'SUPPLIER_SUMMARY'
  | 'CATEGORY_SUMMARY'
  | 'SYSTEM_ACTION';

export type WorkspaceSystemActionType =
  | 'UPLOAD_DOCUMENT'
  | 'ADD_EMPLOYEE'
  | 'OPEN_SCAN'
  | 'OPEN_EMPLOYEES'
  | 'OPEN_SITES'
  | 'OPEN_DATABASE'
  | 'CONFIGURE_SIGNATURE_POLICY'
  | 'EXPORT_JSON_PACK';

export type OsUiBlockType =
  | 'KPI_STRIP'
  | 'DATA_TABLE'
  | 'CHART_BAR'
  | 'CHART_RANKING'
  | 'CHART_PIE'
  | 'CHART_LINE'
  | 'CHART_STACKED_BAR'
  | 'PIVOT_MATRIX'
  | 'DECISION_QUEUE'
  | 'CHOICE_PICKER'
  | 'CUTOUT_GALLERY'
  | 'PARAM_BAR'
  | 'AUDIT_CARDS'
  | 'EXPORT_BAR'
  | 'ACTION_BAR';

export type RelativeDateRange =
  | 'TODAY'
  | 'LAST_7_DAYS'
  | 'LAST_30_DAYS'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'THIS_YEAR';

export type WorkspaceGroupBy =
  | 'NONE'
  | 'SITE'
  | 'SUPPLIER'
  | 'CATEGORY'
  | 'MONTH'
  | 'WEEK'
  | 'DAY'
  | 'DOC_TYPE'
  | 'SETTLEMENT_STATUS'
  | 'SIGNATURE_STATUS';

export type SafePredicateField =
  | 'dokument.typ'
  | 'dokument.numer'
  | 'dokument.dataWystawienia'
  | 'dostawca.nazwa'
  | 'dostawca.nip'
  | 'podsumowanie.razemNetto'
  | 'podsumowanie.razemBrutto'
  | 'obiegPodpisow.status'
  | 'obiegKorekty.status'
  | 'stanRozliczenia.status'
  | 'audytMatematyczny.status'
  | 'polaDodatkowe.przypisanaBudowa';

export interface SafeFieldPredicate {
  field: SafePredicateField;
  op: 'EQ' | 'NEQ' | 'GT' | 'GTE' | 'LT' | 'LTE' | 'CONTAINS' | 'IS_EMPTY' | 'IS_NOT_EMPTY';
  value?: string | number | boolean;
}

export type WorkspaceParamKey =
  | 'siteQuery'
  | 'supplierQuery'
  | 'docTypes'
  | 'relativeDateRange'
  | 'dateFrom'
  | 'dateTo'
  | 'minGross'
  | 'maxGross'
  | 'keywords'
  | 'approvalStatus'
  | 'physicalSignatureStatus'
  | 'settlementStatus';

export interface WorkspaceFunctionParamDef {
  key: WorkspaceParamKey;
  label: string;
  control:
    | 'SITE_SELECT'
    | 'SUPPLIER_SELECT'
    | 'DOC_TYPE_MULTI'
    | 'DATE_PRESET'
    | 'DATE_RANGE'
    | 'NUMBER_PLN'
    | 'TEXT'
    | 'STATUS_SELECT';
}

export interface OsUiBlockSpec {
  id: string;
  type: OsUiBlockType;
  title?: string;
  subtitle?: string;
  metricField?: 'gross' | 'net' | 'count' | 'score';
  yesLabel?: string;
  noLabel?: string;
  choiceOptions?: { value: string; label: string }[];
  actionType?: WorkspaceSystemActionType;
}

export interface WorkspaceFunctionSpec {
  kind: WorkspaceFunctionKind;
  /** Keywords to match product names, document numbers, notes, etc. */
  keywords?: string[];
  docTypes?: DocumentType[];
  siteQuery?: string;
  supplierQuery?: string;
  categoryPrefix?: string;
  dateFrom?: string;
  dateTo?: string;
  relativeDateRange?: RelativeDateRange;
  settlementStatus?: 'ALL' | 'OTWARTA' | 'CZESCIOWO_ROZLICZONA' | 'ROZLICZONA';
  customPredicates?: SafeFieldPredicate[];
  groupBy?: WorkspaceGroupBy;
  sortBy?: 'date' | 'gross' | 'net' | 'count' | 'label';
  sortDir?: 'asc' | 'desc';
  runtimeParams?: WorkspaceFunctionParamDef[];
  tableColumns?: string[];
  visionInspectionPrompt?: string;
  approvalStatus?: 'ALL' | 'UNSIGNED' | 'SIGNED' | 'QUESTIONED';
  physicalSignatureStatus?:
    | 'ALL'
    | 'VERIFIED'
    | 'UNVERIFIED'
    | 'PENDING_APPROVAL'
    | 'REJECTED';
  /** Signer / employee name or fragment for physical signature search (e.g. "Wacek") */
  signerQuery?: string;
  minSignatureScore?: number;
  maxSignatureScore?: number;
  onlyWithAlerts?: boolean;
  onlyMathErrors?: boolean;
  minGross?: number;
  maxGross?: number;
  limit?: number;
  /** Preferred visual presentation chosen by the user or AI */
  preferredView?:
    | 'TABLE'
    | 'CHART_RANKING'
    | 'CHART_BAR'
    | 'CHART_PIE'
    | 'CHART_LINE'
    | 'CHART_STACKED_BAR'
    | 'PIVOT_MATRIX'
    | 'AUDIT_CARDS'
    | 'DECISION_QUEUE'
    | 'CUTOUT_GALLERY';
  /** Declarative atomic UI blocks composed from the QDŁATY OS Capability Manual */
  uiBlocks?: OsUiBlockSpec[];
  /** For SYSTEM_ACTION functions */
  actionType?: WorkspaceSystemActionType;
  actionPayload?: {
    employeeName?: string;
    employeeRole?: OperatorRole;
    employeePhone?: string;
    employeeDevice?: string;
    documentQuery?: string;
    autoApproveThreshold?: number;
    reviewMinThreshold?: number;
  };
}

export interface WorkspaceFunction {
  id: string;
  name: string;
  summary: string;
  sourcePrompt: string;
  commandTriggers: string[];
  spec: WorkspaceFunctionSpec;
  /** 'SHARED' or specific operatorId */
  scope: 'SHARED' | 'PERSONAL';
  ownerOperatorId?: string;
  ownerOperatorName?: string;
  sharedWithUids?: string[];
  sharedWithRoles?: OperatorRole[];
  /** Operator IDs that pinned this function as a live widget on their personal cockpit */
  pinnedByOperatorIds: string[];
  /** Optional roles that see this widget by default before customizing */
  defaultForRoles?: OperatorRole[];
  createdAtIso: string;
  updatedAtIso?: string;
  createdByModel?: string;
}

export interface OsClarificationOption {
  id: string;
  label: string;
  description?: string;
  refinedPrompt: string;
  preferredView?: WorkspaceFunctionSpec['preferredView'];
}

export interface OsChatTurn {
  role: 'user' | 'ai';
  text: string;
  /** Compact summary of the active/built function from that turn so follow-ups preserve full context */
  fnContext?: string;
}

export interface OsRouterBuildResponse {
  status: 'REUSE_EXISTING' | 'READY' | 'NEEDS_CLARIFICATION' | 'UNSUPPORTED_CAPABILITY';
  matchedFunctionId?: string;
  fn?: WorkspaceFunction;
  clarificationQuestion?: string;
  clarificationOptions?: OsClarificationOption[];
  unsupportedReason?: string;
  missingCapabilities?: string[];
  closestAlternativeFn?: WorkspaceFunction;
  routerNote?: string;
  /** Transparent step-by-step explanation of HOW the OS executes the request */
  executionPlan?: string[];
  usedTools?: string[];
  usedUiBlocks?: OsUiBlockType[];
  usedJsonFields?: string[];
}

export interface FunctionItemHit {
  documentId: string;
  documentNumber: string;
  documentType: DocumentType;
  issueDate: string;
  supplierName: string;
  siteLabel: string;
  lineLp: number;
  productName: string;
  quantity: number | null;
  unit: string;
  netValue: number | null;
  grossValue: number | null;
  categoryLabel?: string;
  bbox?: BoundingBox;
}

export interface FunctionSummaryRow {
  label: string;
  sublabel?: string;
  docCount: number;
  unsignedCount: number;
  alertCount: number;
  totalNet: number;
  totalGross: number;
}

export interface FunctionSignatureHit {
  documentId: string;
  documentNumber: string;
  documentType: DocumentType;
  issueDate: string;
  supplierName: string;
  siteLabel: string;
  totalGross: number | null;
  verification: PhysicalSignatureVerification;
}

export interface WorkspaceStackedSeriesPoint {
  label: string;
  signedGross: number;
  unsignedGross: number;
  settledGross: number;
  openGross: number;
  count: number;
}

export interface WorkspacePivotMatrix {
  rowHeaders: string[];
  colHeaders: string[];
  cells: Record<string, Record<string, number>>;
}

export interface WorkspaceFunctionExecutionResult {
  fn: WorkspaceFunction;
  executedAtIso: string;
  durationMs: number;
  headline: string;
  totalNet: number;
  totalGross: number;
  items?: FunctionItemHit[];
  documents?: IncomingDocumentRecord[];
  summaryRows?: FunctionSummaryRow[];
  signatureHits?: FunctionSignatureHit[];
  stackedSeries?: WorkspaceStackedSeriesPoint[];
  pivotMatrix?: WorkspacePivotMatrix;
  actionNotice?: string;
}

export interface OperatorPermissions {
  canUploadDocuments: boolean;
  canSignDocuments: boolean;
  canApproveSignatures: boolean;
  canEditAmounts: boolean;
  canApproveCorrections: boolean;
  canSendToAccountingReview: boolean;
  canManageTemplates: boolean;
  canDeleteDocuments: boolean;
  canManagePermissions: boolean;
  canDecideManagerSignature?: boolean;
}

export type DocumentCorrectionStatus =
  | 'BRAK'
  | 'DO_WERYFIKACJI_KSIEGOWEJ'
  | 'ZATWIERDZONY_PO_KOREKCIE';

export interface DocumentCorrectionHistoryEntry {
  atIso: string;
  actorName: string;
  actorRole: OperatorRole;
  action: 'WYSLANO_DO_KOREKTY' | 'ZATWIERDZONO_KOREKTE' | 'EDYCJA_KWOT';
  note?: string;
  previousGross?: number | null;
  newGross?: number | null;
}

export interface DocumentCorrectionWorkflow {
  status: DocumentCorrectionStatus;
  requestedByName?: string;
  requestedByRole?: OperatorRole;
  requestedAtIso?: string;
  requestReason?: string;
  approvedByName?: string;
  approvedByRole?: OperatorRole;
  approvedAtIso?: string;
  correctionNote?: string;
  history?: DocumentCorrectionHistoryEntry[];
}

export type OsDesktopDomainCategory =
  | 'INGEST'
  | 'DOCUMENTS'
  | 'SITES'
  | 'ANALYTICS'
  | 'SYSTEM_CONFIG'
  | 'MESSENGER'
  | 'STAFF_AND_SETTINGS';

export type OsFunctionalRole =
  | 'ADMIN'
  | 'SZEF'
  | 'DYREKTOR'
  | 'BIURO'
  | 'KIEROWNIK'
  | 'MAGAZYNIER'
  | 'KIEROWCA';

export interface OsWidgetInstanceSettings {
  datePreset?: 'TODAY' | 'LAST_7_DAYS' | 'THIS_MONTH' | 'ALL';
  siteFilter?: string;
  docTypes?: DocumentType[];
  sourceFilter?: 'ALL' | 'ANDROID' | 'WEB';
  contractorRoleFilter?: 'ALL' | ContractorBusinessRole;
  groupBy?: 'NONE' | 'SITE' | 'DOC_TYPE' | 'CONTRACTOR' | 'MONTH' | 'WORKFLOW_STATUS';
  viewVariant?: 'COMPACT' | 'FULL' | 'CHART_AND_TABLE';
  staleThresholdMinutes?: number;
  /** Lista ukrytych kafelków budów per użytkownik (dla widżetu SITES_OVERVIEW_GRID) */
  hiddenSiteIds?: string[];
  /** Rozciągnięta przez użytkownika wysokość widżetu w pikselach */
  customHeightPx?: number;
}

export type OsDesktopWidgetKind =
  | 'HERO_UPLOAD_DROPZONE'
  | 'INGEST_COUNTER_KPI'
  | 'MOBILE_TASK_MONITOR'
  | 'OCR_EXCEPTIONS_QUEUE'
  | 'LIVE_QUEUES_BAR'
  | 'APP_DOCUMENT_EXPLORER'
  | 'APP_MONTHLY_REPORT'
  | 'APP_UPLOAD'
  | 'APP_DATABASE'
  | 'APP_SETTLEMENTS'
  | 'APP_DIRECTOR_DESK'
  | 'APP_TEMPLATES'
  | 'APP_SITES'
  | 'APP_EMPLOYEES'
  | 'APP_MATH_SKILLS'
  | 'APP_GATEKEEPERS'
  | 'APP_ANDROID_APK'
  | 'SITES_OVERVIEW_GRID'
  | 'SITE_SETTINGS_AND_RULES'
  | 'SITE_SETTLEMENT_STATUS'
  | 'INCOMING_FEED'
  | 'APPROVAL_CORRECTIONS'
  | 'SIGNATURE_APPROVALS'
  | 'SITE_COSTS'
  | 'SUPPLIER_COSTS'
  | 'ITEM_CATALOG'
  | 'RULE_ALERTS'
  | 'OS_MESSENGER'
  | 'OS_STAFF_AND_SETTINGS'
  | 'OPEN_DOCS_AGING_KPI'
  | 'SETTLEMENT_AI_QUALITY_KPI'
  | 'COMPLIANCE_AND_SOD_KPI'
  | 'CUSTOM_FUNCTION';

export type OsWidgetSortField = 'date' | 'gross' | 'net' | 'supplier' | 'docNo' | 'name';

export interface OsWidgetGridRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OsDesktopWidgetConfig {
  id: string;
  kind: OsDesktopWidgetKind;
  title: string;
  colSpan: 1 | 2;
  sortBy: OsWidgetSortField;
  sortDir: 'asc' | 'desc';
  filterText?: string;
  docTypeFilter?: 'ALL' | DocumentType;
  customFunctionId?: string;
  /** 'ICON' renders as a compact desktop puzzle shortcut (3x3), 'EXPANDED' renders live content */
  tileMode?: 'ICON' | 'EXPANDED';
  iconName?: string;
  /** Persisted react-grid-layout coordinates (12-column OS desktop grid) */
  gridRect?: OsWidgetGridRect;
  /** Konfigurowalne parametry pojedynczej instancji widżetu */
  settings?: OsWidgetInstanceSettings;
}

export type ContractorBusinessRole =
  | 'DOSTAWCA_MATERIALOW'
  | 'PODWYKONAWCA_USLUG'
  | 'MIESZANY';

export interface OsDesktopPage {
  id: string;
  name: string;
  enabled?: boolean;
  widgets: OsDesktopWidgetConfig[];
}

export interface MonthlyReportAdjustment {
  id: string;
  label: string;
  amountNet: number;
  note?: string;
}

export interface MonthlyExecutiveReportSnapshot {
  id: string;
  monthKey: string;
  siteName: string;
  contractorFilter?: string;
  contractorRoleFilter?: ContractorBusinessRole | 'ALL';
  status: 'DRAFT' | 'SIGNED_DIGITAL';
  executiveNotes: string;
  excludedDocumentIds: Record<string, string>;
  manualAdjustments: MonthlyReportAdjustment[];
  totals: {
    invoicedNet: number;
    invoicedGross: number;
    openWzNet: number;
    openWzGross: number;
    receiptsGross: number;
    discountSavedNet: number;
    manualAdjustmentsNet: number;
    finalTotalNet: number;
    docCount: number;
    unsignedCount: number;
    alertsCount: number;
  };
  signedByName?: string;
  signedByUid?: string;
  signedAtIso?: string;
  signatureSvgPath?: string;
  updatedAtIso: string;
}

export interface OsVisibleTabs {
  settlements: boolean;
  monthlyReports?: boolean;
}

export interface UserOsSettings {
  operatorId: string;
  widgets: OsDesktopWidgetConfig[];
  pages?: OsDesktopPage[];
  layoutVersion?: number;
  osRoles?: OsFunctionalRole[];
  permissions: OperatorPermissions;
  visibleTabs?: OsVisibleTabs;
  personalWidgets?: OsDesktopWidgetConfig[];
  personalPages?: OsDesktopPage[];
  personalUpdatedAtIso?: string;
  locked?: boolean;
  starterUpdatedAtIso?: string;
  updatedByUid?: string;
  signaturePolicy?: SignaturePolicyConfig;
  updatedAtIso: string;
}

export interface DirectorSheetUserPreferences {
  sheetHeightPx?: number;
  sidebarWidthPx?: number;
  density?: 'compact' | 'normal' | 'comfortable';
  columnWidths?: Record<string, number>;
  hiddenColumns?: string[];
  columnOrder?: string[];
  pinnedColumns?: string[];
  lastQueueFilter?: string;
  lastSiteFilter?: string;
  lastMonthFilter?: string;
  lastTypeFilter?: string;
  lastSignatureFilter?: string;
}

export interface StoredOsDesktop {
  uid: string;
  widgets: OsDesktopWidgetConfig[];
  pages?: OsDesktopPage[];
  layoutVersion?: number;
  osRoles?: OsFunctionalRole[];
  permissions: OperatorPermissions;
  visibleTabs: OsVisibleTabs;
  personalWidgets?: OsDesktopWidgetConfig[];
  personalPages?: OsDesktopPage[];
  personalUpdatedAtIso?: string;
  directorSheetPrefs?: DirectorSheetUserPreferences;
  locked: boolean;
  updatedByUid: string;
  updatedAtIso: string;
}

export interface PesamOsUserSummary {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  roleId: string;
  roleName: string;
  operatorRole: OperatorRole;
  isAdmin: boolean;
  hasDesktop: boolean;
  managedSiteIds?: string[];
  managedSiteNames?: string[];
  assignedSitesCount?: number;
  fullSiteAccess?: boolean;
  registeredDevices?: Array<{
    label: string;
    platform?: string;
    updatedAtIso?: string;
  }>;
}

export interface QdlatyOsJsonPack {
  packFormat: 'QDLATY_OS_PACK_V1';
  packName: string;
  exportedAtIso: string;
  exportedBy?: string;
  functions: WorkspaceFunction[];
  visualBookmarks?: VisualCommandBookmark[];
  desktopWidgets?: OsDesktopWidgetConfig[];
  signaturePolicy?: SignaturePolicyConfig;
  settlementSchemas?: SettlementSchema[];
}

// ============================================================================
// MODUŁ ROZLICZEŃ BUDÓW (WZ ↔ FAKTURA) W QDŁATY OS
// ============================================================================

export type DocumentSettlementStatus = 'OTWARTA' | 'CZESCIOWO_ROZLICZONA' | 'ROZLICZONA';

export interface DocumentSettlementState {
  status: DocumentSettlementStatus;
  powiazaneDokumenty: string[]; // numery faktur (dla WZ) lub numery WZ (dla faktury)
  powiazaneDokumentyIds: string[];
  rozliczonoIso?: string;
  rozliczylOperator?: string;
  zastosowanySchematId?: string;
  sumaRabatuNetto?: number;
  pozostalaIloscWgLp?: Record<number, number>;
}

export type SettlementFunctionId =
  | 'LINK_BY_SITE_POOL'
  | 'LINK_BY_EXPLICIT_WZ_REFS'
  | 'MATCH_BY_PRODUCT_CODE'
  | 'MATCH_BY_LEARNED_ALIAS'
  | 'MATCH_BY_NAME_AND_AGGREGATE'
  | 'DETECT_UNIT_CONVERSION'
  | 'SMALL_MODEL_SEMANTIC_MATCH'
  | 'VERIFY_PRICE_WZ_GE_FV'
  | 'VERIFY_PRICE_STRICT_1_TO_1'
  | 'SEPARATE_TRANSPORT_AND_PALLETS'
  | 'CHECK_MISSING_WZ_REFS';

export interface SettlementLearnedAlias {
  wzNameNormalized: string;
  invoiceNameNormalized: string;
  wzSample: string;
  invoiceSample: string;
  unitMultiplier?: number;
  createdAtIso: string;
}

export interface SettlementSchema {
  id: string;
  supplierNip: string;
  supplierName: string;
  scope: 'SUPPLIER_GLOBAL' | 'SUPPLIER_ON_SITE';
  siteOverrideName?: string;
  schemaName: string;
  verbalGuidelines: string;
  aiRationale?: string;
  createdByModel: string;
  version: number;
  createdAtIso: string;
  updatedAtIso: string;
  documentLinking: 'BY_SITE_POOL' | 'BY_EXPLICIT_WZ_NUMBERS' | 'HYBRID';
  wzRefPatterns: string[];
  wzRefFieldKeys: string[];
  dateWindowDays: number;
  itemMatching: {
    matchByCodeFirst: boolean;
    allowMultiWzAggregation: boolean;
    useSmallModelSemanticFallback: boolean;
    allowUnitConversion: boolean;
  };
  pricePolicy: {
    mode: 'WZ_CAN_BE_HIGHER' | 'STRICT_1_TO_1' | 'ALLOW_VARIANCE_PCT';
    tolerancePln: number;
    maxVariancePct?: number;
    expectedDiscountAlertThresholdPct?: number;
  };
  completenessPolicy: {
    requireAllWzItemsOnInvoice: boolean;
    allowPartialWzSettlement: boolean;
    separateTransportAndPallets: boolean;
    transportKeywords: string[];
  };
  enabledFunctions: SettlementFunctionId[];
  learnedItemAliases: SettlementLearnedAlias[];
  /** Wielościeżkowy plan rozliczeń dostawcy (v2+) — kompatybilny wstecz z legacy polami powyżej. */
  streams?: SettlementStreamRule[];
}

export type SettlementStreamKind =
  | 'WZ_DELIVERY'
  | 'COMMERCIAL_POOL'
  | 'CONTRACT_SERVICE';

export type ContractProtocolPolicy = 'REQUIRED' | 'WARN' | 'NONE';

export interface ContractStageProgress {
  contractDocumentId: string;
  contractNumber: string;
  supplierName: string;
  supplierNip: string;
  totalStagesCount: number;
  settledStagesCount: number;
  remainingStagesCount: number;
  totalContractNet: number | null;
  settledNet: number;
  remainingNet: number;
  remainingStages: Array<{
    lp: number;
    opis: string;
    ilosc: number | null;
    jm: string | null;
    wartoscNetto: number | null;
  }>;
}

export interface SettlementStreamRule {
  id: string;
  kind: SettlementStreamKind;
  label: string;
  enabled: boolean;
  supportingDocTypes: DocumentType[];
  supportingSubtypeKeywords?: string[];
  contextDocTypes?: Array<'UMOWA' | 'ANEKS' | 'ZLECENIE' | 'PROTOKOL_ODBIORU' | 'OFERTA_WARUNKI'>;
  linkingMode: 'BY_SITE_POOL' | 'BY_EXPLICIT_REFS' | 'HYBRID' | 'CASCADE_VIA_WZ';
  allowPartialConsumption: boolean;
  requireSignedProtocol?: boolean;
  /** Domyślnie 'WARN' (przypomina bez blokady). 'NONE' wyłącza przypomnienia, 'REQUIRED' blokuje. */
  protocolPolicy?: ContractProtocolPolicy;
  pricePolicyMode: 'BASE_CAN_BE_HIGHER' | 'STRICT_1_TO_1' | 'ALLOW_VARIANCE_PCT';
  maxVariancePct?: number;
  createdAtIso: string;
  verbalRulePl: string;
}

export interface SettlementWizardQuestion {
  id: string;
  title: string;
  explanationPl: string;
  options: Array<{
    label: string;
    value: string;
    recommended?: boolean;
  }>;
}

export interface SettlementWzSourceRef {
  wzDocumentId: string;
  wzNumber: string;
  wzDate: string;
  wzLineLp: number;
  wzProductName: string;
  wzCode?: string;
  wzQuantityAllocated: number;
  wzUnit: string;
  wzUnitNetPrice: number | null;
  wzNetAllocated: number | null;
  wzBbox?: BoundingBox;
  /** Typ źródłowego dokumentu bazowego (np. 'WZ' | 'INNY' | 'PROFORMA' | 'UMOWA'). */
  sourceDocType?: string;
  /** Czytelna rola dokumentu bazowego w UI (np. 'WZ' | 'Rezerwacja towaru' | 'Proforma' | 'Umowa'). */
  sourceRoleLabel?: string;
}

export type SettlementLineStatus =
  | 'MATCHED_OK'
  | 'MATCHED_WITH_DISCOUNT'
  | 'PRICE_ALERT_HIGHER_ON_INVOICE'
  | 'QTY_MISMATCH'
  | 'MISSING_TYPICAL_DISCOUNT'
  | 'EXTRA_ON_INVOICE_NO_WZ'
  | 'TRANSPORT_OR_PALLET';

export interface SettlementLineMatch {
  id: string;
  invoiceDocumentId: string;
  invoiceNumber: string;
  invoiceLineLp: number;
  invoiceProductName: string;
  invoiceCode?: string;
  invoiceQuantity: number;
  invoiceUnit: string;
  invoiceUnitNetPrice: number | null;
  invoiceNetValue: number | null;
  invoiceBbox?: BoundingBox;
  wzSources: SettlementWzSourceRef[];
  matchedQuantityTotal: number;
  wzWeightedUnitNetPrice: number | null;
  wzTotalNetMatched: number | null;
  discountNetPln: number | null; // dodatni = oszczędność (WZ > FV), ujemny = dopłata (FV > WZ)
  discountPct: number | null;
  matchMethod:
    | 'CODE_EXACT'
    | 'LEARNED_ALIAS'
    | 'NAME_EXACT'
    | 'NAME_TOKENS'
    | 'UNIT_CONVERSION'
    | 'FLASH_LITE_SEMANTIC'
    | 'MANUAL_OVERRIDE'
    | 'TRANSPORT_RULE'
    | 'UNMATCHED';
  matchConfidence: number; // 0..1
  unitMultiplierApplied?: number;
  status: SettlementLineStatus;
  explanationPl: string;
}

export interface SettlementMissingWzAlert {
  invoiceDocumentId: string;
  invoiceNumber: string;
  missingWzNumber: string;
  messagePl: string;
  alertKind?: 'MISSING_WZ' | 'MISSING_PROTOCOL' | 'MISSING_RESERVATION';
  severity?: 'BLOCKING' | 'INFO_REMINDER';
  contractDocumentId?: string;
}

export interface SettlementOpenWzRemainder {
  wzDocumentId: string;
  wzNumber: string;
  wzDate: string;
  wzLineLp: number;
  productName: string;
  code?: string;
  originalQuantity: number;
  settledQuantity: number;
  remainingQuantity: number;
  unit: string;
  unitNetPrice: number | null;
  remainingNetValue: number | null;
  bbox?: BoundingBox;
}

export interface SettlementTraceStep {
  stepNo: number;
  engine: 'JS_DETERMINISTIC' | 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';
  functionName: string;
  title: string;
  detail: string;
  status: 'done' | 'warning' | 'error';
  durationMs: number;
}

export interface SettlementSemanticPairHint {
  invoiceDocumentId: string;
  invoiceLineLp: number;
  wzDocumentId: string;
  wzLineLp: number;
  confidence: number;
  unitMultiplier?: number;
  reasonPl: string;
}

export interface SettlementOperationalWarning {
  id: string;
  kind:
    | 'PAYMENT_TERM_MISMATCH'
    | 'PAYMENT_METHOD_MISMATCH'
    | 'CONTRACT_DATE_OUT_OF_RANGE'
    | 'RETENTION_DEPOSIT_REMINDER'
    | 'CONTRACT_LIMIT_WARNING'
    | 'CONTRACT_DEADLINE_SOON'
    | 'SITE_RULE_VIOLATION'
    | 'HISTORICAL_PRICE_INCREASE';
  severity: 'INFO' | 'WARNING';
  titlePl: string;
  detailPl: string;
  invoiceNumber?: string;
  contractNumber?: string;
}

export interface SettlementRunResult {
  runId: string;
  executedAtIso: string;
  siteName: string;
  supplierNip: string;
  supplierName: string;
  schemaId: string;
  schemaName: string;
  executorModel: string;
  invoiceIds: string[];
  wzIdsConsidered: string[];
  wzIdsMatched: string[];
  lineMatches: SettlementLineMatch[];
  openWzRemainders: SettlementOpenWzRemainder[];
  missingWzAlerts: SettlementMissingWzAlert[];
  /** Nieblokujące przypomnienia o protokołach odbioru (tryb 'WARN'). */
  protocolReminders?: SettlementMissingWzAlert[];
  /** Postęp realizacji umów wieloetapowych (przyszłe etapy poza stołem niesparowanych). */
  contractProgress?: ContractStageProgress[];
  /** Dodatkowe ostrzeżenia 0 zł AI: warunki umowy, zakazy budowy, wzrost cen vs historia. */
  operationalWarnings?: SettlementOperationalWarning[];
  trace: SettlementTraceStep[];
  summary: {
    totalInvoiceNet: number;
    totalWzMatchedNet: number;
    totalDiscountSavedNet: number;
    averageDiscountPct: number | null;
    matchedLinesCount: number;
    discountLinesCount: number;
    priceAlertCount: number;
    extraInvoiceLinesCount: number;
    transportLinesCount: number;
    openWzRemaindersCount: number;
    missingWzDocsCount: number;
    overallStatus: 'READY_TO_APPROVE' | 'NEEDS_REVIEW' | 'HAS_ALERTS';
  };
}

export interface SettlementChatMessage {
  id: string;
  role: 'user' | 'ai';
  modelUsed?: string;
  text: string;
  createdAtIso: string;
  proposedSchema?: SettlementSchema;
  clarificationChips?: string[];
}

export type SettlementApprovalStage =
  | 'ROBOCZE'
  | 'DO_AKCEPTACJI_BIURA'
  | 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA'
  | 'PODPISANE_DYREKTOR_DO_PREZESA'
  | 'ZATWIERDZONE_PREZES';

export interface SettlementVirtualStamp {
  rola: 'BIURO' | 'DYREKTOR' | 'PREZES';
  osoba: string;
  czasIso: string;
  decyzja: 'ZAAKCEPTOWANO' | 'UWAGI';
  komentarz?: string;
}

export interface SettlementUnmatchedWzSummary {
  wzDocumentId: string;
  wzNumber: string;
  issueDate: string;
  totalNet: number;
  itemCount: number;
  ocenaAi: string;
}

export interface SettlementRoutingInfo {
  assignedToUid: string;
  assignedToName: string;
  assignedToRole: string;
  assignedToEmail?: string;
  routedByUid: string;
  routedByName: string;
  routedAtIso: string;
  visibleToBoss: boolean;
  visibleToUids: string[];
  note?: string;
  emailSent?: boolean;
}

export interface SettlementAuditExplanation {
  id: string;
  lineId?: string;
  invoiceNumber?: string;
  invoiceLineLp?: number;
  productName?: string;
  verdict?: string;
  modelUsed?: string;
  explanationPl: string;
  mathBreakdown?: string[];
  addedBy: string;
  addedAtIso: string;
}

export interface VirtualCostSplitEntry {
  siteName: string;
  amountNet: number;
  percent?: number;
  note?: string;
}

export interface DirectorLineOverride {
  category?: string;
  reassignedSiteName?: string;
  virtualSplit?: VirtualCostSplitEntry[];
  directorNote?: string;
  customFields?: Record<string, string | number | boolean | null>;
  updatedBy?: string;
  updatedAtIso?: string;
}

export type DirectorCustomColumnType =
  | 'text'
  | 'number'
  | 'currency'
  | 'select'
  | 'boolean'
  | 'date';

export interface DirectorCustomColumnDef {
  key: string;
  label: string;
  type: DirectorCustomColumnType;
  options?: string[];
  defaultVisible: boolean;
  visibility?: 'SHARED_MANAGEMENT' | 'PRIVATE';
  syncToSiteDossier: boolean;
  dossierTaxonomyKey?: string;
  createdByUid?: string;
  createdBy: string;
  createdAtIso: string;
}

export type DirectorMacroFilterOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'not_contains'
  | 'is_empty'
  | 'is_not_empty'
  | 'in';

export type DirectorMacroHighlightColor = 'amber' | 'rose' | 'emerald' | 'indigo';

export type DirectorMacroStep =
  | {
      id: string;
      type: 'filter';
      label?: string;
      field: string;
      operator: DirectorMacroFilterOperator;
      value?: string | number | boolean | string[];
    }
  | {
      id: string;
      type: 'computed_column';
      columnKey: string;
      label: string;
      format: 'currency' | 'number' | 'percent' | 'text' | 'boolean';
      expression: string;
    }
  | {
      id: string;
      type: 'group_by';
      groupFields: string[];
      aggregations: Array<{
        field: string;
        op: 'sum' | 'avg' | 'min' | 'max' | 'count';
        as: string;
        label: string;
        format?: 'currency' | 'number' | 'percent';
      }>;
    }
  | {
      id: string;
      type: 'sort';
      field: string;
      direction: 'asc' | 'desc';
    }
  | {
      id: string;
      type: 'highlight';
      label?: string;
      field: string;
      operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'contains';
      value: string | number;
      color: DirectorMacroHighlightColor;
    }
  | {
      id: string;
      type: 'select_columns';
      visibleColumns: string[];
    };

export interface DirectorMacroRecord {
  id: string;
  name: string;
  tabGroup?: string; // Ogólna zakładka grupująca (np. "Segregacja")
  subGroup?: string; // Opcjonalne podmenu w ramach zakładki (np. "WZ")
  description: string;
  pinned: boolean;
  pinOrder: number;
  visibility: 'SHARED_MANAGEMENT' | 'PRIVATE';
  defaultScope?: 'SINGLE_REPORT' | 'SITE_MONTH' | 'ALL_REPORTS';
  steps: DirectorMacroStep[];
  createdByUid: string;
  createdByName: string;
  createdAtIso: string;
  updatedAtIso: string;
  version: number;
}

export interface DirectorStandaloneInvoiceLine {
  id: string;
  lp: number;
  productName: string;
  quantity: number;
  unit: string;
  unitPriceNet: number | null;
  netValue: number;
  grossValue?: number | null;
}

export interface DirectorEditHistoryEntry {
  id: string;
  atIso: string;
  actorUid?: string;
  actorName: string;
  lineId: string;
  field: string;
  oldValue: string;
  newValue: string;
  postClose: boolean;
}

export interface LinkedSupportingDocumentRef {
  documentId: string;
  documentNumber: string;
  docType: DocumentType;
  siteName: string;
  issueDate: string;
  totalNet: number | null;
  totalGross: number | null;
  signed: boolean;
  notRequired?: boolean;
  signedBy?: string | null;
  linkedByName: string;
  linkedAtIso: string;
  note?: string;
}

export type PackageSignatureVerdict =
  | 'OK'
  | 'PARTIAL'
  | 'MISSING'
  | 'PENDING_REVIEW'
  | 'NOT_REQUIRED'
  | 'NEEDS_DECISION';

export interface PackageSignatureSummary {
  verdict: PackageSignatureVerdict;
  label: string;
  detailReason: string;
  wzSignedCount: number;
  wzTotalCount: number;
  unsignedDocs: Array<{ id: string; number: string; docType: DocumentType }>;
  signers: string[];
  fvStatus: DocumentApprovalStatus | 'BRAK';
  fvDecidedBy?: string | null;
  fvNotRequiredReason?: string | null;
  linkedSupportingDocs: LinkedSupportingDocumentRef[];
  sumaFakturBrutto: number | null;
}

export interface DirectorStandaloneInvoiceRecord {
  id: string;
  documentId: string;
  invoiceNumber: string;
  issueDate: string;
  monthKey: string;
  siteName: string;
  supplierName: string;
  supplierNip: string;
  totalNet: number;
  totalGross: number;
  signed: boolean;
  signedBy?: string | null;
  docType: DocumentType;
  lines: DirectorStandaloneInvoiceLine[];
  korektyDyrektora?: Record<string, DirectorLineOverride>;
  historiaKorektDyrektora?: DirectorEditHistoryEntry[];
  obiegPodpisow?: DocumentApprovalWorkflow;
  podpisy?: PackageSignatureSummary;
}

export interface SettlementReportRecord {
  id: string;
  formatVersion: 'QDLATY_SETTLEMENT_REPORT_V1';
  createdAtIso: string;
  updatedAtIso: string;
  meta: {
    runId: string;
    monthKey?: string;
    siteName: string;
    supplierNip: string;
    supplierName: string;
    schemaId: string;
    schemaVersion: number;
    schemaName: string;
    executorModel: string;
    invoiceIds: string[];
    invoiceNumbers: string[];
    wzIdsMatched: string[];
    wzNumbersMatched: string[];
    wzIdsUnmatched: string[];
    wzNumbersUnmatched: string[];
    siteBatchId?: string;
    contextDocIdsMatched?: string[];
  };
  kategoryzacja: {
    statusOgolny: 'GOTOWE' | 'CZESCIOWE' | 'ALERTY';
    liczbaFaktur: number;
    liczbaWzSparowanych: number;
    liczbaWzNiepolaczonych: number;
    liczbaPozycjiFv: number;
    liczbaPozycjiSparowanych: number;
    liczbaPozycjiZRabatem: number;
    liczbaProblemow: number;
    liczbaResztekWz: number;
    kategorieMaterialow: Array<{
      kategoria: string;
      sumaNetto: number;
      liczbaPozycji: number;
    }>;
  };
  schematMatematyczny: {
    schema: SettlementSchema;
    funkcjeMatematyczne: Array<{
      code: string;
      formula: string;
      label: string;
    }>;
  };
  bilans: {
    sumaFakturNetto: number;
    sumaSparowanychWzNetto: number;
    zaoszczedzonyRabatNetto: number;
    sredniRabatProcent: number | null;
    roznicaNetto: number;
  };
  powiazaniaPozycji: SettlementLineMatch[];
  pozostaleNiepolaczone: {
    brakujaceWzDokumenty: SettlementMissingWzAlert[];
    pozycjeFvBezWz: SettlementLineMatch[];
    pozostalePozycjeWz: SettlementOpenWzRemainder[];
    caleNiepolaczoneWz: SettlementUnmatchedWzSummary[];
  };
  ocenaAi: {
    podsumowaniePl: string;
    czyCzegosBrakuje: boolean;
    wnioskiPl: string[];
    rekomendacjaPl: string;
  };
  sladWykonania: SettlementTraceStep[];
  wyjasnieniaAudytuAi?: SettlementAuditExplanation[];
  postepUmow?: ContractStageProgress[];
  przypomnieniaProtokolow?: SettlementMissingWzAlert[];
  uwagiKontraktoweIHistoryczne?: SettlementOperationalWarning[];
  korektyDyrektora?: Record<string, DirectorLineOverride>;
  historiaKorektDyrektora?: DirectorEditHistoryEntry[];
  obiegAkceptacji: {
    etap: SettlementApprovalStage;
    pieczatki: SettlementVirtualStamp[];
    routing?: SettlementRoutingInfo;
  };
  podpisy?: PackageSignatureSummary;
  biuroPrzekazalo?: {
    osoba: string;
    czasIso: string;
    komentarz?: string;
  } | null;
}

// ============================================================================
// SCHEMATY RAPORTÓW ZARZĄDCZYCH I AGENT RAPORTOWIEC (AI + POBIERACZ)
// ============================================================================

export type ReportBlockType =
  | 'KPI_GRID'
  | 'NARRATIVE'
  | 'BAR_CHART'
  | 'PIE_CHART'
  | 'DATA_TABLE'
  | 'CHECKLIST_AUDIT'
  | 'CALLOUT_ALERT';

export type ReportRequirementKind =
  | 'CHECK_SIGNATURES'
  | 'COST_BY_SUPPLIER'
  | 'COST_BY_MATERIAL'
  | 'COST_BY_SITE'
  | 'DISCOUNTS_AND_ALERTS'
  | 'RETRIEVER_KEYWORD_CHECK'
  | 'SITE_EXPENSES_CHECK'
  | 'CUSTOM_ANALYSIS';

export type ReportDataScope =
  | 'CURRENT_SETTLEMENT'
  | 'MONTH_ALL_DOCS'
  | 'SITE_FULL_HISTORY';

export type ReportPreferredVisual =
  | 'AUTO'
  | 'BAR_CHART'
  | 'PIE_CHART'
  | 'DATA_TABLE'
  | 'CHECKLIST_AUDIT';

export interface ExecutiveReportRequirement {
  id: string;
  title: string;
  kind: ReportRequirementKind;
  preferredVisual: ReportPreferredVisual;
  dataScope?: ReportDataScope;
  includeSiteExpenses?: boolean;
  keywords?: string[];
  instructions?: string;
}

export interface ExecutiveReportSchema {
  id: string;
  ownerUid: string;
  ownerName: string;
  name: string;
  description?: string;
  scope: 'ALL_SITES' | 'SELECTED_SITES';
  siteNames: string[];
  isDefault: boolean;
  tone: 'CONCISE' | 'DETAILED';
  requirements: ExecutiveReportRequirement[];
  createdAtIso: string;
  updatedAtIso: string;
  createdByModel?: string;
}

export interface ExecutiveReportKpiItem {
  label: string;
  value: string;
  sublabel?: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'rose' | 'indigo';
}

export interface ExecutiveReportChartPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  secondaryLabel?: string;
}

export interface ExecutiveReportTableColumn {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
}

export interface ExecutiveReportChecklistItem {
  label: string;
  status: 'PASS' | 'WARN' | 'FAIL' | 'INFO';
  detail: string;
  evidenceDocs?: string[];
}

export type ExecutiveReportBlock =
  | {
      id: string;
      type: 'KPI_GRID';
      title?: string;
      items: ExecutiveReportKpiItem[];
    }
  | {
      id: string;
      type: 'NARRATIVE';
      title: string;
      summary: string;
      bullets?: string[];
      recommendation?: string;
    }
  | {
      id: string;
      type: 'BAR_CHART' | 'PIE_CHART';
      title: string;
      subtitle?: string;
      valueUnit?: string;
      data: ExecutiveReportChartPoint[];
    }
  | {
      id: string;
      type: 'DATA_TABLE';
      title: string;
      subtitle?: string;
      columns: ExecutiveReportTableColumn[];
      rows: Array<Record<string, string | number | null>>;
    }
  | {
      id: string;
      type: 'CHECKLIST_AUDIT';
      title: string;
      items: ExecutiveReportChecklistItem[];
    }
  | {
      id: string;
      type: 'CALLOUT_ALERT';
      title: string;
      severity: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS';
      message: string;
      evidenceDocs?: string[];
    };

export interface ReportAgentToolTrace {
  tool:
    | 'BRAIN_PLANNER'
    | 'READ_SITE_DOSSIER'
    | 'READ_CONTRACTS_AND_AUDITS'
    | 'AUDIT_SIGNATURES'
    | 'AUDIT_SITE_RULES'
    | 'P2P_KPIS'
    | 'AGGREGATE_COSTS'
    | 'WORKFLOW_TELEMETRY'
    | 'HISTORICAL_BENCHMARK'
    | 'RETRIEVE_SITE_DOCS'
    | 'CHECK_SITE_EXPENSES'
    | 'COMPOSE_REPORT';
  title: string;
  detail: string;
  matchedCount?: number;
  durationMs: number;
  status: 'OK' | 'WARN' | 'ERROR';
}

export type ExecutiveReportChatAction =
  | {
      type: 'OPEN_PAIRING';
      label: string;
      settlementReportId: string;
      invoiceId?: string;
      wzId?: string;
      lineId?: string;
      subtitle?: string;
    }
  | {
      type: 'OPEN_DOCUMENT';
      label: string;
      documentId: string;
      documentNumber?: string;
      highlightLp?: number;
      subtitle?: string;
    }
  | {
      type: 'OPEN_CONTRACT';
      label: string;
      contextDocumentId: string;
      contractNumber?: string;
      storagePath?: string;
      subtitle?: string;
    };

export interface ExecutiveReportChatDocumentItem {
  documentId: string;
  docType: string;
  documentNumber: string;
  supplierName: string;
  issueDate: string;
  totalNet: number | null;
  signed: boolean;
  signedLabel: string;
  settlementReportId?: string;
  isContextDoc?: boolean;
  storagePath?: string;
}

export interface ExecutiveReportChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAtIso: string;
  authorName?: string;
  actions?: ExecutiveReportChatAction[];
  documentsList?: ExecutiveReportChatDocumentItem[];
  suggestedBlock?: ExecutiveReportBlock | null;
  addedBlockId?: string | null;
  dataSourcesUsed?: string[];
}

export interface GeneratedExecutiveReport {
  id: string;
  generatedAtIso: string;
  generatedByUid?: string;
  generatedByName?: string;
  modelUsed: string;
  title: string;
  subtitle?: string;
  monthKey?: string;
  siteNames: string[];
  reportIds: string[];
  schemaId?: string | null;
  schemaName?: string | null;
  adHocPrompt?: string | null;
  blocks: ExecutiveReportBlock[];
  agentTrace: ReportAgentToolTrace[];
  chatHistory?: ExecutiveReportChatMessage[];
}

// ============================================================================
// ŻYWA TECZKA JSON BUDOWY (`site_dossiers`) + REJESTR TAKSONOMII (`site_dossier_taxonomy`)
// ============================================================================

export interface SiteDossierTaxonomyEntry {
  key: string; // kanoniczny klucz snake_case, np. "material_checks"
  label: string; // nazwa czytelna po polsku, np. "Kontrole i zapytania materiałowe"
  description: string;
  aliases: string[]; // znormalizowane synonimy kierujące do tego samego klucza
  isSystemDefault?: boolean;
  createdAtIso: string;
  createdBy?: string;
}

export interface SiteDossierCustomEntry {
  id: string;
  createdAtIso: string;
  source: 'AI_REPORT' | 'USER_MANUAL' | 'SYSTEM_AUDIT';
  title: string;
  summary: string;
  monthKey?: string;
  evidenceDocs?: string[];
  valueNumber?: number | null;
  createdBy?: string;
  klasyfikacjaBramkarza?: DocumentGatekeeperClassification;
  extractedFields?: Record<string, string | number | null>;
}

export interface SiteDossierCustomSection {
  taxonomyKey: string;
  label: string;
  updatedAtIso: string;
  entries: SiteDossierCustomEntry[];
}

export interface SiteDossierMonthEntry {
  monthKey: string;
  sumaFakturNetto: number;
  sumaSparowanychWzNetto: number;
  zaoszczedzonyRabatNetto: number;
  liczbaRozliczen: number;
  liczbaAlertow: number;
  etapAkceptacji: SettlementApprovalStage | 'BRAK';
  settlementReportIds: string[];
  podpisaneFaktury: number;
  wszystkieFaktury: number;
  pieczatki: Array<{ rola: string; osoba: string; decyzja: string; czasIso: string }>;
}

export interface SiteDossierSupplierEntry {
  supplierNip: string;
  supplierName: string;
  sumaFakturNetto: number;
  zaoszczedzonyRabatNetto: number;
  liczbaRozliczen: number;
  liczbaFaktur: number;
  ostatniZakupDate?: string;
}

export interface SiteDossierMaterialIndexEntry {
  normalizedName: string;
  productName: string;
  totalQuantity: number;
  unit: string;
  totalNet: number;
  occurrences: number;
  suppliers: string[];
  lastDate?: string;
  lastDocumentNumber?: string;
}

export interface SiteDossierAiInsightEntry {
  reportId: string;
  generatedAtIso: string;
  monthKey?: string;
  title: string;
  adHocPrompt?: string | null;
  summary: string;
  recommendation?: string;
  modelUsed: string;
}

export type SiteKnowledgeEventType =
  | 'SITE_GENESIS'
  | 'DOC_ASSIGNED'
  | 'DOC_SIGNED'
  | 'WZ_FV_SETTLED'
  | 'SETTLEMENT_ROUTED'
  | 'SETTLEMENT_STAMPED'
  | 'AI_REPORT_GENERATED'
  | 'CUSTOM_ENTRY_ADDED'
  | 'SITE_EXPENSE_RECORDED'
  | 'DOC_SITE_REASSIGNED'
  | 'DOSSIER_REBUILT';

export interface SiteKnowledgeBlock {
  seq: number;
  timestampIso: string;
  monthKey: string;
  eventType: SiteKnowledgeEventType;
  actor: string;
  summaryPl: string;
  refs: {
    documentIds?: string[];
    documentNumbers?: string[];
    settlementReportId?: string;
    aiReportId?: string;
    taxonomyKey?: string;
  };
  payload: Record<string, unknown>;
  prevHash: string;
  blockHash: string;
}

export interface SiteDossierDocumentRef {
  documentId: string;
  docType: DocumentType;
  documentNumber: string;
  issueDate: string;
  monthKey: string;
  supplierName: string;
  supplierNip: string;
  totalNet: number | null;
  totalGross: number | null;
  signed: boolean;
  signedBy: string | null;
  settlementStatus: DocumentSettlementStatus;
  linkedDocNumbers: string[];
}

export interface SiteDossierPairingLink {
  settlementReportId: string;
  createdAtIso: string;
  monthKey: string;
  supplierName: string;
  invoiceNumbers: string[];
  matchedWzNumbers: string[];
  unmatchedWzNumbers: string[];
  sumaFvNetto: number;
  sumaWzNetto: number;
  rabatNetto: number;
  etapAkceptacji: SettlementApprovalStage;
  pieczatki: Array<{ rola: string; osoba: string; decyzja: string; czasIso: string }>;
}

export interface SiteDossierChainHead {
  totalBlocks: number;
  lastSeq: number;
  genesisHash: string;
  lastBlockHash: string;
  chainVerified: boolean;
  ostatnieBloki: SiteKnowledgeBlock[];
}

export interface SiteDossierContractSummary {
  documentId: string;
  typ: string;
  numer: string;
  dataWystawienia: string;
  okresOd?: string;
  okresDo?: string;
  dostawcaNazwa: string;
  dostawcaNip: string;
  modelRozliczenia: string;
  limitKwotyNetto: number | null;
  terminPlatnosciDni: number | null;
  kaucjaGwarancyjna: string | null;
  gwarancjaMiesiace?: number | null;
  karaDziennaProcent?: number | null;
  karaMaksymalnaProcent?: number | null;
  protocolPolicy: 'REQUIRED' | 'WARN' | 'NONE';
  audytMatematycznyStatus: string;
  wymaganeDokumentyPrzedFaktura: string[];
  zobowiazaniaIAlertyDlaRozliczenia: string[];
  liczbaPozycji: number;
  niewypelnionePolaCount: number;
  streszczeniePl: string;
  storagePath?: string;
}

export interface SiteDossierAuditsSummary {
  postepUmow: ContractStageProgress[];
  liczbaPrzypomnienProtokolow: number;
  przypomnieniaProtokolow: Array<{
    settlementReportId: string;
    monthKey: string;
    supplierName: string;
    title: string;
    invoiceNumber?: string;
  }>;
  liczbaUwagKontraktowychIHistorycznych: number;
  uwagiKontraktoweIHistoryczne: Array<{
    settlementReportId: string;
    monthKey: string;
    supplierName: string;
    kind: SettlementOperationalWarning['kind'];
    severity: SettlementOperationalWarning['severity'];
    titlePl: string;
    detailPl: string;
    invoiceNumber?: string;
    contractNumber?: string;
  }>;
  akceptacjeMatematyczneBiura: Array<{
    documentId: string;
    documentNumber: string;
    supplierName: string;
    osoba: string;
    rola?: string;
    czasIso: string;
    notatka?: string;
  }>;
}

export interface SiteDossierRecord {
  id: string;
  formatVersion: 'QDLATY_SITE_DOSSIER_V1';
  meta: {
    siteId?: string;
    siteName: string;
    aliases: string[];
    managerName?: string;
    firstActivityDate?: string;
    lastActivityDate?: string;
    updatedAtIso: string;
  };
  bilansCalkowity: {
    sumaFakturNetto: number;
    sumaSparowanychWzNetto: number;
    zaoszczedzonyRabatNetto: number;
    sredniRabatProcent: number | null;
    sumaDrobnychWydatkow: number;
    liczbaRozliczen: number;
    liczbaFaktur: number;
    liczbaWz: number;
    otwarteAlerty: number;
    procentPodpisanychFaktur: number;
  };
  miesiace: Record<string, SiteDossierMonthEntry>;
  dostawcy: SiteDossierSupplierEntry[];
  kategorieMaterialow: Array<{
    kategoria: string;
    sumaNetto: number;
    liczbaPozycji: number;
    udzialProcent: number;
  }>;
  indeksMaterialow: SiteDossierMaterialIndexEntry[];
  stanPodpisowIObiegu: {
    podpisaneFaktury: number;
    niepodpisaneFaktury: number;
    unsignedDocNumbers: string[];
    lastAuditIso: string;
  };
  wiedzaZRaportowAi: SiteDossierAiInsightEntry[];
  sekcjeDodatkowe: Record<string, SiteDossierCustomSection>;
  rejestrDokumentow?: SiteDossierDocumentRef[];
  grafParowan?: SiteDossierPairingLink[];
  lancuchWiedzy?: SiteDossierChainHead;
  umowyIProtokoly?: SiteDossierContractSummary[];
  podsumowanieAudytowIRozliczen?: SiteDossierAuditsSummary;
  korektyDyrektora?: {
    przeniesieniaWychodzaceNetto: number;
    przeniesieniaPrzychodzaceNetto: number;
    bilansPoKorektachNetto: number;
    liczbaPozycjiSkorygowanych: number;
    podzialyWirtualne: Array<{
      sourceSite: string;
      targetSite: string;
      productName: string;
      invoiceNumber: string;
      amountNet: number;
      note?: string;
    }>;
  };
}

// ============================================================================
// PULPIT MESSENGER PESAM (`os_messenger_messages`) — KOMUNIKATOR + PUSH + GŁOS
// ============================================================================

export type OsMessengerMessageKind =
  | 'TEXT'
  | 'SIGN_REMINDER'
  | 'DOC_QUESTION'
  | 'VOICE_NOTE'
  | 'SYSTEM_ACTION';

export type OsMessengerCategory =
  | 'MISSING_SIGNATURE'
  | 'MISSING_SCAN'
  | 'QTY_ITEMS_CHECK'
  | 'PRICE_DISCOUNT_CHECK'
  | 'SITE_ASSIGNMENT'
  | 'GENERAL_NOTE';

export interface DocumentMessengerNote {
  id: string;
  createdAtIso: string;
  from: string;
  to: string;
  kind: OsMessengerMessageKind;
  category?: OsMessengerCategory;
  categories?: OsMessengerCategory[];
  text: string;
  transcribedFromVoice?: boolean;
}

export interface OsMessengerContact {
  uid: string;
  displayName: string;
  email: string;
  roleName: string;
  operatorRole: OperatorRole;
  hasMobileApp: boolean;
  fcmTokenCount: number;
  deviceModel?: string;
  managedSiteIds?: string[];
  unreadCount: number;
  lastMessageAtIso?: string;
  lastMessagePreview?: string;
}

export interface OsMessengerMessage {
  id: string;
  threadId: string;
  broadcastGroupId?: string;
  participantUids?: string[];
  senderUid: string;
  senderName: string;
  senderRole: string;
  recipientUid: string;
  recipientName: string;
  recipientNames?: string[];
  recipientRole: string;
  kind: OsMessengerMessageKind;
  category?: OsMessengerCategory;
  categories?: OsMessengerCategory[];
  text: string;
  transcribedFromVoice?: boolean;
  context?: {
    siteName?: string;
    documentId?: string;
    documentNumber?: string;
    documentType?: string;
    settlementReportId?: string;
    settlementLineId?: string;
    lineQuestionId?: string;
    productName?: string;
    duplicateConflictKey?: string;
    siteAliasProposal?: {
      proposalKey: string;
      targetSiteId: string;
      targetSiteName: string;
      proposedAlias: string;
      aiSuggestedSiteId?: string;
      aiSuggestedSiteName?: string;
    };
  };
  replyToMessageId?: string;
  pushDelivery?: {
    requested: boolean;
    attemptedTokens: number;
    sentCount: number;
    failedCount: number;
    error?: string;
  };
  knowledgeLink?: {
    linkedToDocJson: boolean;
    linkedToSiteChain: boolean;
    taxonomyKey?: string;
    blockSeq?: number;
  };
  readAtIso?: string | null;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedAction?: 'SIGNED' | 'DISPUTED' | 'REPLIED';
  resolvedAtIso?: string;
  createdAtIso: string;
}



