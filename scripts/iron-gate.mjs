#!/usr/bin/env node
// IRON CORE Gatekeeper (v3.2) — Zero-dependency ESM static & bundle checks
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = process.cwd();
const isFull = process.argv.includes('--full');
const mode = isFull ? 'full' : 'diff';

const WEBGL_FILES = new Set([
  'src/components/BarbellWebGL3D.tsx',
  'src/components/MuscleLoad3D.tsx',
  'src/components/FormCheckVision.tsx',
  'src/components/HudVideoRecorder.tsx',
]);

// Color emoji ranges (excludes monochrome typographic arrows/math/checkmarks)
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26BF}\u{2700}-\u{2704}\u{2706}-\u{270F}\u{2712}\u{2714}\u{2716}\u{271D}\u{2721}\u{2728}\u{2733}-\u{2734}\u{2744}\u{2747}\u{274C}\u{274E}\u{2753}-\u{2755}\u{2757}\u{2763}-\u{2764}\u{2795}-\u{2797}\u{27A1}\u{27B0}\u{27BF}]/u;
const TRANSITION_ALL_RE = /\btransition-all\b/;
const CONSOLE_LOG_RE = /\bconsole\.log\s*\(/;
const TODO_RE = /\b(?:TODO|FIXME)\b/;
const TW_VAR_OPACITY_RE = /\[var\(--[^)]+\)\]\//;
const BACKDROP_BLUR_RE = /\bbackdrop-blur\b|backdrop-filter\s*:/;
const SMALL_INPUT_FONT_RE = /\btext-xs\b|\btext-sm\b|\btext-\[(?:1[0-5]|[0-9])(?:\.\d+)?px\]/;
const CODE_EXT_RE = /\.(ts|tsx|js|jsx|css|mjs)$/;

const MAX_INDEX_GZIP_BYTES = 115 * 1024;
const violations = [];
let legacyInputCount = 0;

function addViolation(file, line, rule, snippet = '') {
  const clean = snippet.trim().slice(0, 100);
  violations.push({ file: file.replace(/\\/g, '/'), line, rule, snippet: clean });
}

function runGit(cmd) {
  try {
    return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

function walkDir(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkDir(full, out);
    } else {
      out.push(relative(ROOT, full).replace(/\\/g, '/'));
    }
  }
  return out;
}

function checkGitIgnoreForAgents() {
  const status = runGit('git status --porcelain');
  for (const raw of status.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const pathPart = raw.slice(3).trim().replace(/\\/g, '/');
    const target = pathPart.includes(' -> ') ? pathPart.split(' -> ').pop().trim() : pathPart;
    if (target === 'AGENTS.md' || target.startsWith('.agents/') || target === '.agents') {
      addViolation(target, 1, 'agents-not-ignored', `Found in git status: ${raw.trim()}`);
    }
  }
}

function getDiffChangedLines() {
  // Map: relativePath -> Set<lineNumber> (1-based)
  const changed = new Map();

  // Untracked files under src/
  const status = runGit('git status --porcelain');
  for (const raw of status.split(/\r?\n/)) {
    if (!raw.startsWith('?? ')) continue;
    const rel = raw.slice(3).trim().replace(/\\/g, '/').replace(/^"|"$/g, '');
    if (!rel.startsWith('src/') || !CODE_EXT_RE.test(rel)) continue;
    const full = join(ROOT, rel);
    if (!existsSync(full) || !statSync(full).isFile()) continue;
    const lines = readFileSync(full, 'utf8').split(/\r?\n/);
    const set = new Set();
    for (let i = 1; i <= lines.length; i++) set.add(i);
    changed.set(rel, set);
  }

  // Tracked modified/added lines vs HEAD (fallback to working tree diff)
  const diffText = runGit('git diff -U0 HEAD -- src/') || runGit('git diff -U0 -- src/');
  let currentFile = null;
  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith('+++ b/')) {
      const rel = line.slice(6).trim().replace(/\\/g, '/');
      currentFile = CODE_EXT_RE.test(rel) ? rel : null;
      if (currentFile && !changed.has(currentFile)) changed.set(currentFile, new Set());
    } else if (line.startsWith('@@ ') && currentFile) {
      const m = line.match(/\+(\d+)(?:,(\d+))?/);
      if (m) {
        const start = Number(m[1]);
        const count = m[2] === undefined ? 1 : Number(m[2]);
        const set = changed.get(currentFile);
        for (let i = 0; i < count; i++) set.add(start + i);
      }
    }
  }
  return changed;
}

function scanLine(rel, lineNum, text) {
  if (rel.startsWith('src/tests/')) return;
  if (text.includes('iron-gate-ignore')) return;
  const trimmed = text.trim();
  const isCommentLine = trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');

  if (!isCommentLine && TRANSITION_ALL_RE.test(text)) {
    addViolation(rel, lineNum, 'no-transition-all', text);
  }
  if (!isCommentLine && EMOJI_RE.test(text)) {
    addViolation(rel, lineNum, 'no-color-emoji', text);
  }
  if (!isCommentLine && CONSOLE_LOG_RE.test(text)) {
    addViolation(rel, lineNum, 'no-console-log', text);
  }
  if (TODO_RE.test(text)) {
    addViolation(rel, lineNum, 'no-todo-fixme', text);
  }
  if (!isCommentLine && TW_VAR_OPACITY_RE.test(text)) {
    addViolation(rel, lineNum, 'no-tw-var-opacity', text);
  }
  if (WEBGL_FILES.has(rel) && !isCommentLine && BACKDROP_BLUR_RE.test(text)) {
    if (!/\bbackdrop-filter\s*:\s*none\b/.test(text)) {
      addViolation(rel, lineNum, 'no-webgl-backdrop-blur', text);
    }
  }
}

