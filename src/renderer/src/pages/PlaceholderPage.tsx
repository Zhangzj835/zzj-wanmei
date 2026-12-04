import { PageHeader } from '../components/PageHeader'
import '../styles/components.css'

interface PlaceholderPageProps {
  title: string
}

export function PlaceholderPage({ title }: PlaceholderPageProps): React.JSX.Element {
  return (
    <div>
      <PageHeader title={title} description="该模块将在后续版本开放，当前仅预留导航入口。" />
      <div className="panel">
        <p style={{ margin: 0, color: 'var(--color-muted-foreground)' }}>敬请期待。</p>
      </div>
    </div>
  )
}
