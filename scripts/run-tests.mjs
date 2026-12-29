// scripts/run-tests.mjs
// Błyskawiczny runner testów regresyjnych Biura i Placu bez zależności od sieci (`npx`).
// Używa lokalnego kompilatora TypeScript (`tsc`) do kompilacji testów do `.tmp-tests` + natywnego `node --test`.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, '.tmp-tests');
fs.rmSync(outDir, { recursive: true, force: true });

const testEntries = [
  'src/lib/shared/date-utils.test.ts',
  'src/lib/plac/ksef-no-paper.test.ts',
  'src/lib/fintable/incomingRouter.test.ts',
  'src/lib/fintable/gatekeeperEngine.test.ts',
  'src/lib/fintable/layoutBlocksExtractor.test.ts',
  'src/lib/fintable/doclingParity.test.ts',
  'src/lib/fintable/categoryCatalog.test.ts',
  'src/lib/fintable/siteMatcher.test.ts',
  'src/lib/fintable/incomingDocumentBuilder.test.ts',
  'src/lib/fintable/documentDeduplication.test.ts',
  'src/lib/fintable/contextDocumentTypes.test.ts',
  'src/lib/fintable/documentDecisions.test.ts',
  'src/lib/fintable/semanticSearchEngine.test.ts',
  'src/lib/fintable/settlementEngine.test.ts',
  'src/lib/fintable/osAccess.test.ts',
  'src/lib/fintable/workspaceFunctions.test.ts',
  'src/lib/fintable/osDesktopEngine.test.ts',
  'src/lib/fintable/documentEnrichmentJs.test.ts',
  'src/lib/fintable/siteAuditSkills.test.ts',
  'src/lib/fintable/pipelineFunctions.test.ts',
  'src/lib/fintable/reportToolsEngine.test.ts',
  'src/lib/fintable/siteDossierEngine.test.ts',
  'src/lib/fintable/siteKnowledgeChain.test.ts',
  'src/lib/fintable/executiveReportPdf.test.ts',
  'src/lib/fintable/messengerHelpers.test.ts',
  'src/lib/fintable/safeExpressionEvaluator.test.ts',
  'src/lib/fintable/directorMacroEngine.test.ts',
  'src/lib/fintable/signatureState.test.ts',
  'src/types/shared/ingestTask.test.ts',
];

const tempTsConfigPath = path.join(root, '.tmp-tsconfig.tests.json');
fs.writeFileSync(
  tempTsConfigPath,
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'commonjs',
        moduleResolution: 'node',
        esModuleInterop: true,
        resolveJsonModule: true,
        skipLibCheck: true,
        strict: false,
        baseUrl: '.',
        paths: { '@/*': ['src/*'] },
        outDir: '.tmp-tests',
        rootDir: 'src',
      },
      include: testEntries,
    },
    null,
    2
  )
);

const tscBin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
const compile = spawnSync(tscBin, ['-p', tempTsConfigPath], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
fs.rmSync(tempTsConfigPath, { force: true });

if (compile.status !== 0) {
  fs.rmSync(outDir, { recursive: true, force: true });
  process.exit(compile.status ?? 1);
}

// Lekki preload rejestrujący alias `@/*` -> `.tmp-tests/*` dla Node CommonJS
const preloadPath = path.join(outDir, '_register-alias.cjs');
fs.writeFileSync(
  preloadPath,
  `const Module = require('module');
const path = require('path');
const origResolve = Module._resolveFilename;
const outRoot = ${JSON.stringify(outDir)};
Module._resolveFilename = function(request, parent, isMain, options) {
  if (typeof request === 'string' && request.startsWith('@/')) {
    request = path.join(outRoot, request.slice(2));
  }
  return origResolve.call(this, request, parent, isMain, options);
};
`
);

const compiledTests = testEntries.map(f => path.join(outDir, f.replace(/^src\//, '').replace(/\.ts$/, '.js')));
const run = spawnSync(process.execPath, ['-r', preloadPath, '--test', ...compiledTests], {
  stdio: 'inherit',
});

fs.rmSync(outDir, { recursive: true, force: true });
process.exit(run.status ?? 1);
