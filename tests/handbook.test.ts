import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import topBarSource from '../src/components/shell/TopBar.tsx?raw';
import { TopBar } from '../src/components/shell/TopBar';
import { loadAtlasRegistry } from '../src/registry/loader';

interface DirentLike {
  name: string;
  isDirectory(): boolean;
  isFile(): boolean;
}

interface NodeFsLike {
  existsSync(p: string): boolean;
  readdirSync(p: string, opts: { withFileTypes: true }): DirentLike[];
  readFileSync(p: string, encoding: 'utf8'): string;
}

interface NodePathLike {
  resolve(...parts: string[]): string;
  join(...parts: string[]): string;
  dirname(p: string): string;
  extname(p: string): string;
  relative(from: string, to: string): string;
}

interface NodeUrlLike {
  fileURLToPath(url: string): string;
}

async function loadNodeModule<T>(specifier: string): Promise<T> {
  return (await import(/* @vite-ignore */ specifier)) as T;
}

async function getRepoHelpers() {
  const [fs, path, url] = await Promise.all([
    loadNodeModule<NodeFsLike>('node:fs'),
    loadNodeModule<NodePathLike>('node:path'),
    loadNodeModule<NodeUrlLike>('node:url'),
  ]);
  const thisDir = path.dirname(url.fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(thisDir, '..');
  const handbookDir = path.join(repoRoot, 'handbook');
  return { fs, path, repoRoot, handbookDir };
}

interface ChapterModule {
  render: (assets: Record<string, string>) => string;
}

const FRONTMATTER_MODULES = import.meta.glob<ChapterModule>(
  '../handbook/chapters/00-frontmatter.mjs',
  { eager: true },
);

const TEXT_EXTENSIONS = new Set([
  '.mjs',
  '.js',
  '.ts',
  '.tsx',
  '.css',
  '.html',
  '.swift',
  '.py',
  '.md',
  '.json',
]);

const FORBIDDEN_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: 'hardcoded local user home path', regex: /\/Users\/[A-Za-z0-9._-]+/i },
  { label: 'hardcoded Linux home path', regex: /\/home\/[A-Za-z0-9._-]+/i },
  {
    label: 'external cloud drive URL',
    regex: new RegExp(['drive', 'google', 'com'].join('\\.'), 'i'),
  },
  {
    label: 'legacy diagram library reference (iso)',
    regex: new RegExp(['iso', 'flow'].join(''), 'i'),
  },
  {
    label: 'legacy diagram library reference (foss)',
    regex: new RegExp(['foss', 'flow'].join(''), 'i'),
  },
  { label: 'out-of-scope CXL mention', regex: /\bCXL\b/i },
  { label: 'out-of-scope NVMe-oF mention', regex: /NVMe-oF/i },
  { label: 'out-of-scope HBF mention', regex: /\bHBF\b/i },
];

function collectHandbookSourceFiles(
  fs: NodeFsLike,
  path: NodePathLike,
  dir: string,
): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectHandbookSourceFiles(fs, path, full));
    } else if (entry.isFile() && TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      results.push(full);
    }
  }
  return results;
}

describe('Engineering Handbook engine, hygiene & TopBar integration', () => {
  it('exposes data-handbook-pdf-link="true" in TopBar pointing to handbook/onestoragewiki-handbook.pdf', () => {
    const dataset = loadAtlasRegistry();
    const html = renderToStaticMarkup(
      React.createElement(TopBar, {
        title: 'OneStorageWiki',
        entities: dataset.entities,
        flows: dataset.flows,
        zoomEntityId: null,
        onZoomChange: () => {},
        activeFlowId: null,
        compareFlowId: null,
        compareEnabled: false,
        onOpenFlowPicker: () => {},
        onToggleCompare: () => {},
        viewMode: 'iso',
        onViewModeChange: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        onOpenSearch: () => {},
        hasStackConfigurator: true,
        stackDecidedCount: 9,
        stackTotalLayers: 9,
        onOpenStackBuilder: () => {},
      }),
    );

    expect(html).toContain('data-handbook-pdf-link="true"');
    expect(html).toMatch(/href="[^"]*handbook\/onestoragewiki-handbook\.pdf"/);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toMatch(/\bL[1-4]\b/);
    expect(html).not.toContain('Full Atlas');
    expect(html).not.toContain('Show All');
    expect(html).not.toContain('3D Labs');

    // Confirm both desktop pill (hidden below lg so mobile 390px stays clean) and View menu entry exist
    const linkMatches = topBarSource.match(/data-handbook-pdf-link="true"/g) ?? [];
    expect(linkMatches.length).toBeGreaterThanOrEqual(2);
    expect(topBarSource).toContain('lg:inline-flex');
    expect(topBarSource).toContain('handbook/onestoragewiki-handbook.pdf');
  });

  it('contains zero forbidden strings across all handbook/ source files', async () => {
    const { fs, path, repoRoot, handbookDir } = await getRepoHelpers();
    const files = collectHandbookSourceFiles(fs, path, handbookDir);
    expect(files.length).toBeGreaterThanOrEqual(4);

    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content.length).toBeGreaterThan(0);
      const rel = path.relative(repoRoot, file);
      for (const { label, regex } of FORBIDDEN_PATTERNS) {
        if (regex.test(content)) {
          violations.push(`${rel}: matched forbidden ${label} (${regex})`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('defines true CSS Paged Media without fixed clipped A4 height boxes and wires build:handbook script', async () => {
    const { fs, path, repoRoot, handbookDir } = await getRepoHelpers();
    const handbookCss = fs.readFileSync(path.join(handbookDir, 'styles/handbook.css'), 'utf8');
    expect(handbookCss).toContain('@page');
    expect(handbookCss).toContain('@page :first');
    expect(handbookCss).toContain('@page hierarchy');
    expect(handbookCss).toContain('counter(page)');
    expect(handbookCss).toContain('counter(pages)');
    expect(handbookCss).not.toMatch(/height:\s*297mm/);

    const pkgRaw = fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw) as {
      scripts?: Record<string, string>;
    };
    expect(pkg.scripts?.['build:handbook']).toBe('node handbook/build-pdf.mjs');
  });

  it('renders Frontmatter Cover, Master TOC (4 Parts, Ch 1-9, H1-H5, Appendix A) and Ch 1 cleanly', () => {
    const mod = Object.values(FRONTMATTER_MODULES)[0];
    expect(mod).toBeDefined();
    expect(typeof mod.render).toBe('function');

    const html = mod.render({});
    expect(html).toContain('End-to-End NVMe &amp; Enterprise Storage Systems Engineering Handbook');
    expect(html).toContain('Master Engineering Table of Contents');
    expect(html).toContain('Plate H1');
    expect(html).toContain('Plate H2');
    expect(html).toContain('Plate H3');
    expect(html).toContain('Plate H4');
    expect(html).toContain('Plate H5');
    expect(html).toContain('Appendix A');
    expect(html).toContain('Ch 1. System Big Picture');
    expect(html).toContain('<svg');
    expect(html).toContain('Table 1.1');
  });
});
