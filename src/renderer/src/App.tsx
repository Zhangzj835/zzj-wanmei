import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './layouts/AppShell'
import { HomePage } from './pages/HomePage'
import { ResolutionPage } from './pages/ResolutionPage'
import { ClonePage } from './pages/ClonePage'
import { CompressPage } from './pages/CompressPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

export default function App(): React.JSX.Element {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="video/resolution" element={<ResolutionPage />} />
        <Route path="video/compress" element={<CompressPage />} />
        <Route path="video/clone" element={<ClonePage />} />
        <Route path="image" element={<PlaceholderPage title="图片工具" />} />
        <Route path="audio" element={<PlaceholderPage title="音频工具" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
