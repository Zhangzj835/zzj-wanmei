import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AiDewatermarkMark, AiDewatermarkPoint } from '../../../../shared/types'
import {
  clamp,
  markCenter,
  normalizeRotation,
  pointsBounds,
  thinPoints
} from '../../../../shared/dewatermark-marks'
import { toMediaSrc } from '../../utils/mediaSrc'

export type DewatermarkTool = 'rect' | 'pencil' | 'select'

interface Props {
  mediaPath: string
  mediaKind: 'video' | 'image'
  mediaWidth: number
  mediaHeight: number
  marks: AiDewatermarkMark[]
  onChange: (marks: AiDewatermarkMark[]) => void
  disabled?: boolean
}

interface ContentBox {
  left: number
  top: number
  width: number
  height: number
}

type Corner = 'nw' | 'ne' | 'sw' | 'se'

type DragMode =
  | { type: 'draw-rect'; start: AiDewatermarkPoint }
  | { type: 'draw-pencil'; points: AiDewatermarkPoint[] }
  | { type: 'move'; id: string; start: AiDewatermarkPoint; snapshot: AiDewatermarkMark }
  | {
      type: 'resize'
      id: string
      corner: Corner
      snapshot: AiDewatermarkMark
    }
  | { type: 'rotate'; id: string; snapshot: AiDewatermarkMark }

