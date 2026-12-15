interface AiModelInfoCardProps {
  description?: string
  features?: string[]
}

/** 选中模型后展示简介与特性 */
export function AiModelInfoCard(props: AiModelInfoCardProps): React.JSX.Element | null {
  const { description, features } = props
  if (!description && !features?.length) return null

  return (
    <div className="ai-model-info" role="note">
      {description ? <p className="ai-model-info__desc">{description}</p> : null}
      {features?.length ? (
        <ul className="ai-model-info__features">
          {features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
