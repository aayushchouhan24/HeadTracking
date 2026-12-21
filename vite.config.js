import { defineConfig } from 'vite'
import glsl from 'vite-plugin-glsl'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [
    glsl(),
    tailwindcss()
  ]
})
