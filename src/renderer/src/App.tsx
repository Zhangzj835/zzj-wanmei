import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './layouts/AppShell'
import { HomePage } from './pages/HomePage'
import { ResolutionPage } from './pages/ResolutionPage'
import { ClonePage } from './pages/ClonePage'
import { CompressPage } from './pages/CompressPage'
import { ExtractAudioPage } from './pages/ExtractAudioPage'
import { RemoveAudioPage } from './pages/RemoveAudioPage'
import { TrimPage } from './pages/TrimPage'
import { ConvertPage } from './pages/ConvertPage'
import { ThumbnailPage } from './pages/ThumbnailPage'
import { ImageConvertPage } from './pages/ImageConvertPage'
import { ImageCompressPage } from './pages/ImageCompressPage'
import { ImageRotatePage } from './pages/ImageRotatePage'
import { ImageResizePage } from './pages/ImageResizePage'
import { ImageWatermarkPage } from './pages/ImageWatermarkPage'
import { ImageCropPage } from './pages/ImageCropPage'
import { ImageLogoWatermarkPage } from './pages/ImageLogoWatermarkPage'
import { ImageStripExifPage } from './pages/ImageStripExifPage'
import { ImageCollagePage } from './pages/ImageCollagePage'
import { ImageCutoutPage } from './pages/ImageCutoutPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

export default function App(): React.JSX.Element {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="video/resolution" element={<ResolutionPage />} />
        <Route path="video/compress" element={<CompressPage />} />
        <Route path="video/clone" element={<ClonePage />} />
        <Route path="video/extract-audio" element={<ExtractAudioPage />} />
        <Route path="video/remove-audio" element={<RemoveAudioPage />} />
        <Route path="video/trim" element={<TrimPage />} />
        <Route path="video/convert" element={<ConvertPage />} />
        <Route path="video/thumbnail" element={<ThumbnailPage />} />
        <Route path="image" element={<Navigate to="/image/convert" replace />} />
        <Route path="image/convert" element={<ImageConvertPage />} />
        <Route path="image/compress" element={<ImageCompressPage />} />
        <Route path="image/rotate" element={<ImageRotatePage />} />
        <Route path="image/resize" element={<ImageResizePage />} />
        <Route path="image/crop" element={<ImageCropPage />} />
        <Route path="image/watermark" element={<ImageWatermarkPage />} />
        <Route path="image/logo-watermark" element={<ImageLogoWatermarkPage />} />
        <Route path="image/strip-exif" element={<ImageStripExifPage />} />
        <Route path="image/collage" element={<ImageCollagePage />} />
        <Route path="image/cutout" element={<ImageCutoutPage />} />
        <Route path="audio" element={<PlaceholderPage title="音频工具" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
