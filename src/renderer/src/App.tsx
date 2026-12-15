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
import { VideoCropPage } from './pages/VideoCropPage'
import { VideoRotatePage } from './pages/VideoRotatePage'
import { VideoConcatPage } from './pages/VideoConcatPage'
import { VideoWatermarkPage } from './pages/VideoWatermarkPage'
import { VideoGifPage } from './pages/VideoGifPage'
import { SettingsPage } from './pages/SettingsPage'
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
import { AudioConvertPage } from './pages/AudioConvertPage'
import { AudioCompressPage } from './pages/AudioCompressPage'
import { AudioTrimPage } from './pages/AudioTrimPage'
import { AudioMergePage } from './pages/AudioMergePage'
import { AudioVolumePage } from './pages/AudioVolumePage'
import { AudioSpeedPage } from './pages/AudioSpeedPage'
import { AudioEqPage } from './pages/AudioEqPage'
import { AudioReplaceTrackPage } from './pages/AudioReplaceTrackPage'
import { AudioMixPage } from './pages/AudioMixPage'
import { AudioDenoisePage } from './pages/AudioDenoisePage'
import { AudioCoverPage } from './pages/AudioCoverPage'
import { AudioRecordPage } from './pages/AudioRecordPage'
import { AiScriptPage } from './pages/AiScriptPage'
import { AiImageGenPage } from './pages/AiImageGenPage'
import { AiAudioGenPage } from './pages/AiAudioGenPage'
import { AiVideoGenPage } from './pages/AiVideoGenPage'
import { AiDewatermarkPage } from './pages/AiDewatermarkPage'
import { WorkflowListPage } from './pages/workflow/WorkflowListPage'
import { WorkflowCanvasPage } from './pages/workflow/WorkflowCanvasPage'
import { WorkflowRunsPage } from './pages/workflow/WorkflowRunsPage'

export default function App(): React.JSX.Element {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="video" element={<Navigate to="/ai/video" replace />} />
        <Route path="video/resolution" element={<ResolutionPage />} />
        <Route path="video/compress" element={<CompressPage />} />
        <Route path="video/clone" element={<ClonePage />} />
        <Route path="video/extract-audio" element={<ExtractAudioPage />} />
        <Route path="video/remove-audio" element={<RemoveAudioPage />} />
        <Route path="video/trim" element={<TrimPage />} />
        <Route path="video/convert" element={<ConvertPage />} />
        <Route path="video/thumbnail" element={<ThumbnailPage />} />
        <Route path="video/crop" element={<VideoCropPage />} />
        <Route path="video/rotate" element={<VideoRotatePage />} />
        <Route path="video/concat" element={<VideoConcatPage />} />
        <Route path="video/watermark" element={<VideoWatermarkPage />} />
        <Route path="video/gif" element={<VideoGifPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="image" element={<Navigate to="/ai/image" replace />} />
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
        <Route path="audio" element={<Navigate to="/ai/audio" replace />} />
        <Route path="copy" element={<Navigate to="/ai/script" replace />} />
        <Route path="audio/convert" element={<AudioConvertPage />} />
        <Route path="audio/compress" element={<AudioCompressPage />} />
        <Route path="audio/trim" element={<AudioTrimPage />} />
        <Route path="audio/merge" element={<AudioMergePage />} />
        <Route path="audio/volume" element={<AudioVolumePage />} />
        <Route path="audio/speed" element={<AudioSpeedPage />} />
        <Route path="audio/eq" element={<AudioEqPage />} />
        <Route path="audio/replace-track" element={<AudioReplaceTrackPage />} />
        <Route path="audio/mix" element={<AudioMixPage />} />
        <Route path="audio/denoise" element={<AudioDenoisePage />} />
        <Route path="audio/cover" element={<AudioCoverPage />} />
        <Route path="audio/record" element={<AudioRecordPage />} />
        <Route path="ai" element={<Navigate to="/ai/script" replace />} />
        <Route path="ai/script/image" element={<AiScriptPage kind="image" />} />
        <Route path="ai/script/audio" element={<AiScriptPage kind="audio" />} />
        <Route path="ai/script" element={<AiScriptPage kind="video" />} />
        <Route path="ai/chat" element={<AiScriptPage kind="chat" />} />
        <Route path="ai/image" element={<AiImageGenPage />} />
        <Route path="ai/audio" element={<AiAudioGenPage />} />
        <Route path="ai/video" element={<AiVideoGenPage />} />
        <Route path="ai/dewatermark" element={<AiDewatermarkPage />} />
        <Route path="workflow" element={<WorkflowListPage />} />
        <Route path="workflow/runs" element={<WorkflowRunsPage />} />
        <Route path="workflow/:id" element={<WorkflowCanvasPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
