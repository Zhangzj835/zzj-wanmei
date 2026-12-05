import { useEffect, useId, useRef, useState } from 'react'
import type { AiModelOption } from '../../../shared/types'
import { ProviderIcon } from './ProviderIcon'

export function AiModelSelect({
  id,
  value,
  options,
  disabled,
  onChange
}: {
  id?: string
  value: string
  options: AiModelOption[]
  disabled?: boolean
  onChange: (id: string) => void
}): React.JSX.Element {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.id === value) || options[0]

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
    <div className={`ai-model-select ${open ? 'ai-model-select--open' : ''}`} ref={rootRef}>
      <button
        id={id}
        type="button"
        className="ai-model-select__trigger"
        disabled={disabled || !options.length}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="ai-model-select__value">
          {selected ? (
            <>
              <ProviderIcon providerId={selected.providerId} size={18} />
              <span>{selected.label}</span>
            </>
          ) : (
            <span className="field-hint">暂无可用模型</span>
          )}
        </span>
        <span className="ai-model-select__chevron" aria-hidden>
          ▾
        </span>
      </button>
      {open ? (
        <ul id={listId} className="ai-model-select__list" role="listbox" aria-labelledby={id}>
          {options.map((m) => {
            const active = m.id === (selected?.id || '')
            return (
              <li key={m.id} role="option" aria-selected={active}>
                <button
                  type="button"
                  className={`ai-model-select__option ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    onChange(m.id)
                    setOpen(false)
                  }}
                >
                  <ProviderIcon providerId={m.providerId} size={18} />
                  <span>{m.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
