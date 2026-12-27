#!/usr/bin/env node
/**
 * OneStorageWiki — Print-First A4 Engineering Handbook PDF Builder
 *
 * Usage:
 *   node handbook/build-pdf.mjs [--partial] [--rasterize <dir>] [--scale <num>] [--out <pdfPath>]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const CHAPTER_FILES = [
  '00-frontmatter.mjs',
  '01-part1-host-compute.mjs',
  '02-part2-pcie-nvme.mjs',
  '03-part3-ocp-sec-oob.mjs',
  '04-part4-soc-ftl-nand-dynamics.mjs',
  '05-appendix-glossary.mjs',
];

const ASSET_MAP = {
  hostBoard: 'public/cad-sprites/host-server-board.png',
  pcieSwitch: 'public/cad-sprites/pcie-fabric-switch.png',
  ssdBoard: 'public/cad-sprites/ssd-controller-soc.png',
  dramDimm: 'public/cad-sprites/dram-dimm.png',
  pmicPlp: 'public/cad-sprites/capacitor-pmic.png',
  nandStack: 'public/cad-sprites/nand-3d-stack.png',
  nandProgram: 'handbook/assets/nand-light-program.png',
  nandRead: 'handbook/assets/nand-light-read.png',
  nandGc: 'handbook/assets/nand-light-gc.png',
  nandErase: 'handbook/assets/nand-light-erase.png',
};

function parseArgs(argv) {
  const opts = {
    partial: false,
    rasterizeDir: null,
    scale: '2.0',
    outPdf: path.join(REPO_ROOT, 'public/handbook/onestoragewiki-handbook.pdf'),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--partial') {
      opts.partial = true;
    } else if (arg === '--rasterize') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--rasterize requires a target directory argument');
      }
      opts.rasterizeDir = path.resolve(next);
      i += 1;
    } else if (arg === '--scale') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--scale requires a numeric argument');
      }
      opts.scale = next;
      i += 1;
    } else if (arg === '--out') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--out requires a file path argument');
      }
      opts.outPdf = path.resolve(next);
      i += 1;
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }
  return opts;
}

function resolveAssets() {
  const resolved = {};
  for (const [key, relPath] of Object.entries(ASSET_MAP)) {
    const absPath = path.resolve(REPO_ROOT, relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Missing required handbook asset "${key}" at ${relPath}`);
    }
    resolved[key] = pathToFileURL(absPath).href;
  }
  return resolved;
}

function countPdfPagesFallback(pdfPath) {
  const buf = fs.readFileSync(pdfPath);
  const text = buf.toString('latin1');
  const matches = text.match(/\/Type\s*\/Page\b(?!\s*s)/g);
  return matches ? matches.length : 0;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const cssPath = path.join(__dirname, 'styles/handbook.css');
  if (!fs.existsSync(cssPath)) {
    throw new Error(`Missing stylesheet: ${cssPath}`);
  }
  const css = fs.readFileSync(cssPath, 'utf8');
  const assets = resolveAssets();

  const chaptersDir = path.join(__dirname, 'chapters');
  const loadedModules = [];
  const missingModules = [];
  const renderedSections = [];

  for (const filename of CHAPTER_FILES) {
    const modPath = path.join(chaptersDir, filename);
    if (!fs.existsSync(modPath)) {
      missingModules.push(filename);
      if (opts.partial) {
        continue;
      }
      continue;
    }
    const mod = await import(pathToFileURL(modPath).href);
    if (typeof mod.render !== 'function') {
      throw new Error(`Chapter module ${filename} must export function render(assets)`);
    }
    const html = mod.render(assets);
    if (typeof html !== 'string' || html.trim().length === 0) {
      throw new Error(`Chapter module ${filename} returned empty HTML`);
    }
    loadedModules.push(filename);
    renderedSections.push(`<!-- === ${filename} === -->\n${html}`);
  }

  if (!opts.partial && missingModules.length > 0) {
    throw new Error(
      `Missing required chapter module(s): ${missingModules.join(', ')}. ` +
        'Pass --partial to build with only available modules.',
    );
  }

  if (loadedModules.length === 0) {
    throw new Error('No chapter modules were loaded from handbook/chapters/');
  }

  const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>End-to-End NVMe &amp; Enterprise Storage Systems Engineering Handbook</title>
  <style>
${css}
  </style>
</head>
<body>
${renderedSections.join('\n\n')}
</body>
</html>
`;

  const tmpHtmlPath = path.join(os.tmpdir(), 'onestoragewiki-handbook-build.html');
  fs.writeFileSync(tmpHtmlPath, fullHtml, 'utf8');

  fs.mkdirSync(path.dirname(opts.outPdf), { recursive: true });

  const chromeBin =
    process.env.CHROME_PATH ||
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

  if (!fs.existsSync(chromeBin)) {
    throw new Error(
      `Google Chrome binary not found at "${chromeBin}". Set CHROME_PATH to a valid Chromium/Chrome executable.`,
    );
  }

  execFileSync(
    chromeBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--allow-file-access-from-files',
      '--no-pdf-header-footer',
      `--print-to-pdf=${opts.outPdf}`,
      pathToFileURL(tmpHtmlPath).href,
    ],
    { stdio: 'pipe' },
  );

  if (!fs.existsSync(opts.outPdf)) {
    throw new Error(`Chrome completed without writing PDF to ${opts.outPdf}`);
  }

  const stat = fs.statSync(opts.outPdf);
  let pageCount = countPdfPagesFallback(opts.outPdf);

  if (opts.rasterizeDir) {
    const swiftScript = path.join(__dirname, 'render_pages.swift');
    const swiftOut = execFileSync(
      'swift',
      [swiftScript, opts.outPdf, opts.rasterizeDir, opts.scale],
      { encoding: 'utf8' },
    );
    const m = swiftOut.match(/PAGE_COUNT=(\d+)/);
    if (m) {
      pageCount = Number(m[1]);
    }
    console.log(`Rasterized ${pageCount} pages to ${opts.rasterizeDir} (scale=${opts.scale})`);
  }

  const kb = (stat.size / 1024).toFixed(1);
  console.log(`Handbook PDF built successfully:`);
  console.log(`  Output:   ${path.relative(REPO_ROOT, opts.outPdf)}`);
  console.log(`  Size:     ${stat.size} bytes (${kb} KiB)`);
  console.log(`  Pages:    ${pageCount}`);
  console.log(`  Modules:  ${loadedModules.join(', ')}`);
  if (missingModules.length > 0) {
    console.log(`  Skipped:  ${missingModules.join(', ')} (--partial)`);
  }
}

main().catch((err) => {
  console.error(`[build-pdf] ERROR: ${err.message}`);
  process.exit(1);
});
