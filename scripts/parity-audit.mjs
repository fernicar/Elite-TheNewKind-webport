import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PARITY_MANIFEST } from './parity-manifest.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ZIP_PATH = path.join(ROOT_DIR, 'newkind-master.zip');

function readZipCFiles(zipPath) {
  const buf = fs.readFileSync(zipPath);
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) {
    throw new Error(`Invalid ZIP archive: ${zipPath}`);
  }

  const totalEntries = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const cFiles = [];

  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const entryName = buf.toString('utf8', off + 46, off + 46 + nameLen);

    if (entryName.endsWith('.c')) {
      const lNameLen = buf.readUInt16LE(localOff + 26);
      const lExtraLen = buf.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const raw = buf.subarray(dataStart, dataStart + compSize);
      const text = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('latin1');
      cFiles.push({ entryName, fileName: path.basename(entryName), text });
    }

    off += 46 + nameLen + extraLen + commentLen;
  }

  return cFiles.sort((a, b) => a.fileName.localeCompare(b.fileName));
}

function extractCFunctions(cSource) {
  const cleaned = cSource
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  const pattern = /^([a-zA-Z_][\w\s\*]*?)\b([a-zA-Z_]\w*)\s*\(([^;{}]*)\)\s*\{/gm;
  const funcs = [];
  const controlKeywords = new Set(['if', 'for', 'while', 'switch', 'else']);

  for (const match of cleaned.matchAll(pattern)) {
    const prefix = match[1].trim();
    const name = match[2].trim();
    if (controlKeywords.has(name) || prefix.startsWith('typedef') || prefix.includes('=')) {
      continue;
    }
    funcs.push(name);
  }
  return funcs;
}

const fileCache = new Map();
function verifyTsTarget({ file, symbol }) {
  const absPath = path.join(ROOT_DIR, file);
  if (!fs.existsSync(absPath)) {
    return { ok: false, reason: `Missing file ${file}` };
  }
  let text = fileCache.get(absPath);
  if (text === undefined) {
    text = fs.readFileSync(absPath, 'utf8');
    fileCache.set(absPath, text);
  }
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const symPattern = new RegExp(
    `(?:\\b(?:export\\s+)?(?:async\\s+)?(?:function|const|let|class|enum|interface|type)\\s+${escaped}\\b|\\b${escaped}\\s*=\\s*(?:async\\s*)?(?:\\(|useCallback|useRef))`
  );
  if (!symPattern.test(text)) {
    return { ok: false, reason: `Symbol "${symbol}" not found in ${file}` };
  }
  return { ok: true };
}

function runAudit() {
  const cFiles = readZipCFiles(ZIP_PATH);
  const extractedKeys = new Set();

  for (const cf of cFiles) {
    const funcs = extractCFunctions(cf.text);
    for (const fn of funcs) {
      extractedKeys.add(`${cf.fileName}:${fn}`);
    }
  }

  const unclassified = [];
  for (const key of extractedKeys) {
    if (!PARITY_MANIFEST[key]) {
      unclassified.push(key);
    }
  }

  const stale = [];
  const brokenTargets = [];
  const counts = { matched: 0, partial: 0, missing: 0, excluded: 0 };
  const byArea = new Map();
  const newkindIncomplete = [];
  const uninferredRules = [];
  let inferredRuleCount = 0;

  for (const [key, entry] of Object.entries(PARITY_MANIFEST)) {
    if (!extractedKeys.has(key)) {
      stale.push(key);
    }
    counts[entry.status] = (counts[entry.status] || 0) + 1;

    if (entry.newkindIncomplete) {
      newkindIncomplete.push({ key, area: entry.area, status: entry.status, note: entry.newkindIncomplete });
    }

    if (entry.category === 'gameplay') {
      if (entry.rule) {
        inferredRuleCount++;
      } else if (entry.status === 'matched' && entry.ruleScope !== 'helper') {
        uninferredRules.push({ key, area: entry.area });
      }
    }

    if (entry.category === 'gameplay' && entry.status !== 'missing' && entry.tsTargets.length === 0) {
      brokenTargets.push({ key, reason: `Status "${entry.status}" requires at least one tsTarget` });
    }
    for (const target of entry.tsTargets) {
      const check = verifyTsTarget(target);
      if (!check.ok) {
        brokenTargets.push({ key, reason: check.reason });
      }
    }

    if (entry.category === 'gameplay') {
      const bucket = byArea.get(entry.area) || { matched: [], partial: [], missing: [] };
      bucket[entry.status].push({ key, ...entry });
      byArea.set(entry.area, bucket);
    }
  }

  const totalGameplay = counts.matched + counts.partial + counts.missing;
  const parityScorePct = totalGameplay > 0 ? Math.round(((counts.matched + counts.partial * 0.5) / totalGameplay) * 1000) / 10 : 0;

  return {
    totalZipFunctions: extractedKeys.size,
    totalGameplay,
    counts,
    parityScorePct,
    inferredRuleCount,
    uninferredRules,
    unclassified,
    stale,
    brokenTargets,
    newkindIncomplete,
    byArea: Object.fromEntries(byArea),
  };
}

const args = new Set(process.argv.slice(2));
const report = runAudit();

if (args.has('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('===============================================================');
  console.log('  ELITE: THE NEW KIND — GAMEPLAY & EVENT PARITY AUDIT REPORT');
  console.log('===============================================================');
  console.log(`Source archive functions : ${report.totalZipFunctions}`);
  console.log(`Excluded (Render/Audio/IO): ${report.counts.excluded}`);
  console.log(`Gameplay/Event functions : ${report.totalGameplay}`);
  console.log(
    `  Matched: ${report.counts.matched} | Partial: ${report.counts.partial} | Missing: ${report.counts.missing} | Weighted parity: ${report.parityScorePct}%`
  );
  console.log(`Inferred Rule Book entries: ${report.inferredRuleCount} (Uninferred matched mechanics: ${report.uninferredRules.length})`);
  console.log('');

  console.log('--- Coverage by Gameplay Area ---');
  for (const [area, bucket] of Object.entries(report.byArea)) {
    const total = bucket.matched.length + bucket.partial.length + bucket.missing.length;
    console.log(
      `  ${area.padEnd(28)} ${String(bucket.matched.length).padStart(2)}/${String(total).padEnd(2)} matched | ${bucket.partial.length} partial | ${bucket.missing.length} missing`
    );
  }
  console.log('');

  console.log('--- MISSING Gameplay Functions (not yet implemented) ---');
  for (const [area, bucket] of Object.entries(report.byArea)) {
    for (const item of bucket.missing) {
      console.log(`  [MISSING] ${item.key} (${area}) -> ${item.notes}`);
    }
  }
  console.log('');

  console.log('--- PARTIAL Gameplay Functions (rule divergences) ---');
  for (const [area, bucket] of Object.entries(report.byArea)) {
    for (const item of bucket.partial) {
      const targets = item.tsTargets.map(x => `${x.file}#${x.symbol}`).join(', ');
      console.log(`  [PARTIAL] ${item.key} (${area}) [${targets}]`);
      if (item.notes) console.log(`            ${item.notes}`);
    }
  }
  console.log('');

  if (report.newkindIncomplete.length > 0) {
    console.log('--- ORIGINAL GAME INCOMPLETE / DESIGN TODO (PARITY_TODO.md) ---');
    for (const item of report.newkindIncomplete) {
      console.log(`  [${item.status.toUpperCase()}] ${item.key} (${item.area}) -> ${item.note}`);
    }
    console.log('');
  }

  if (report.uninferredRules.length > 0) {
    console.error(`ERROR: Matched mechanic entries missing Rule Book inference (${report.uninferredRules.length}):`, report.uninferredRules);
  }
  if (report.unclassified.length > 0) {
    console.error(`ERROR: Unclassified C functions in zip (${report.unclassified.length}):`, report.unclassified);
  }
  if (report.stale.length > 0) {
    console.error(`ERROR: Stale manifest entries (${report.stale.length}):`, report.stale);
  }
  if (report.brokenTargets.length > 0) {
    console.error('ERROR: Broken TypeScript targets in manifest:', report.brokenTargets);
  }
}

const integrityFailed =
  report.unclassified.length > 0 ||
  report.stale.length > 0 ||
  report.brokenTargets.length > 0 ||
  report.uninferredRules.length > 0;

const strictFailed = args.has('--strict') && (report.counts.missing > 0 || report.counts.partial > 0);

if (integrityFailed || strictFailed) {
  process.exit(1);
}
