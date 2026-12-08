const path = require("path")

/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/js'],
  testMatch: ['**/*.tests.js', '**/*Tests.js'],
  coverageDirectory: 'coverage',
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/util/RequestBuilder.ts'
  ],
  coverageThreshold: {
    global: {
      branches: 50,
      functions: 70,
      lines: 70,
      statements: 70
    }
  },
  reporters: [
    'default',
    ['jest-junit', { outputDirectory: '.test_results', outputName: 'results.xml' }],
  ],
  globalSetup: '<rootDir>/scripts/globalSetup.cjs',
  setupFilesAfterEnv: ['<rootDir>/tests/js/setupJest.js']
}
