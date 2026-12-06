import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const outDir = path.join(rootDir, '.tmp-test-dist');

if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}

execSync('npx tsc -p tsconfig.test.json', { stdio: 'inherit' });

const loaderCode = `
const Module = require('node:module');
const path = require('node:path');
const outDir = ${JSON.stringify(outDir)};
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const mapped = path.join(outDir, request.slice(2));
    return origResolve.call(this, mapped, parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};
`;

const loaderPath = path.join(outDir, '_alias-loader.cjs');
fs.writeFileSync(loaderPath, loaderCode, 'utf8');

const diagFile = path.join(outDir, 'tests', 'biuro-diagnostic.js');
try {
  execSync(`node --require ${JSON.stringify(loaderPath)} ${JSON.stringify(diagFile)}`, {
    stdio: 'inherit',
  });
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