function newId(): string {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function containBox(
  containerW: number,
  containerH: number,
  mediaW: number,
  mediaH: number
): ContentBox {
  if (containerW <= 0 || containerH <= 0 || mediaW <= 0 || mediaH <= 0) {
    return { left: 0, top: 0, width: 0, height: 0 }
  }
  const scale = Math.min(containerW / mediaW, containerH / mediaH)
  const width = mediaW * scale
  const height = mediaH * scale
  return {
    left: (containerW - width) / 2,
    top: (containerH - height) / 2,
    width,
    height
  }
}

function rotatePoint(
  p: AiDewatermarkPoint,
  center: AiDewatermarkPoint,
  deg: number
): AiDewatermarkPoint {
  const rad = (deg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const dx = p.x - center.x
  const dy = p.y - center.y
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos
  }
}

const MIN_DRAFT = 2

export function DewatermarkRegionEditor(props: Props): React.JSX.Element {
  const { mediaPath, mediaKind, mediaWidth, mediaHeight, marks, onChange, disabled } = props
  const stageRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const marksRef = useRef(marks)
  marksRef.current = marks

  const [tool, setTool] = useState<DewatermarkTool>('rect')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [box, setBox] = useState<ContentBox>({ left: 0, top: 0, width: 0, height: 0 })
  const [draftRect, setDraftRect] = useState<AiDewatermarkMark | null>(null)
  const [draftPencil, setDraftPencil] = useState<AiDewatermarkPoint[] | null>(null)
  const [strokePx, setStrokePx] = useState(12)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const dragRef = useRef<DragMode | null>(null)

  const scale = box.width > 0 ? box.width / mediaWidth : 1
  const selected = useMemo(
    () => marks.find((m) => m.id === selectedId) ?? null,
    [marks, selectedId]
  )

  const measure = useCallback(() => {
    const stage = stageRef.current
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    setBox(containBox(rect.width, rect.height, mediaWidth, mediaHeight))
  }, [mediaWidth, mediaHeight])

  useEffect(() => {
    measure()
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(stage)
    return () => ro.disconnect()
  }, [measure, mediaPath])

  useEffect(() => {
    const suggested = Math.max(8, Math.round(Math.min(mediaWidth, mediaHeight) * 0.012))
    setStrokePx(suggested)
  }, [mediaWidth, mediaHeight])

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (disabled) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!selectedId) return
        const tag = (e.target as HTMLElement | null)?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
        e.preventDefault()
        const next = marksRef.current.filter((m) => m.id !== selectedId)
        marksRef.current = next
        onChange(next)
        setSelectedId(null)
      }
      if (e.key === 'Escape') {
        setSelectedId(null)
        setDraftRect(null)
        setDraftPencil(null)
        dragRef.current = null
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [disabled, onChange, selectedId])

  function replaceMarks(next: AiDewatermarkMark[]): void {
    marksRef.current = next
    onChange(next)
  }

  function updateMark(id: string, nextMark: AiDewatermarkMark): void {
    replaceMarks(marksRef.current.map((m) => (m.id === id ? nextMark : m)))
  }

  function clientToMedia(clientX: number, clientY: number): AiDewatermarkPoint | null {
    const stage = stageRef.current
    if (!stage || box.width <= 0) return null
    const rect = stage.getBoundingClientRect()
    const x = ((clientX - rect.left - box.left) / box.width) * mediaWidth
    const y = ((clientY - rect.top - box.top) / box.height) * mediaHeight
    if (x < -2 || y < -2 || x > mediaWidth + 2 || y > mediaHeight + 2) return null
    return {
      x: clamp(x, 0, mediaWidth),
      y: clamp(y, 0, mediaHeight)
    }
  }

  function mediaToScreen(p: AiDewatermarkPoint): AiDewatermarkPoint {
    return {
      x: box.left + (p.x / mediaWidth) * box.width,
      y: box.top + (p.y / mediaHeight) * box.height
    }
  }

  function hitTest(p: AiDewatermarkPoint): string | null {
    const list = marksRef.current
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i]
      const c = markCenter(m)
      const local = rotatePoint(p, c, -(m.rotation ?? 0))
      if (
        local.x >= m.x &&
        local.x <= m.x + m.width &&
        local.y >= m.y &&
        local.y <= m.y + m.height
      ) {
        return m.id
      }
    }
    return null
  }

  function getHandleHits(
    mark: AiDewatermarkMark
  ): Array<{ kind: Corner | 'rotate'; point: AiDewatermarkPoint }> {
    const c = markCenter(mark)
    const rot = mark.rotation ?? 0
    const corners: Array<{ kind: Corner; local: AiDewatermarkPoint }> = [
      { kind: 'nw', local: { x: mark.x, y: mark.y } },
      { kind: 'ne', local: { x: mark.x + mark.width, y: mark.y } },
      { kind: 'sw', local: { x: mark.x, y: mark.y + mark.height } },
      { kind: 'se', local: { x: mark.x + mark.width, y: mark.y + mark.height } }
    ]
    const out: Array<{ kind: Corner | 'rotate'; point: AiDewatermarkPoint }> = corners.map(
      (h) => ({
        kind: h.kind,
        point: rotatePoint(h.local, c, rot)
      })
    )
    out.push({
      kind: 'rotate',
      point: rotatePoint({ x: mark.x + mark.width / 2, y: mark.y - 28 / scale }, c, rot)
    })
    return out
  }

  function onPointerDown(e: React.PointerEvent): void {
    if (disabled) return
    const p = clientToMedia(e.clientX, e.clientY)
    if (!p) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)

    if (mediaKind === 'video' && videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause()
      setPlaying(false)
    }

    if (tool === 'rect') {
      dragRef.current = { type: 'draw-rect', start: p }
      setDraftRect({
        id: 'draft',
        kind: 'rect',
        x: p.x,
        y: p.y,
        width: MIN_DRAFT,
        height: MIN_DRAFT,
        rotation: 0
      })
      setSelectedId(null)
      return
    }

    if (tool === 'pencil') {
      dragRef.current = { type: 'draw-pencil', points: [p] }
      setDraftPencil([p])
      setSelectedId(null)
      return
    }

    const current = marksRef.current.find((m) => m.id === selectedId)
    if (current && current.kind === 'rect') {
      const stageRect = stageRef.current!.getBoundingClientRect()
      for (const h of getHandleHits(current)) {
        const s = mediaToScreen(h.point)
        if (Math.hypot(e.clientX - (stageRect.left + s.x), e.clientY - (stageRect.top + s.y)) <= 12) {
          if (h.kind === 'rotate') {
            dragRef.current = { type: 'rotate', id: current.id, snapshot: current }
            return
          }
          dragRef.current = {
            type: 'resize',
            id: current.id,
            corner: h.kind,
            snapshot: current
          }
          return
        }
      }
    }

    const hit = hitTest(p)
    if (hit) {
      const mark = marksRef.current.find((m) => m.id === hit)!
      setSelectedId(hit)
      dragRef.current = { type: 'move', id: hit, start: p, snapshot: mark }
    } else {
      setSelectedId(null)
      dragRef.current = null
    }
  }

  function onPointerMove(e: React.PointerEvent): void {
    const drag = dragRef.current
    if (!drag || disabled) return
    const p = clientToMedia(e.clientX, e.clientY)
    if (!p) return

    if (drag.type === 'draw-rect') {
      const x = Math.min(drag.start.x, p.x)
      const y = Math.min(drag.start.y, p.y)
      const width = Math.max(MIN_DRAFT, Math.abs(p.x - drag.start.x))
      const height = Math.max(MIN_DRAFT, Math.abs(p.y - drag.start.y))
      setDraftRect({ id: 'draft', kind: 'rect', x, y, width, height, rotation: 0 })
      return
    }

    if (drag.type === 'draw-pencil') {
      const next = thinPoints([...drag.points, p], 2)
      drag.points = next
      setDraftPencil(next)
      return
    }

    if (drag.type === 'move') {
      const dx = p.x - drag.start.x
      const dy = p.y - drag.start.y
      const base = drag.snapshot
      if (base.kind === 'pencil' && base.points) {
        updateMark(drag.id, {
          ...base,
          x: base.x + dx,
          y: base.y + dy,
          points: base.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy }))
        })
      } else {
        updateMark(drag.id, { ...base, x: base.x + dx, y: base.y + dy })
      }
      return
    }

    if (drag.type === 'resize') {
      const m = drag.snapshot
      const c = markCenter(m)
      const local = rotatePoint(p, c, -(m.rotation ?? 0))
      let { x, y, width, height } = m
      const right = x + width
      const bottom = y + height
      if (drag.corner.includes('w')) {
        x = Math.min(local.x, right - MIN_DRAFT)
        width = right - x
      }
      if (drag.corner.includes('e')) {
        width = Math.max(MIN_DRAFT, local.x - x)
      }
      if (drag.corner.includes('n')) {
        y = Math.min(local.y, bottom - MIN_DRAFT)
        height = bottom - y
      }
      if (drag.corner.includes('s')) {
        height = Math.max(MIN_DRAFT, local.y - y)
      }
      const next: AiDewatermarkMark = { ...m, x, y, width, height }
      const newC = markCenter(next)
      next.x += c.x - newC.x
      next.y += c.y - newC.y
      updateMark(drag.id, next)
      return
    }

    if (drag.type === 'rotate') {
      const c = markCenter(drag.snapshot)
      const ang = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI
      updateMark(drag.id, { ...drag.snapshot, rotation: normalizeRotation(ang + 90) })
    }
  }

  function onPointerUp(): void {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return

    if (drag.type === 'draw-rect' && draftRect) {
      if (draftRect.width >= 4 && draftRect.height >= 4) {
        const mark: AiDewatermarkMark = { ...draftRect, id: newId() }
        replaceMarks([...marksRef.current, mark])
        setSelectedId(mark.id)
        setTool('select')
      }
      setDraftRect(null)
      return
    }

    if (drag.type === 'draw-pencil' && draftPencil && draftPencil.length >= 2) {
      const pts = thinPoints(draftPencil, 2)
      const bounds = pointsBounds(pts)
      if (bounds) {
        const mark: AiDewatermarkMark = {
          id: newId(),
          kind: 'pencil',
          ...bounds,
          rotation: 0,
          points: pts,
          strokeWidth: strokePx
        }
        replaceMarks([...marksRef.current, mark])
        setSelectedId(mark.id)
        setTool('select')
      }
      setDraftPencil(null)
    }
  }

  const overlayMarks = draftRect ? [...marks, draftRect] : marks
  const src = toMediaSrc(mediaPath)

  return (
    <div className={`dw-editor${disabled ? ' dw-editor--disabled' : ''}`}>
      <div className="dw-editor__toolbar">
        <div className="dw-editor__tools" role="toolbar" aria-label="标记工具">
          <button
            type="button"
            className={`btn btn--secondary${tool === 'rect' ? ' is-active' : ''}`}
            disabled={disabled}
            onClick={() => setTool('rect')}
          >
            矩形框选
          </button>
          <button
            type="button"
            className={`btn btn--secondary${tool === 'pencil' ? ' is-active' : ''}`}
            disabled={disabled}
            onClick={() => setTool('pencil')}
          >
            铅笔框选
          </button>
          <button
            type="button"
            className={`btn btn--secondary${tool === 'select' ? ' is-active' : ''}`}
            disabled={disabled}
            onClick={() => setTool('select')}
          >
            选择/旋转
          </button>
        </div>
        {tool === 'pencil' ? (
          <label className="dw-editor__stroke">
            笔宽
            <input
              type="range"
              min={4}
              max={48}
              value={strokePx}
              disabled={disabled}
              onChange={(e) => setStrokePx(Number(e.target.value) || 12)}
            />
            <span>{strokePx}px</span>
          </label>
        ) : null}
        <div className="dw-editor__actions">
          <button
            type="button"
            className="btn btn--ghost"
            disabled={disabled || !selectedId}
            onClick={() => {
              if (!selectedId) return
              replaceMarks(marksRef.current.filter((m) => m.id !== selectedId))
              setSelectedId(null)
            }}
          >
            删除选中
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={disabled || marks.length === 0}
            onClick={() => {
              replaceMarks([])
              setSelectedId(null)
            }}
          >
            清空标记
          </button>
        </div>
      </div>

      <div className="dw-editor__body">
        <div className="dw-editor__preview">
          <div
            ref={stageRef}
            className={`dw-editor__stage dw-editor__stage--${tool}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {mediaKind === 'video' ? (
              <video
                ref={videoRef}
                className="dw-editor__media"
                src={src}
                playsInline
                onLoadedMetadata={(e) => {
                  measure()
                  setDuration(e.currentTarget.duration || 0)
                }}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
              />
            ) : (
              <img
                className="dw-editor__media"
                src={src}
                alt="去水印预览"
                onLoad={measure}
                draggable={false}
              />
            )}

            <svg className="dw-editor__overlay" width="100%" height="100%">
              {overlayMarks.map((m) => {
                const active = m.id === selectedId || m.id === 'draft'
                const c = markCenter(m)
                const rot = m.rotation ?? 0
                if (m.kind === 'pencil' && m.points && m.points.length >= 2) {
                  const pts = m.points.map((pt) => {
                    const s = mediaToScreen(pt)
                    return `${s.x},${s.y}`
                  })
                  const stroke = (m.strokeWidth || strokePx) * scale
                  const sc = mediaToScreen(c)
                  return (
                    <g key={m.id} transform={`rotate(${rot} ${sc.x} ${sc.y})`}>
                      <polyline
                        points={pts.join(' ')}
                        fill="none"
                        stroke={active ? 'rgba(15,118,110,0.95)' : 'rgba(220,38,38,0.85)'}
                        strokeWidth={Math.max(2, stroke)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  )
                }
                const tl = mediaToScreen({ x: m.x, y: m.y })
                const w = m.width * scale
                const h = m.height * scale
                const sc = mediaToScreen(c)
                return (
                  <g key={m.id} transform={`rotate(${rot} ${sc.x} ${sc.y})`}>
                    <rect
                      x={tl.x}
                      y={tl.y}
                      width={w}
                      height={h}
                      fill={active ? 'rgba(15,118,110,0.22)' : 'rgba(220,38,38,0.18)'}
                      stroke={active ? 'rgba(15,118,110,0.95)' : 'rgba(220,38,38,0.9)'}
                      strokeWidth={active ? 2 : 1.5}
                      strokeDasharray={m.id === 'draft' ? '6 4' : undefined}
                    />
                  </g>
                )
              })}

              {draftPencil && draftPencil.length >= 1 ? (
                <polyline
                  points={draftPencil
                    .map((pt) => {
                      const s = mediaToScreen(pt)
                      return `${s.x},${s.y}`
                    })
                    .join(' ')}
                  fill="none"
                  stroke="rgba(15,118,110,0.95)"
                  strokeWidth={Math.max(2, strokePx * scale)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {selected && selected.kind === 'rect' && tool === 'select'
                ? getHandleHits(selected).map((h) => {
                    const s = mediaToScreen(h.point)
                    if (h.kind === 'rotate') {
                      const c = mediaToScreen(markCenter(selected))
                      return (
                        <g key="rotate">
                          <line
                            x1={c.x}
                            y1={c.y}
                            x2={s.x}
                            y2={s.y}
                            stroke="rgba(15,118,110,0.7)"
                            strokeWidth={1}
                          />
                          <circle
                            cx={s.x}
                            cy={s.y}
                            r={6}
                            fill="#0f766e"
                            stroke="#fff"
                            strokeWidth={2}
                          />
                        </g>
                      )
                    }
                    return (
                      <rect
                        key={h.kind}
                        x={s.x - 5}
                        y={s.y - 5}
                        width={10}
                        height={10}
                        fill="#fff"
                        stroke="#0f766e"
                        strokeWidth={1.5}
                      />
                    )
                  })
                : null}
            </svg>
          </div>

          {mediaKind === 'video' ? (
            <div className="dw-editor__playback">
              <button
                type="button"
                className="btn btn--secondary"
                disabled={disabled}
                onClick={() => {
                  const v = videoRef.current
                  if (!v) return
                  if (v.paused) void v.play()
                  else v.pause()
                }}
              >
                {playing ? '暂停' : '播放'}
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, duration)}
                step={0.05}
                value={Math.min(currentTime, duration || 0)}
                disabled={disabled || duration <= 0}
                onChange={(e) => {
                  const t = Number(e.target.value) || 0
                  const v = videoRef.current
                  if (v) v.currentTime = t
                  setCurrentTime(t)
                }}
              />
              <span className="dw-editor__time">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>
          ) : null}
        </div>

        <aside className="dw-editor__list">
          <div className="dw-editor__list-title">标记列表（{marks.length}）</div>
          {marks.length === 0 ? (
            <p className="field-hint">
              在画面上拖拽矩形，或用铅笔描出水印轮廓；切换到「选择/旋转」可移动、缩放与旋转。
            </p>
          ) : (
            <ul>
              {marks.map((m, i) => (
                <li key={m.id}>
                  <button
                    type="button"
                    className={`dw-editor__list-item${m.id === selectedId ? ' is-active' : ''}`}
                    disabled={disabled}
                    onClick={() => {
                      setSelectedId(m.id)
                      setTool('select')
                    }}
                  >
                    <span>
                      #{i + 1} {m.kind === 'rect' ? '矩形' : '铅笔'}
                    </span>
                    <span className="dw-editor__list-meta">
                      {Math.round(m.width)}×{Math.round(m.height)}
                      {m.rotation ? ` · ${Math.round(m.rotation)}°` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selected ? (
            <div className="dw-editor__selected">
              <label htmlFor="dw-rot">旋转角度</label>
              <div className="field__row">
                <input
                  id="dw-rot"
                  type="range"
                  min={-180}
                  max={180}
                  value={Math.round(selected.rotation ?? 0)}
                  disabled={disabled}
                  onChange={(e) => {
                    const rotation = normalizeRotation(Number(e.target.value) || 0)
                    updateMark(selected.id, { ...selected, rotation })
                  }}
                />
                <input
                  type="number"
                  min={-180}
                  max={180}
                  value={Math.round(selected.rotation ?? 0)}
                  disabled={disabled}
                  style={{ width: 72 }}
                  onChange={(e) => {
                    const rotation = normalizeRotation(Number(e.target.value) || 0)
                    updateMark(selected.id, { ...selected, rotation })
                  }}
                />
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const s = Math.floor(sec % 60)
  const m = Math.floor(sec / 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
