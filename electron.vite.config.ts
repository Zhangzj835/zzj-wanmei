import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        '@': resolve('src/renderer/src')
      }
    },
    plugins: [react()],
    server: {
      // 固定端口，便于浏览器打开 http://localhost:5175/
      port: 5175,
      strictPort: true,
      // 同时监听 IPv4，避免仅绑 ::1 时 127.0.0.1 打不开
      host: true
    }
  }
})
