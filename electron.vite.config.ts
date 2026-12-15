import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    // onnxruntime-node 含原生 .node，必须外置，否则动态 require bin/napi-v3 会失败
    plugins: [
      externalizeDepsPlugin({
        include: ['onnxruntime-node', 'onnxruntime-common', 'sharp']
      })
    ],
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/main/index.ts'),
          'lama-worker': resolve('src/main/services/ai/lama-worker.ts'),
          'local-image-worker': resolve('src/main/services/ai/local-image-worker.ts')
        },
        external: ['onnxruntime-node', 'onnxruntime-common']
      }
    }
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
