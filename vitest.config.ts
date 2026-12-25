import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/interfaces/http/index.ts'],
      thresholds: {
        lines: 75,
        statements: 75,
        functions: 75,
        branches: 70
      }
    }
  }
});
