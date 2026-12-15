import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'src/main/services/ai/**/*.test.ts',
      'src/main/services/workflow/**/*.test.ts',
      'src/shared/**/*.test.ts'
    ],
    testTimeout: 30_000
  }
})
