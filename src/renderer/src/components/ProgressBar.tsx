interface ProgressBarProps {
  value: number
  label?: string
}

export function ProgressBar({ value, label }: ProgressBarProps): React.JSX.Element {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className="progress" role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
      {label ? <div className="progress__label">{label}</div> : null}
      <div className="progress__track">
        <div className="progress__fill" style={{ width: `${clamped}%` }} />
      </div>
      <div className="progress__value">{clamped}%</div>
    </div>
  )
}
