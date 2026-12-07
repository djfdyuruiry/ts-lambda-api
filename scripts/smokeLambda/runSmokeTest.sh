#!/usr/bin/env bash
#
# Smoke-test the built ts-lambda-api package inside the official AWS Lambda
# Node.js runtime container.
#
# The package is npm-packed (so only the published artifact - dist/ plus
# package.json metadata - is used), installed into a scratch app exactly as a
# consumer would install it, and a dummy controller endpoint is invoked through
# the runtime interface emulator (aws-lambda-rie) shipped with the base image.
#
# Usage:
#   bash scripts/smokeLambda/runSmokeTest.sh
#
# Environment:
#   RUNTIME_IMAGE   Lambda base image to smoke test against
#                   (default: public.ecr.aws/lambda/nodejs:26)

set -euo pipefail

RUNTIME_IMAGE="${RUNTIME_IMAGE:-public.ecr.aws/lambda/nodejs:26}"
HANDLER="index.handler"
EXPECTED_STATUS=200

scriptDir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repoRoot="$(cd "${scriptDir}/../.." && pwd)"

fail() {
    echo "SMOKE TEST FAILED: $1" >&2
    if [ -n "${containerName:-}" ]; then
        echo "--- container logs:" >&2
        docker logs "${containerName}" >&2 || true
    fi
    exit 1
}

if ! [ -f "${repoRoot}/dist/ts-lambda-api.js" ]; then
    fail "dist/ts-lambda-api.js not found - run 'yarn build' first"
fi

command -v docker > /dev/null 2>&1 || fail "docker is required"
command -v npm > /dev/null 2>&1 || fail "npm is required"

workDir="$(mktemp -d)"
containerName="tla-smoke-$$"

cleanup() {
    docker rm -f "${containerName}" > /dev/null 2>&1 || true
    rm -rf "${workDir}"
}
trap cleanup EXIT

echo "==> Packing package (published artifact only)"
tarball="$(npm pack --pack-destination "${workDir}" --silent "${repoRoot}" | tail -1 || true)"
if ! [ -f "${workDir}/${tarball}" ]; then
    tarball="$(basename "$(find "${workDir}" -maxdepth 1 -name 'ts-lambda-api-*.tgz' | head -1)")"
fi
[ -f "${workDir}/${tarball}" ] || fail "npm pack did not produce a tarball"
echo "    ${tarball}"

echo "==> Installing package into scratch app (production dependencies only)"
appDir="${workDir}/app"
mkdir -p "${appDir}"
cd "${appDir}"
npm init -y > /dev/null
npm install "${workDir}/${tarball}" --omit=dev --no-audit --no-fund --loglevel=error || fail "npm install failed"

cp "${scriptDir}/index.js" "${appDir}/"
cp -r "${scriptDir}/controllers" "${appDir}/"
cp "${scriptDir}/event.json" "${appDir}/"

echo "==> Starting ${RUNTIME_IMAGE} with handler ${HANDLER}"
docker run -d --name "${containerName}" \
    -v "${appDir}:/var/task" \
    -p 127.0.0.1::8080 \
    "${RUNTIME_IMAGE}" "${HANDLER}" > /dev/null || fail "docker run failed"

port="$(docker port "${containerName}" 8080/tcp | cut -d: -f2)"
[ -n "${port}" ] || fail "could not determine emulator port"
echo "==> Runtime interface emulator listening on 127.0.0.1:${port}"

echo "==> Waiting for emulator readiness"
ready=false
for _ in $(seq 1 30); do
    if curl -s -o /dev/null -m 2 "http://127.0.0.1:${port}/" ; then
        ready=true
        break
    fi
    sleep 1
done
[ "${ready}" = true ] || fail "emulator did not become ready within 30s"

echo "==> Invoking ${HANDLER} with sample API Gateway event"
response="$(curl -s -m 30 -X POST \
    "http://127.0.0.1:${port}/2015-03-31/functions/function/invocations" \
    -d @"${appDir}/event.json")"
echo "    Response: ${response}"

echo "${response}" | grep -q "\"statusCode\":${EXPECTED_STATUS}" || fail "expected status code ${EXPECTED_STATUS} in response"
echo "${response}" | grep -q "pong" || fail "expected 'pong' in response body"

echo "==> Container logs:"
docker logs "${containerName}" 2>&1 | tail -n 12

echo
echo "SMOKE TEST PASSED against ${RUNTIME_IMAGE}"