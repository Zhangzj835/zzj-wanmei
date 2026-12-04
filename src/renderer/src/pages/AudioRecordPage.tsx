import { useEffect, useMemo, useRef, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import type { AudioFileFormat, BatchItemResult } from '../../../shared/types'
import { baseName, formatMB } from './audioUi'
import '../styles/components.css'

type RecState = 'idle' | 'recording' | 'paused'

export function AudioRecordPage(): React.JSX.Element {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [recState, setRecState] = useState<RecState>('idle')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [level, setLevel] = useState(0)
  const [format, setFormat] = useState<AudioFileFormat>('mp3')
  const [outputDir, setOutputDir] = useState('')
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [taskId, setTaskId] = useState<string | null>(null)
  const [results, setResults] = useState<BatchItemResult[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [hasChunks, setHasChunks] = useState(false)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const audioCtxRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const rafRef = useRef<number>(0)
  const timerRef = useRef<number>(0)
  const startedAtRef = useRef(0)
  const accumulatedRef = useRef(0)

  useEffect(() => {
    void refreshDevices()
    return () => {
      stopMeter()
      stopStream()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    return window.wanmeiAPI.onTaskProgress((p) => {
      if (p.status === 'running') setTaskId(p.taskId)
      if (taskId && p.taskId !== taskId && p.status !== 'running') return
      setProgress(p.percent)
      if (p.status === 'error') {
        setMessage({ type: 'err', text: p.message || '导出失败' })
        setRunning(false)
      }
      if (p.status === 'cancelled') {
        setMessage({ type: 'err', text: '任务已取消' })
        setRunning(false)
      }
    })
  }, [taskId])

  const canExport = useMemo(
    () => hasChunks && !running && recState === 'idle',
    [hasChunks, running, recState]
  )

  async function refreshDevices(): Promise<void> {
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true })
      const list = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === 'audioinput'
      )
      setDevices(list)
      if (!deviceId && list[0]) setDeviceId(list[0].deviceId)
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : '无法访问麦克风，请检查系统权限'
      })
    }
  }

  function stopMeter(): void {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = 0
    setLevel(0)
  }

  function stopStream(): void {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    void audioCtxRef.current?.close()
    audioCtxRef.current = null
    analyserRef.current = null
  }

  function startMeter(stream: MediaStream): void {
    const ctx = new AudioContext()
    const source = ctx.createMediaStreamSource(stream)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    source.connect(analyser)
    audioCtxRef.current = ctx
    analyserRef.current = analyser
    const data = new Uint8Array(analyser.frequencyBinCount)
    const tick = (): void => {
      analyser.getByteFrequencyData(data)
      let sum = 0
      for (let i = 0; i < data.length; i++) sum += data[i]
      setLevel(Math.min(1, sum / (data.length * 180)))
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  function startTimer(): void {
    startedAtRef.current = Date.now()
    timerRef.current = window.setInterval(() => {
      setElapsedMs(accumulatedRef.current + (Date.now() - startedAtRef.current))
    }, 200)
  }

  function pauseTimer(): void {
    accumulatedRef.current += Date.now() - startedAtRef.current
    window.clearInterval(timerRef.current)
  }

  async function startRecording(): Promise<void> {
    setMessage(null)
    setResults([])
    chunksRef.current = []
    setHasChunks(false)
    accumulatedRef.current = 0
    setElapsedMs(0)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { deviceId: { exact: deviceId } } : true
      })
      streamRef.current = stream
      startMeter(stream)
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'
      const recorder = new MediaRecorder(stream, { mimeType: mime })
      mediaRecorderRef.current = recorder
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data)
          setHasChunks(true)
        }
      }
      recorder.start(500)
      setRecState('recording')
      startTimer()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : '启动录音失败'
      })
      stopStream()
      stopMeter()
    }
  }

  function pauseRecording(): void {
    const rec = mediaRecorderRef.current
    if (!rec || rec.state !== 'recording') return
    rec.pause()
    pauseTimer()
    setRecState('paused')
  }

  function resumeRecording(): void {
    const rec = mediaRecorderRef.current
    if (!rec || rec.state !== 'paused') return
    rec.resume()
    startTimer()
    setRecState('recording')
  }

  function stopRecording(): void {
    const rec = mediaRecorderRef.current
    if (!rec) return
    pauseTimer()
    window.clearInterval(timerRef.current)
    rec.onstop = () => {
      stopMeter()
      stopStream()
      mediaRecorderRef.current = null
      setRecState('idle')
      setElapsedMs(accumulatedRef.current)
    }
    if (rec.state !== 'inactive') rec.stop()
    else {
      stopMeter()
      stopStream()
      setRecState('idle')
    }
  }

  async function exportRecording(): Promise<void> {
    if (!chunksRef.current.length) {
      setMessage({ type: 'err', text: '没有可导出的录音' })
      return
    }
    setRunning(true)
    setProgress(0)
    setMessage(null)
    setResults([])
    try {
      const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
      const buffer = await blob.arrayBuffer()
      const tempPath = await window.wanmeiAPI.writeRecordingTemp({ buffer, ext: '.webm' })
      const outputPath = await window.wanmeiAPI.defaultAudioRecordPath(
        format,
        outputDir || undefined
      )
      const batch = await window.wanmeiAPI.saveRecording({
        tempInputPath: tempPath,
        outputPath,
        format,
        bitrateKbps: 192
      })
      setTaskId(batch.taskId)
      setResults(batch.results)
      setProgress(100)
      setMessage({
        type: batch.failCount === 0 ? 'ok' : 'err',
        text:
          batch.failCount === 0
            ? `已导出：${baseName(outputPath)}`
            : `导出失败：${batch.results[0]?.error || '未知错误'}`
      })
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setRunning(false)
      setTaskId(null)
    }
  }

  const revealPath = results.find((r) => r.ok && r.outputPath)?.outputPath
  const elapsedSec = (elapsedMs / 1000).toFixed(1)

  return (
    <div>
      <PageHeader
        title="录音"
        description="使用麦克风录音，导出为 MP3 / M4A / WAV。请先在系统中允许麦克风权限。"
      />
      <section className="panel">
        <div className="field" style={{ maxWidth: 420 }}>
          <label htmlFor="a-mic">麦克风</label>
          <div className="field__row">
            <select
              id="a-mic"
              value={deviceId}
              disabled={recState !== 'idle'}
              onChange={(e) => setDeviceId(e.target.value)}
            >
              {devices.length === 0 ? <option value="">未检测到设备</option> : null}
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `麦克风 ${d.deviceId.slice(0, 6)}`}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn--ghost" onClick={() => void refreshDevices()}>
              刷新
            </button>
          </div>
        </div>

        <div className="field">
          <label>电平</label>
          <div
            style={{
              height: 10,
              background: 'var(--color-muted, #E2E8F0)',
              borderRadius: 999,
              overflow: 'hidden',
              maxWidth: 360
            }}
          >
            <div
              style={{
                width: `${Math.round(level * 100)}%`,
                height: '100%',
                background: 'var(--color-accent, #0D9488)',
                transition: 'width 80ms linear'
              }}
            />
          </div>
          <p className="field-hint">已录 {elapsedSec} 秒</p>
        </div>

        <div className="actions">
          {recState === 'idle' ? (
            <button type="button" className="btn btn--primary" onClick={() => void startRecording()}>
              开始录音
            </button>
          ) : null}
          {recState === 'recording' ? (
            <>
              <button type="button" className="btn btn--secondary" onClick={pauseRecording}>
                暂停
              </button>
              <button type="button" className="btn btn--ghost" onClick={stopRecording}>
                停止
              </button>
            </>
          ) : null}
          {recState === 'paused' ? (
            <>
              <button type="button" className="btn btn--primary" onClick={resumeRecording}>
                继续
              </button>
              <button type="button" className="btn btn--ghost" onClick={stopRecording}>
                停止
              </button>
            </>
          ) : null}
        </div>

        <div className="field__row" style={{ gap: 16, flexWrap: 'wrap', marginTop: 16 }}>
          <div className="field" style={{ maxWidth: 180, margin: 0 }}>
            <label>导出格式</label>
            <select
              value={format}
              disabled={running}
              onChange={(e) => setFormat(e.target.value as AudioFileFormat)}
            >
              <option value="mp3">MP3</option>
              <option value="m4a">M4A</option>
              <option value="wav">WAV</option>
              <option value="flac">FLAC</option>
              <option value="ogg">OGG</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label>输出目录（可选，默认音乐文件夹）</label>
          <div className="field__row">
            <input type="text" value={outputDir} readOnly placeholder="系统「音乐」目录" />
            <button
              type="button"
              className="btn btn--secondary"
              onClick={async () => {
                const dir = await window.wanmeiAPI.openDirectoryDialog()
                if (dir) setOutputDir(dir)
              }}
            >
              选择目录
            </button>
          </div>
        </div>

        {running ? <ProgressBar value={progress} label="正在导出…" /> : null}

        <div className="actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canExport}
            onClick={() => void exportRecording()}
          >
            导出录音
          </button>
          {revealPath ? (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => void window.wanmeiAPI.showItemInFolder(revealPath)}
            >
              打开输出位置
            </button>
          ) : null}
        </div>

        {message ? (
          <div className={`status status--${message.type === 'ok' ? 'ok' : 'err'}`}>{message.text}</div>
        ) : null}
        {results.length > 0 ? (
          <ul className="file-list" style={{ marginTop: 16 }}>
            {results.map((r) => (
              <li key={r.outputPath || r.inputPath} className="file-list__item">
                <div className="file-list__main">
                  <div className="file-list__name">
                    {r.outputPath ? baseName(r.outputPath) : '录音'}
                  </div>
                  <div className="file-list__meta">
                    {r.ok ? formatMB(r.sizeAfter || 0) : `失败：${r.error}`}
                  </div>
                </div>
                <span className={`tag ${r.ok ? 'tag--ok' : 'tag--err'}`}>{r.ok ? '成功' : '失败'}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  )
}
