// src/lib/fintable/directorMacroSchema.ts
//
// Schematy Zod v4 do walidacji receptur makr Dyrekcji, własnych kolumn oraz odpowiedzi Asystenta AI.

import { z } from 'zod';
import { validateSafeExpression } from './safeExpressionEvaluator';

export const DirectorFilterOperatorSchema = z.enum([
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'not_contains',
  'is_empty',
  'is_not_empty',
  'in',
]);

export const DirectorHighlightColorSchema = z.enum(['amber', 'rose', 'emerald', 'indigo']);

export const DirectorCustomColumnTypeSchema = z.enum([
  'text',
  'number',
  'currency',
  'select',
  'boolean',
  'date',
]);

export const DirectorCustomColumnKeySchema = z
  .string()
  .trim()
  .min(2)
  .max(48)
  .regex(/^[a-z][a-z0-9_]*$/, 'Klucz kolumny musi być w formacie snake_case (małe litery, cyfry, _).');

export const DirectorCustomColumnDefSchema = z.object({
  key: DirectorCustomColumnKeySchema,
  label: z.string().trim().min(2).max(80),
  type: DirectorCustomColumnTypeSchema,
  options: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  defaultVisible: z.boolean().default(true),
  visibility: z.enum(['SHARED_MANAGEMENT', 'PRIVATE']).default('SHARED_MANAGEMENT'),
  syncToSiteDossier: z.boolean().default(false),
  dossierTaxonomyKey: z.string().trim().max(64).optional(),
  createdByUid: z.string().trim().max(120).optional(),
  createdBy: z.string().trim().max(120).default('Dyrektor'),
  createdAtIso: z.string().trim().max(64).optional(),
});

export const DirectorFilterStepSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal('filter'),
  label: z.string().trim().max(120).optional(),
  field: z.string().trim().min(1).max(80),
  operator: DirectorFilterOperatorSchema,
  value: z
    .union([z.string(), z.number(), z.boolean(), z.array(z.string())])
    .optional(),
});

export const DirectorComputedColumnStepSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal('computed_column'),
  columnKey: z
    .string()
    .trim()
    .min(2)
    .max(48)
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'columnKey może zawierać tylko litery, cyfry i _.'),
  label: z.string().trim().min(1).max(80),
  format: z.enum(['currency', 'number', 'percent', 'text', 'boolean']).default('number'),
  expression: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .superRefine((expr, ctx) => {
      const check = validateSafeExpression(expr);
      if (check.ok === false) {
        ctx.addIssue({
          code: 'custom',
          message: `Niebezpieczne lub błędne wyrażenie: ${check.error}`,
        });
      }
    }),
});

export const DirectorGroupByStepSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal('group_by'),
  groupFields: z.array(z.string().trim().min(1).max(80)).min(1).max(4),
  aggregations: z
    .array(
      z.object({
        field: z.string().trim().min(1).max(80),
        op: z.enum(['sum', 'avg', 'min', 'max', 'count']),
        as: z.string().trim().min(1).max(48),
        label: z.string().trim().min(1).max(80),
        format: z.enum(['currency', 'number', 'percent']).optional(),
      })
    )
    .min(1)
    .max(12),
});

export const DirectorSortStepSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal('sort'),
  field: z.string().trim().min(1).max(80),
  direction: z.enum(['asc', 'desc']).default('asc'),
});

export const DirectorHighlightStepSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal('highlight'),
  label: z.string().trim().max(120).optional(),
  field: z.string().trim().min(1).max(80),
  operator: z.enum(['gt', 'gte', 'lt', 'lte', 'eq', 'contains']),
  value: z.union([z.string(), z.number()]),
  color: DirectorHighlightColorSchema.default('amber'),
});

export const DirectorSelectColumnsStepSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.literal('select_columns'),
  visibleColumns: z.array(z.string().trim().min(1).max(80)).min(1).max(40),
});

export const DirectorMacroStepSchema = z.discriminatedUnion('type', [
  DirectorFilterStepSchema,
  DirectorComputedColumnStepSchema,
  DirectorGroupByStepSchema,
  DirectorSortStepSchema,
  DirectorHighlightStepSchema,
  DirectorSelectColumnsStepSchema,
]);

export const DirectorMacroRecordSchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(2).max(100),
  tabGroup: z.string().trim().max(80).optional(),
  subGroup: z.string().trim().max(80).optional(),
  description: z.string().trim().max(400).default(''),
  pinned: z.boolean().default(true),
  pinOrder: z.number().int().min(0).max(999).default(0),
  visibility: z.enum(['SHARED_MANAGEMENT', 'PRIVATE']).default('SHARED_MANAGEMENT'),
  defaultScope: z.enum(['SINGLE_REPORT', 'SITE_MONTH', 'ALL_REPORTS']).optional(),
  steps: z.array(DirectorMacroStepSchema).max(20),
  createdByUid: z.string().trim().min(1).max(120),
  createdByName: z.string().trim().min(1).max(120),
  createdAtIso: z.string().trim().max(64),
  updatedAtIso: z.string().trim().max(64),
  version: z.number().int().min(1).default(1),
});

export const MacroAssistantSuggestedColumnSchema = z.object({
  key: DirectorCustomColumnKeySchema,
  label: z.string().trim().min(2).max(80),
  type: DirectorCustomColumnTypeSchema,
  options: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  syncToSiteDossier: z.boolean().default(false),
  dossierTaxonomyKey: z.string().trim().max(64).optional(),
  reasonPl: z.string().trim().max(240).optional(),
});

export const MacroAssistantResponseSchema = z.object({
  macroName: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).default(''),
  explanationPl: z.string().trim().min(2).max(800),
  unsupportedPl: z.string().trim().max(400).optional(),
  steps: z.array(DirectorMacroStepSchema).max(20),
  suggestedNewColumns: z.array(MacroAssistantSuggestedColumnSchema).max(5).optional(),
});

export const VirtualCostSplitEntrySchema = z.object({
  siteName: z.string().trim().min(1).max(140),
  amountNet: z.number().finite().min(0),
  percent: z.number().finite().min(0).max(100).optional(),
  note: z.string().trim().max(300).optional(),
});

export const DirectorSheetPrefsSchema = z.object({
  sheetHeightPx: z.number().finite().min(300).max(1600).optional(),
  sidebarWidthPx: z.number().finite().min(220).max(520).optional(),
  density: z.enum(['compact', 'normal', 'comfortable']).optional(),
  columnWidths: z.record(z.string(), z.number().finite().min(50).max(800)).optional(),
  hiddenColumns: z.array(z.string().trim().max(80)).max(60).optional(),
  columnOrder: z.array(z.string().trim().max(80)).max(60).optional(),
  pinnedColumns: z.array(z.string().trim().max(80)).max(20).optional(),
});
