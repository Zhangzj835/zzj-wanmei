import ReactMarkdown from 'react-markdown'

export function MarkdownPreview(props: {
  source: string
  className?: string
}): React.JSX.Element {
  const { source, className } = props
  return (
    <div className={`md-preview${className ? ` ${className}` : ''}`}>
      <ReactMarkdown>{source}</ReactMarkdown>
    </div>
  )
}
