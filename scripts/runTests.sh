#!/usr/bin/env bash
resultsDir=".test_results"
mkdir -p "${resultsDir}"

# let the framework know it is under test, see: src/util/Environment.ts
export TLA_UNDER_TEST=1
export PROFILE_API=1

NODE_OPTIONS="--experimental-vm-modules" npx jest --coverage --ci 2>&1
exitCode=$?

if [ $exitCode -eq 0 ]; then
    echo
    echo "========================================="
    echo "All tests passed!"
    if [ -f "coverage/index.html" ]; then
        echo "Coverage report: coverage/index.html"
    fi
    if [ -f "${resultsDir}/results.xml" ]; then
        echo "JUnit report: ${resultsDir}/results.xml"
    fi
    echo "========================================="
fi

exit ${exitCode}