function findInputTags(content) {
  const tags = [];
  const startRe = /<input(?:\s|\/?>)/g;
  let m;
  while ((m = startRe.exec(content)) !== null) {
    const startIdx = m.index;
    let i = startIdx + 6;
    let braceDepth = 0;
    let quote = null;
    while (i < content.length) {
      const ch = content[i];
      if (quote) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
      } else if (ch === '{') {
        braceDepth++;
      } else if (ch === '}') {
        if (braceDepth > 0) braceDepth--;
      } else if (ch === '>' && braceDepth === 0) {
        tags.push({ startIdx, tag: content.slice(startIdx, i + 1) });
        startRe.lastIndex = i + 1;
        break;
      }
      i++;
    }
  }
  return tags;
}

function scanInputTags(rel, content, lineFilter = null) {
  if (rel.startsWith('src/tests/') || !rel.endsWith('.tsx')) return;
  for (const { startIdx, tag } of findInputTags(content)) {
    if (tag.includes('iron-gate-ignore')) continue;
    const startLine = content.slice(0, startIdx).split(/\r?\n/).length;
    const tagLines = tag.split(/\r?\n/);
    const endLine = startLine + tagLines.length - 1;

    if (lineFilter) {
      let touchesChanged = false;
      for (let ln = startLine; ln <= endLine; ln++) {
        if (lineFilter.has(ln)) {
          touchesChanged = true;
          break;
        }
      }
      if (!touchesChanged) continue;
    }

    // Ignore checkbox / radio / range / hidden / file / color inputs
    if (/type\s*=\s*["'{]\s*(?:checkbox|radio|range|hidden|file|color)\b/i.test(tag)) {
      continue;
    }

    const fontMatch = tag.match(SMALL_INPUT_FONT_RE);
    if (fontMatch) {
      if (isFull && !lineFilter) {
        legacyInputCount++;
        continue;
      }
      const matchOffset = tag.slice(0, fontMatch.index).split(/\r?\n/).length - 1;
      const violationLine = startLine + matchOffset;
      const lineText = tagLines[matchOffset] || tag;
      addViolation(rel, violationLine, 'input-font-lt-16px', `${fontMatch[0]} in ${lineText.trim()}`);
    }
  }
}

function scanDist() {
  const assetsDir = join(ROOT, 'dist', 'assets');
  if (!existsSync(assetsDir)) {
    addViolation('dist/assets', 1, 'dist-missing', 'Run vite build before iron-gate --full');
    return;
  }
  const indexJsFiles = readdirSync(assetsDir).filter((f) => /^index-.*\.js$/.test(f));
  if (indexJsFiles.length === 0) {
    addViolation('dist/assets', 1, 'index-chunk-missing', 'No index-*.js found in dist/assets');
  } else {
    for (const f of indexJsFiles) {
      const buf = readFileSync(join(assetsDir, f));
      const gzSize = gzipSync(buf).length;
      if (gzSize > MAX_INDEX_GZIP_BYTES) {
        addViolation(
          `dist/assets/${f}`,
          1,
          'index-gzip-budget',
          `gzip ${(gzSize / 1024).toFixed(2)} kB > 115.00 kB`
        );
      }
    }
  }

  const swPath = join(ROOT, 'dist', 'sw.js');
  if (!existsSync(swPath)) {
    addViolation('dist/sw.js', 1, 'sw-missing', 'dist/sw.js not found');
    return;
  }
  const swText = readFileSync(swPath, 'utf8');
  if (swText.includes('pdf.worker.min')) {
    addViolation('dist/sw.js', 1, 'sw-precache-pdf-worker', 'pdf.worker.min found in Workbox precache');
  }
  if (swText.includes('video_files')) {
    addViolation('dist/sw.js', 1, 'sw-precache-video-files', 'video_files found in Workbox precache');
  }
}

// Execute checks
checkGitIgnoreForAgents();

if (isFull) {
  const allSrc = walkDir(join(ROOT, 'src')).filter((f) => CODE_EXT_RE.test(f));
  for (const rel of allSrc) {
    const content = readFileSync(join(ROOT, rel), 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      scanLine(rel, i + 1, lines[i]);
    }
    scanInputTags(rel, content, null);
  }
  scanDist();
} else {
  const changedMap = getDiffChangedLines();
  for (const [rel, lineSet] of changedMap.entries()) {
    const full = join(ROOT, rel);
    if (!existsSync(full)) continue;
    const content = readFileSync(full, 'utf8');
    const lines = content.split(/\r?\n/);
    for (const ln of lineSet) {
      if (ln >= 1 && ln <= lines.length) {
        scanLine(rel, ln, lines[ln - 1]);
      }
    }
    scanInputTags(rel, content, lineSet);
  }
}

if (violations.length > 0) {
  console.error(`[iron-gate:${mode}] FAIL (${violations.length} violation${violations.length === 1 ? '' : 's'}):`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line} [${v.rule}] ${v.snippet}`);
  }
  process.exit(1);
}

console.log(`[iron-gate:${mode}] PASS (0 violations)`);
if (isFull && legacyInputCount > 0) {
  console.log(`[iron-gate:info] ${legacyInputCount} legacy <input> elements < 16px (protected on iOS Safari by ios-optimizations.css)`);
}
