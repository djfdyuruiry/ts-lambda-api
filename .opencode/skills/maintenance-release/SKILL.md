---
name: Maintenance Release
description: Perform a ts-lambda-api maintenance release - cut a release/vX.Y.Z branch, analyse and clear yarn audit failures, verify build, tests, and AWS Lambda runtime support, bump the version, regenerate docs, then commit and push. Use when the user asks for a maintenance release, a version bump release, or to fix/analyse yarn audit failures.
---

# Maintenance Release

Release workflow for ts-lambda-api: cut a `release/vX.Y.Z` branch, clear `yarn audit`
failures, verify build, tests, and AWS Lambda runtime support, bump the version,
regenerate docs, then commit and push.

**Hard rules:** never commit until the audit gate is clean AND the user has explicitly
approved the changes. Never exclude a production-exposed advisory without an explicit
user decision.

## Conventions

- Yarn is pinned via the `packageManager` field (yarn 1 classic). `yarn` may not be on
  PATH — always run it through corepack:
  `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack yarn <cmd>`
- Release branches are `release/vX.Y.Z`, where X.Y.Z is the next semver bump from the
  `version` in package.json (2.5.7 + minor → 2.6.0). Confirm the bump type with the
  user when ambiguous.
- Commit subject style: `vX.Y.Z: <short description>` (see `git log --oneline`).
- The CI audit gate is `yarn improved-audit`
  (`improved-yarn-audit --fail-on-missing-exclusions`), NOT plain `yarn audit`.

## Workflow

1. **Branch** — from an up-to-date master:
   `git checkout -b release/vX.Y.Z master`

