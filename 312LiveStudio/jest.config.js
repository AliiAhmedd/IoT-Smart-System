// jest.config.js
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js', '**/__tests__/**/*.js', '**/tests/*.js'],
  collectCoverageFrom: [
    'backend/db/dao/**/*.js',
    'backend/db/**/*.js',
    '!**/node_modules/**',
    '!**/dist/**'
  ],
  coverageThreshold: {
    global: {
      statements: 50,
      branches: 50,
      functions: 50,
      lines: 50
    }
  },
  testTimeout: 10000,
  verbose: true,
  bail: false
};
