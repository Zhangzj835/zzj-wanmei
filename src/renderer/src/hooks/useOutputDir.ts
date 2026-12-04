import { useEffect, useState } from 'react'

/** 初始化为设置里的默认输出目录；可手动改/清除 */
export function useOutputDir(): {
  outputDir: string
  setOutputDir: (dir: string) => void
  pickOutputDir: () => Promise<void>
  clearOutputDir: () => void
} {
  const [outputDir, setOutputDir] = useState('')

  useEffect(() => {
    void window.wanmeiAPI.getUserSettings().then((s) => {
      if (s.defaultOutputDir) setOutputDir(s.defaultOutputDir)
    })
  }, [])

  async function pickOutputDir(): Promise<void> {
    const dir = await window.wanmeiAPI.openDirectoryDialog()
    if (dir) setOutputDir(dir)
  }

  function clearOutputDir(): void {
    setOutputDir('')
  }

  return { outputDir, setOutputDir, pickOutputDir, clearOutputDir }
}
