import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { appBuilderPath } from 'app-builder-bin';

const require = createRequire(import.meta.url);

function loadYamlLib() {
  try {
    return require('js-yaml');
  } catch {
    const appBuilderLibPkg = require.resolve('app-builder-lib/package.json');
    const appBuilderRequire = createRequire(appBuilderLibPkg);
    return appBuilderRequire('js-yaml');
  }
}

function computeFileSha512(filePath) {
  const hash = crypto.createHash('sha512');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('base64');
}

function findPrimaryInstaller(outDir, manifest) {
  if (manifest?.path) {
    const candidate = path.join(outDir, path.basename(manifest.path));
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  const exeFiles = fs
    .readdirSync(outDir)
    .filter((name) => name.toLowerCase().endsWith('.exe') && !name.includes('__uninstaller'))
    .sort();
  if (exeFiles.length === 0) {
    throw new Error(`No Windows installer .exe found in ${outDir}`);
  }
  return path.join(outDir, exeFiles[0]);
}

function updateManifestForSignedInstaller(outDir) {
  const resolvedOutDir = path.resolve(outDir);
  const manifestPath = path.join(resolvedOutDir, 'latest.yml');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`latest.yml not found in ${resolvedOutDir}`);
  }

  const yaml = loadYamlLib();
  const manifest = yaml.load(fs.readFileSync(manifestPath, 'utf8'));
  const exePath = findPrimaryInstaller(resolvedOutDir, manifest);
  const exeName = path.basename(exePath);
  const blockmapPath = `${exePath}.blockmap`;

  const rawBlockmapResult = execFileSync(appBuilderPath, [
    'blockmap',
    '--input',
    exePath,
    '--output',
    blockmapPath,
  ], { encoding: 'utf8' });

  let blockmapInfo = {};
  try {
    blockmapInfo = JSON.parse(rawBlockmapResult.trim());
  } catch {
    blockmapInfo = {};
  }

  const size = Number.isFinite(blockmapInfo.size) ? blockmapInfo.size : fs.statSync(exePath).size;
  const sha512 = typeof blockmapInfo.sha512 === 'string' && blockmapInfo.sha512
    ? blockmapInfo.sha512
    : computeFileSha512(exePath);

  if (Array.isArray(manifest.files)) {
    const entry = manifest.files.find((f) => path.basename(f?.url || '') === exeName) || manifest.files[0];
    if (entry) {
      entry.url = exeName;
      entry.sha512 = sha512;
      entry.size = size;
    }
  }

  manifest.path = exeName;
  manifest.sha512 = sha512;
  manifest.releaseDate = new Date().toISOString();

  fs.writeFileSync(manifestPath, yaml.dump(manifest, { lineWidth: -1 }), 'utf8');
  console.log(`[MANIFEST] Updated ${exeName}.blockmap & latest.yml (size=${size}, sha512=${sha512})`);
}

const targetDir = process.argv[2] || 'release-win';
updateManifestForSignedInstaller(targetDir);
