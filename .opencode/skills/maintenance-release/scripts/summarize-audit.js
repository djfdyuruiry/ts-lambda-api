#!/usr/bin/env node
// Summarise `yarn audit --json` (JSONL) output for the maintenance-release skill.
//
// Usage: node summarize-audit.js <audit-json-file>
//
// Prints: severity summary, advisories grouped by package (with patched versions,
// found versions and dependency paths), and the raw advisory-entry count.
// Note: yarn 1's audit JSON misreports `resolution.dev` — cross-check top-level
// parents against package.json dependencies/devDependencies for prod/dev exposure.

const fs = require('fs');

const file = process.argv[2];
if (!file) {
  console.error('usage: node summarize-audit.js <yarn-audit-json-file>');
  process.exit(2);
}

const lines = fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean);
const objs = [];
for (const line of lines) {
  try {
    objs.push(JSON.parse(line));
  } catch {
    // skip non-JSON noise lines (e.g. Node deprecation warnings)
  }
}

const advisories = objs.filter((o) => o.type === 'auditAdvisory');
const summary = objs.find((o) => o.type === 'auditSummary');

if (summary) {
  const v = summary.data.vulnerabilities;
  console.log(
    `SUMMARY: critical:${v.critical} high:${v.high} moderate:${v.moderate} low:${v.low} info:${v.info} | deps audited: ${summary.data.totalDependencies}`
  );
}

// group raw advisory entries by package, then by GHSA id (keep every raw entry -
// distinct advisories can share package/version/path tuples, so never dedupe)
const byPkg = new Map();
for (const o of advisories) {
  const a = o.data.advisory;
  const pkg = a.module_name || '?';
  const id = a.github_advisory_id || String(a.id);
  if (!byPkg.has(pkg)) byPkg.set(pkg, new Map());
  const advisoriesById = byPkg.get(pkg);
  if (!advisoriesById.has(id)) {
    advisoriesById.set(id, { sev: a.severity, patched: a.patched_versions, versions: new Set(), paths: new Set(), instances: 0 });
  }
  const e = advisoriesById.get(id);
  e.instances += 1;
  for (const f of a.findings || []) {
    e.versions.add(f.version);
    for (const p of f.paths || []) e.paths.add(p);
  }
}

const rank = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };
const pkgEntries = [...byPkg.entries()].sort((a, b) => {
  const worst = (m) => Math.min(...[...m.values()].map((e) => rank[e.sev] ?? 9));
  return worst(a[1]) - worst(b[1]);
});

for (const [pkg, advisoriesById] of pkgEntries) {
  console.log(`\n${pkg}:`);
  for (const [id, e] of [...advisoriesById.entries()].sort((a, b) => (rank[a[1].sev] ?? 9) - (rank[b[1].sev] ?? 9))) {
    console.log(`  [${e.sev}] ${id} x${e.instances} | patched: ${e.patched || 'NONE'} | found: ${[...e.versions].join(', ')}`);
    for (const p of e.paths) console.log(`      ${p}`);
  }
}

console.log(`\ntotal raw advisory entries: ${advisories.length}`);