2. **Baseline audit** — capture structured output (exits non-zero when advisories exist):
   `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack yarn audit --json > /tmp/opencode/audit.json`
   The output is JSONL (one JSON object per line), NOT a single JSON document:
   `auditAdvisory` entries followed by a final `auditSummary`. Summarise it with the
   bundled script (path is relative to this skill's directory):
   `node <skill-dir>/scripts/summarize-audit.js /tmp/opencode/audit.json`

3. **Analyse** before touching anything:
   - Advisory fields are snake_case: `module_name`, `severity`, `patched_versions`,
     `vulnerable_versions`, `github_advisory_id`, `findings[].version`,
     `findings[].paths`.
   - yarn 1's audit JSON misreports `resolution.dev` (often `false` for everything).
     Determine production vs dev exposure by matching the top-level parent in
     `findings[].paths` (first segment before `>`) against package.json
     `dependencies` / `devDependencies`. The published package only ships `dist/**`
     plus `dependencies`, so dev-tooling advisories have zero runtime exposure.
   - Count RAW advisory entries; do not dedupe by (package, version, path) — distinct
     advisories share those tuples and deduping hides them.
   - For each advisory decide fixability: is the patched version inside the dependent's
     declared range? Check range patterns in yarn.lock and the registry (`https://registry.npmjs.org/<pkg>/latest`)
     for the blocker's newest release. Common blockers: unmaintained packages, exact
     version pins by large SDKs, majors outside the declared range.

4. **Fix — lockfile refresh**: `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack yarn upgrade`
   (no args) re-resolves everything within the package.json ranges. Then IMMEDIATELY
   check `git diff package.json`:
   - yarn 1 quirk: `yarn upgrade` may rewrite package.json to sync `resolutions` into
     `dependencies` (adds resolution-only packages as direct deps, rewrites direct-dep
     ranges to match resolutions). Revert unintended rewrites with
     `git checkout package.json`, then confirm `corepack yarn install` leaves it alone
     (the quirk only triggers on `upgrade`).
   - Keep package.json deps/resolutions untouched unless a change is the actual fix.
   - A transitive dep pinned to an EXACT version by a dependency (no range, e.g. AWS
     SDK's `fast-xml-parser@5.7.3`) can only be moved via a `resolutions` entry —
     propose this to the user before adding.

5. **Exclude what cannot be fixed** — re-run the audit (step 2) and for remaining
   dev-only advisories whose fixes are unreachable within supported ranges, add their
   GHSA IDs to `.iyarc` (create it if missing; `improved-yarn-audit` reads it). One ID
   per line, `#` comments, and justify each entry: what it is, why it is unfixable
   (name the blocking package/version), and the review date.

6. **Verify the audit gate**: `corepack yarn improved-audit` must exit 0 with
   "Found 0 vulnerabilities" and every exclusion still matching a live advisory
   (`--fail-on-missing-exclusions` fails on stale exclusions). Plain `yarn audit`
   still exits non-zero while excluded advisories exist — that is expected; yarn 1
   has no exclusion support, and the gate is improved-audit.

7. **Verify build and tests** (order matters — tests import from `dist/`):
   - `corepack yarn lint`
   - `npx tsc --noEmit` (src type-check)
   - `npx tsc` (emits `dist/`) then `corepack yarn build-tests`
   - `PATH="$PWD/node_modules/.bin:$PATH" bash scripts/runTests.sh`
     — node_modules/.bin MUST be on PATH; a bare `bash scripts/runTests.sh` fails with
      an empty test output because jest is not found. Expect exit 0 and check
      the pass/fail counts in the Jest output or
      `.test_results/results.xml` (JUnit XML). Coverage thresholds are enforced by
      `jest.config.js`.

8. **Verify AWS Lambda runtime support** — the package executes inside the AWS
   Lambda Node.js runtimes, where local test runs cannot see runtime-specific
   failures:
   - `corepack yarn smoke-test` npm-packs the repo (the shipped artifact is
     `dist/**` plus package.json metadata), installs only production deps into a
     scratch app, and invokes a dummy controller endpoint through `aws-lambda-rie`
     inside `public.ecr.aws/lambda/nodejs:26`. Needs Docker and `dist/` from
     step 7. Expect exit 0 and a 200/pong response.
   - When the release changes production dependencies (dependencies/resolutions),
     the Node baseline, or the build output, repeat for every runtime in the CI
     matrix: `RUNTIME_IMAGE=public.ecr.aws/lambda/nodejs:22 corepack yarn smoke-test`
     and `:24` — this is what the `smoke-test` CI job does.
   - Hard constraint: every Lambda Node.js runtime launches with
     `--no-experimental-require-module`, so an ESM-only production dependency fails
     at init with `ERR_REQUIRE_ESM` while plain local Node (which allows require(esm))
     passes. Production deps must stay require()-compatible CJS — e.g. inversify
     must remain on 7.x because 8.x is ESM-only. The smoke test is the regression
     guard for this.

9. **Version bump + docs** — bump `version` in package.json to the new X.Y.Z, then
   `corepack yarn build` (lint + tsc + typedoc; regenerates `docs/` and embeds the new
   version). Re-check `git diff package.json` after the build for stray rewrites.

10. **Approval, commit, push** — present the user a summary: lockfile diff stat,
   `.iyarc` contents, verification results, and the advisory before/after counts.
   Wait for approval. Then commit everything (yarn.lock, .iyarc, package.json, docs/)
   with subject `vX.Y.Z: <description>`, push with `git push -u origin release/vX.Y.Z`,
   and surface the PR-creation URL GitHub prints.

## Known pitfalls

- `improved-yarn-audit` prints harmless "Unable to parse yarn audit output" errors —
  Node's DEP0169 `url.parse()` deprecation warning leaks into yarn's output; it
  parses the rest fine. Judge by the exit code and the Found/ignored counts.
- `tests/js` and `dist` are gitignored; test runs also create `coverage/`,
  `.test_results/` (all gitignored).
- `yarn build` regenerates all of `docs/` — expect a large docs diff; that matches
  repo convention for upgrade commits (check `git show --stat` of a previous release).
- Dependabot branches may already exist for some of the failing advisories
  (`git ls-remote --heads origin | grep dependabot`) — a lockfile refresh usually
  supersedes them; mention this rather than merging both.
- GitHub's push output reports vulnerabilities on the DEFAULT branch; they only clear
  after the release branch is merged.
- The smoke test needs Docker and a built `dist/` (it npm-packs the repo root and
  fails fast with a clear message otherwise). A failure that only reproduces inside
  the container is a runtime compatibility issue (step 8), not a flaky test.