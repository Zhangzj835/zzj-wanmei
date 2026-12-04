import type { WanmeiAPI } from './index'

declare global {
  interface Window {
    wanmeiAPI: WanmeiAPI
  }
}

export {}
