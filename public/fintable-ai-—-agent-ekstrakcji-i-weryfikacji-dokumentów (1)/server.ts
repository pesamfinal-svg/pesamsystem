import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { verifyDocumentMath } from './src/lib/mathEngine';
import { synthesizeContractorTemplate } from './src/lib/templateSynthesizer';
import type {
  BoundingBox,
  ConstructionSite,
  ContractorTemplate,
  CustomMetadataRule,
  ExtractedFinancialDocument,
  OperatorProfile,
  OperatorRole,
  ProductCategoryMemoryEntry,
  VisualSchemaCandidate,
} from './src/lib/types';
import {
  buildWorkspaceFunctionFromPrompt,
  classifyLineItemsThreeLayer,
  compileSitePurchaseRuleFromNaturalText,
  compileVisualBookmarkFromText,
  matchTextToSitesWithEmbeddings,
  rankContractorTemplatesByEmbedding,
  runAiMagnifierAgent,
  runFinancialDocumentAgent,
  runModalLoupeDecisionAndInspect,
} from './src/server/agentEngine';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') });
  });

  // Run multi-skill AI agent on an uploaded image or local sample asset
  app.post('/api/agent/analyze', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType,
        localAssetPath,
        knownTemplates,
        constructionSites,
        strategy,
        uploadedBy,
        productCategoryMemory,
      } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        localAssetPath?: string;
        knownTemplates?: ContractorTemplate[];
        constructionSites?: ConstructionSite[];
        strategy?: 'economical' | 'precise';
        uploadedBy?: OperatorProfile;
        productCategoryMemory?: ProductCategoryMemoryEntry[];
      };

      const result = await runFinancialDocumentAgent({
        imageBase64,
        mimeType,
        localAssetPath,
        knownTemplates: Array.isArray(knownTemplates) ? knownTemplates : [],
        constructionSites: Array.isArray(constructionSites) ? constructionSites : [],
        strategy,
        uploadedBy,
        productCategoryMemory: Array.isArray(productCategoryMemory) ? productCategoryMemory : [],
      });

      res.json(result);
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : 'Błąd wykonania agenta AI.';
      console.error('[/api/agent/analyze] Error:', rawMessage);
      const friendlyMessage =
        rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
          ? 'Usługa modelu AI jest chwilowo przeciążona (503). Spróbuj ponownie za kilka sekund.'
          : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
            ? 'Przekroczono limit zapytań API Gemini (429). Spróbuj ponownie za chwilę lub sprawdź klucz w Settings > Secrets.'
            : rawMessage;
      res.status(500).json({ error: friendlyMessage });
    }
  });

  // Streaming NDJSON version of /api/agent/analyze emitting live module-by-module progress events
  app.post('/api/agent/analyze-stream', async (req, res) => {
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    try {
      const {
        imageBase64,
        mimeType,
        localAssetPath,
        knownTemplates,
        constructionSites,
        strategy,
        uploadedBy,
        productCategoryMemory,
      } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        localAssetPath?: string;
        knownTemplates?: ContractorTemplate[];
        constructionSites?: ConstructionSite[];
        strategy?: 'economical' | 'precise';
        uploadedBy?: OperatorProfile;
        productCategoryMemory?: ProductCategoryMemoryEntry[];
      };

      const result = await runFinancialDocumentAgent({
        imageBase64,
        mimeType,
        localAssetPath,
        knownTemplates: Array.isArray(knownTemplates) ? knownTemplates : [],
        constructionSites: Array.isArray(constructionSites) ? constructionSites : [],
        strategy,
        uploadedBy,
        productCategoryMemory: Array.isArray(productCategoryMemory) ? productCategoryMemory : [],
        onProgress: (progressEvent) => {
          writeEvent(progressEvent);
        },
      });

      writeEvent({ type: 'result', data: result });
      res.end();
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : 'Błąd wykonania agenta AI.';
      console.error('[/api/agent/analyze-stream] Error:', rawMessage);
      const friendlyMessage =
        rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
          ? 'Usługa modelu AI jest chwilowo przeciążona (503). Spróbuj ponownie za kilka sekund.'
          : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
            ? 'Przekroczono limit zapytań API Gemini (429). Spróbuj ponownie za chwilę lub sprawdź klucz w Settings > Secrets.'
            : rawMessage;
      writeEvent({ type: 'error', error: friendlyMessage });
      res.end();
    }
  });

  // Lupa AI: fresh-head targeted visual inspection & optional Google Search ERP/accounting forensics
  app.post('/api/agent/magnifier', async (req, res) => {
    try {
      const { imageBase64, mimeType, query, useWebSearch, documentContext } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        query?: string;
        useWebSearch?: boolean;
        documentContext?: {
          documentNumber?: string;
          documentType?: string;
          sellerName?: string;
          sellerNip?: string;
          existingFieldKeys?: string[];
        };
      };
      if (!imageBase64 || !query) {
        res.status(400).json({ error: 'Wymagane pola: imageBase64 oraz query.' });
        return;
      }
      const result = await runAiMagnifierAgent({
        imageBase64,
        mimeType: mimeType || 'image/png',
        query,
        useWebSearch: Boolean(useWebSearch),
        documentContext,
      });
      res.json(result);
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : 'Błąd wykonania Lupy AI.';
      console.error('[/api/agent/magnifier] Error:', rawMessage);
      const friendlyMessage =
        rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
          ? 'Usługa modelu AI jest chwilowo przeciążona (503). Spróbuj ponownie za chwilę.'
          : rawMessage;
      res.status(500).json({ error: friendlyMessage });
    }
  });

  // Deterministic math verification & contractor template synthesis (zero LLM cost)
  app.post('/api/math/verify', (req, res) => {
    try {
      const { document, existingTemplate } = req.body as {
        document: ExtractedFinancialDocument;
        existingTemplate?: ContractorTemplate | null;
      };
      if (!document) {
        res.status(400).json({ error: 'Brak obiektu dokumentu do weryfikacji.' });
        return;
      }
      const mathReport = verifyDocumentMath(document);
      const generatedTemplate = synthesizeContractorTemplate(document, existingTemplate);
      res.json({ mathReport, generatedTemplate });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Błąd weryfikacji matematycznej.';
      res.status(500).json({ error: message });
    }
  });

  // Semantic contractor template matching using gemini-embedding-2
  app.post('/api/templates/match-embedding', async (req, res) => {
    try {
      const { headersText, templates } = req.body as {
        headersText: string;
        templates: ContractorTemplate[];
      };
      if (!headersText || !Array.isArray(templates)) {
        res.status(400).json({ error: 'Wymagane pola: headersText oraz templates.' });
        return;
      }
      const ranked = await rankContractorTemplatesByEmbedding(headersText, templates);
      res.json({ ranked });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Błąd dopasowania embeddingów.';
      res.status(500).json({ error: message });
    }
  });

  // Semantic construction site matching using gemini-embedding-2
  app.post('/api/sites/match', async (req, res) => {
    try {
      const {
        rawText,
        sourceLabel,
        bbox,
        ruleKey,
        suggestedRule,
        constructionSites,
        aiLooksLikeSiteClue,
      } = req.body as {
        rawText?: string;
        sourceLabel?: string;
        bbox?: BoundingBox;
        ruleKey?: string;
        suggestedRule?: CustomMetadataRule;
        constructionSites?: ConstructionSite[];
        aiLooksLikeSiteClue?: boolean;
      };
      if (!rawText || !Array.isArray(constructionSites)) {
        res.status(400).json({ error: 'Wymagane pola: rawText oraz constructionSites.' });
        return;
      }
      const match = await matchTextToSitesWithEmbeddings({
        rawText,
        sourceLabel: sourceLabel || 'Komentarz',
        bbox,
        ruleKey,
        suggestedRule,
        sites: constructionSites,
        aiLooksLikeSiteClue: Boolean(aiLooksLikeSiteClue),
      });
      res.json({ match });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Błąd dopasowania budowy przez embeddingi.';
      res.status(500).json({ error: message });
    }
  });

  // 3-layer construction category classification for batch/legacy items
  app.post('/api/categories/classify', async (req, res) => {
    try {
      const { items, supplierNip, productCategoryMemory } = req.body as {
        items?: { id: string; productName: string; code?: string; unit?: string }[];
        supplierNip?: string;
        productCategoryMemory?: ProductCategoryMemoryEntry[];
      };
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Wymagana niepusta tablica items do klasyfikacji.' });
        return;
      }
      const assignments = await classifyLineItemsThreeLayer({
        items: items.slice(0, 120),
        supplierNip,
        memory: Array.isArray(productCategoryMemory) ? productCategoryMemory : [],
      });
      res.json({ assignments });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Błąd klasyfikacji pozycji do drzewa 16+2.';
      res.status(500).json({ error: message });
    }
  });

  // Compile natural-language boss purchase rule for a construction site (one-time AI -> 0-AI runtime checks)
  app.post('/api/sites/compile-rule', async (req, res) => {
    try {
      const { naturalText } = req.body as { naturalText?: string };
      if (!naturalText || !naturalText.trim()) {
        res.status(400).json({ error: 'Wpisz treść zasady zakupowej.' });
        return;
      }
      const compiled = await compileSitePurchaseRuleFromNaturalText(naturalText);
      res.json({ compiled });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Błąd kompilacji zasady zakupowej przez AI.';
      res.status(500).json({ error: message });
    }
  });

  // Modal Lupa OS: gemini-decision-1 router (CUT from schema vs gemini-3.5-flash-lite full multi-region scan)
  app.post('/api/loupe/inspect', async (req, res) => {
    try {
      const {
        query,
        imageBase64,
        mimeType,
        candidates,
        forceVisionRescan,
        directCandidateId,
        previousQuery,
        previousRoute,
        documentContext,
      } = req.body as {
        query?: string;
        imageBase64?: string;
        mimeType?: string;
        candidates?: VisualSchemaCandidate[];
        forceVisionRescan?: boolean;
        directCandidateId?: string;
        previousQuery?: string;
        previousRoute?: 'CUT_FROM_SCHEMA' | 'VISION_SCAN_FLASH_LITE';
        documentContext?: {
          documentNumber?: string;
          documentType?: string;
          sellerName?: string;
          sellerNip?: string;
        };
      };
      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Wymagane pole: query (polecenie dla Lupy AI).' });
        return;
      }
      const result = await runModalLoupeDecisionAndInspect({
        query,
        imageBase64,
        mimeType,
        candidates: Array.isArray(candidates) ? candidates : [],
        forceVisionRescan: Boolean(forceVisionRescan),
        directCandidateId,
        previousQuery,
        previousRoute,
        documentContext,
      });
      res.json(result);
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : 'Błąd inspekcji w Lupie AI.';
      console.error('[/api/loupe/inspect] Error:', rawMessage);
      const friendlyMessage =
        rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
          ? 'Model AI jest chwilowo przeciążony (503). Spróbuj ponownie za kilka sekund.'
          : rawMessage;
      res.status(500).json({ error: friendlyMessage });
    }
  });

  // Compile natural Polish text into a structured VisualCommandBookmark JSON
  app.post('/api/loupe/compile-bookmark', async (req, res) => {
    try {
      const { naturalText } = req.body as { naturalText?: string };
      if (!naturalText || !naturalText.trim()) {
        res.status(400).json({ error: 'Wpisz opis zakładki funkcji.' });
        return;
      }
      const compiled = await compileVisualBookmarkFromText(naturalText);
      res.json({ compiled });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Błąd kompilacji zakładki funkcji przez AI.';
      res.status(500).json({ error: message });
    }
  });

  // Unified QDŁATY OS Router & Function Builder: reads the OS Capability Manual, reuses existing tools first,
  // asks clarifying questions when visualization format is open, composes JSON UI blocks, or honestly reports gaps.
  app.post('/api/os/build-function', async (req, res) => {
    try {
      const {
        prompt,
        operatorId,
        operatorName,
        operatorRole,
        knownSites,
        knownSuppliers,
        knownEmployees,
        existingFunctions,
        existingVisualBookmarks,
        signaturePolicy,
        preferredViewOverride,
        isClarificationAnswer,
        conversationHistory,
        activeFunction,
      } = req.body as {
        prompt?: string;
        operatorId?: string;
        operatorName?: string;
        operatorRole?: OperatorRole;
        knownSites?: string[];
        knownSuppliers?: string[];
        knownEmployees?: string[];
        existingFunctions?: import('./src/lib/types').WorkspaceFunction[];
        existingVisualBookmarks?: import('./src/lib/types').VisualCommandBookmark[];
        signaturePolicy?: import('./src/lib/types').SignaturePolicyConfig;
        preferredViewOverride?: import('./src/lib/types').WorkspaceFunctionSpec['preferredView'];
        isClarificationAnswer?: boolean;
        conversationHistory?: import('./src/lib/types').OsChatTurn[];
        activeFunction?: import('./src/lib/types').WorkspaceFunction | null;
      };
      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Wpisz polecenie do QDŁATY OS.' });
        return;
      }
      const routerResponse = await buildWorkspaceFunctionFromPrompt({
        prompt,
        operatorId,
        operatorName,
        operatorRole,
        knownSites: Array.isArray(knownSites) ? knownSites : [],
        knownSuppliers: Array.isArray(knownSuppliers) ? knownSuppliers : [],
        knownEmployees: Array.isArray(knownEmployees) ? knownEmployees : [],
        existingFunctions: Array.isArray(existingFunctions) ? existingFunctions : [],
        existingVisualBookmarks: Array.isArray(existingVisualBookmarks)
          ? existingVisualBookmarks
          : [],
        signaturePolicy,
        preferredViewOverride,
        isClarificationAnswer: isClarificationAnswer === true,
        conversationHistory: Array.isArray(conversationHistory) ? conversationHistory : [],
        activeFunction: activeFunction ?? null,
      });
      res.json({
        ...routerResponse,
        // Backwards compatibility field
        fn: routerResponse.fn ?? routerResponse.closestAlternativeFn,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Błąd routera AI QDŁATY OS.';
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FinTable AI server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
