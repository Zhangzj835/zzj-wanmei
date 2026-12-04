import { useCallback, useState } from 'react'
import { pathsFromFileList } from '../utils/filePaths'

interface FileDropZoneProps {
  label: string
  hint?: string
  count: number
  disabled?: boolean
  onPick: () => void
  onPaths: (paths: string[]) => void
  pickLabel?: string
}

export function FileDropZone({
  label,
  hint = '可拖拽文件到此处，或点击选择',
  count,
  disabled,
  onPick,
  onPaths,
  pickLabel = '选择文件'
}: FileDropZoneProps): React.JSX.Element {
  const [dragging, setDragging] = useState(false)

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(true)
  }, [])

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(false)
  }, [])

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setDragging(false)
      if (disabled) return
      const paths = pathsFromFileList(e.dataTransfer.files)
      if (paths.length) onPaths(paths)
    },
    [disabled, onPaths]
  )

  return (
    <div className="field">
      <label>{label}</label>
      <div
        className={`drop-zone${dragging ? ' drop-zone--active' : ''}${disabled ? ' drop-zone--disabled' : ''}`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <div className="field__row">
          <button
            type="button"
            className="btn btn--secondary"
            disabled={disabled}
            onClick={onPick}
          >
            {pickLabel}
          </button>
          <span className="field-hint">已选 {count} 个 · {hint}</span>
        </div>
      </div>
    </div>
  )
}
