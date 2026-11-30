import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative asset paths, so that the build works under GitHub Pages' /slaythed/ as anywhere else.
  base: './',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 20_000,
  },
})
