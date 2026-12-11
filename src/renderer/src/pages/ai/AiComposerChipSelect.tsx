import { useEffect, useId, useRef, useState } from 'react'

export type AiComposerChipOption = { id: string; label: string }

/**
 * 栏内 pill 芯片下拉：向上弹出，避免贴底被裁切。
 */
export function AiComposerChipSelect(props: {
  id?: string
  /** 芯片展示文案（通常为当前选项 label） */
  label: string
  options: AiComposerChipOption[]
  value: string
  onChange: (id: string) => void
  disabled?: boolean
  title?: string
}): React.JSX.Element {
  const { id, label, options, value, onChange, disabled, title } = props
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent): void {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div
      className={`ai-composer-chip-select${open ? ' is-open' : ''}`}
      ref={rootRef}
      title={title}
    >
      <button
        id={id}
        type="button"
        className={`ai-composer__param-chip${open ? ' is-open' : ''}`}
        disabled={disabled || !options.length}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="ai-composer__param-chip-text">{label}</span>
        <span className="ai-composer__chevron" aria-hidden>
          ▾
        </span>
      </button>
      {open ? (
        <ul id={listId} className="ai-composer-chip-select__list" role="listbox" aria-labelledby={id}>
          {options.map((opt) => {
            const active = opt.id === value
            return (
              <li key={opt.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  className={`ai-composer-chip-select__option${active ? ' is-active' : ''}`}
                  onClick={() => {
                    onChange(opt.id)
                    setOpen(false)
                  }}
                >
                  {opt.label}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
