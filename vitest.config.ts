import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Component and unit tests: jsdom, the API mocked per test (no server, no database).
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    restoreMocks: true,
    // Lets Testing Library unmount between tests (tests still import describe/it/expect explicitly).
    globals: true,
  },
})
