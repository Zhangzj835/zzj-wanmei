import type { SVGProps } from 'react'

export type ShellIconName =
  | 'overview'
  | 'video'
  | 'image'
  | 'audio'
  | 'copy'
  | 'workflow'
  | 'settings'
  | 'spark'
  | 'resolution'
  | 'compress'
  | 'watermark'
  | 'clone'
  | 'extractAudio'
  | 'mute'
  | 'trim'
  | 'convert'
  | 'thumbnail'
  | 'crop'
  | 'rotate'
  | 'concat'
  | 'gif'
  | 'resize'
  | 'strip'
  | 'collage'
  | 'cutout'
  | 'volume'
  | 'speed'
  | 'eq'
  | 'replace'
  | 'mix'
  | 'denoise'
  | 'cover'
  | 'record'
  | 'script'
  | 'scriptImage'
  | 'scriptAudio'
  | 'chat'
  | 'list'
  | 'history'

type IconProps = SVGProps<SVGSVGElement>

function baseProps(props: IconProps): IconProps {
  return {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    ...props
  }
}

function OverviewIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}

function VideoIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="2.5" y="6" width="14" height="12" rx="2" />
      <path d="M16.5 10.5 21.5 7.5v9l-5-3z" />
    </svg>
  )
}

function ImageIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.75" />
      <path d="m21 15-4.5-4.5L7 20" />
    </svg>
  )
}

function AudioIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </svg>
  )
}

function CopyIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M14 3H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h4" />
    </svg>
  )
}

function WorkflowIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <circle cx="6" cy="6" r="2.25" />
      <circle cx="18" cy="6" r="2.25" />
      <circle cx="12" cy="18" r="2.25" />
      <path d="M8.2 7.4 10.5 15M15.8 7.4 13.5 15" />
    </svg>
  )
}

function SettingsIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M4.9 6.5l1.6 1.6M17.5 15.9l1.6 1.6M3.5 12h2.2M18.3 12h2.2M4.9 17.5l1.6-1.6M17.5 8.1l1.6-1.6" />
    </svg>
  )
}

function SparkIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 3.5 13.8 9.2 19.5 11 13.8 12.8 12 18.5 10.2 12.8 4.5 11 10.2 9.2Z" />
      <path d="M18.5 4.5 19.2 6.8 21.5 7.5 19.2 8.2 18.5 10.5 17.8 8.2 15.5 7.5 17.8 6.8Z" />
    </svg>
  )
}

function ResolutionIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4" />
      <rect x="8" y="8" width="8" height="8" rx="1.5" />
    </svg>
  )
}

function CompressIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 4h8M8 20h8M12 8v8M9 11l3-3 3 3M9 13l3 3 3-3" />
    </svg>
  )
}

function WatermarkIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 15.5 10.2 10l2.3 3.2L15 9.5l2 6" />
    </svg>
  )
}

function CloneIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M6 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function ExtractAudioIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="6" width="11" height="12" rx="2" />
      <path d="M14 10.5 19 8v8l-5-2.5" />
      <path d="M7 17.5v2.5M10 17.5v2.5" />
    </svg>
  )
}

function MuteIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="m16 10 5 5M21 10l-5 5" />
    </svg>
  )
}

function TrimIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <circle cx="6" cy="7" r="2.5" />
      <circle cx="6" cy="17" r="2.5" />
      <path d="M8 8.5 18 17.5M8 15.5 18 6.5" />
    </svg>
  )
}

function ConvertIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 8h12l-3-3M20 16H8l3 3" />
    </svg>
  )
}

function ThumbnailIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 9v6M9 12h6" />
    </svg>
  )
}

function CropIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M6 3v12a3 3 0 0 0 3 3h12" />
      <path d="M18 21V9a3 3 0 0 0-3-3H3" />
    </svg>
  )
}

function RotateIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M20 8a8 8 0 1 0 1.5 6.5" />
      <path d="M20 3v5h-5" />
    </svg>
  )
}

function ConcatIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="7" width="6" height="10" rx="1.5" />
      <rect x="15" y="7" width="6" height="10" rx="1.5" />
      <path d="M10 12h4" />
    </svg>
  )
}

function GifIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M8 15V9h3.5M15 9v6M15 12h2.5" />
    </svg>
  )
}

function ResizeIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </svg>
  )
}

function StripIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 3 4.5 7v5c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V7z" />
      <path d="m9.5 12.5 2 2 3.5-4" />
    </svg>
  )
}

function CollageIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="4" width="8" height="7" rx="1.2" />
      <rect x="13" y="4" width="8" height="7" rx="1.2" />
      <rect x="3" y="13" width="18" height="7" rx="1.2" />
    </svg>
  )
}

function CutoutIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 19.5c1.4-3.2 3.8-4.8 6.5-4.8s5.1 1.6 6.5 4.8" />
      <path d="M18 5.5 20 3.5M4 3.5 6 5.5" />
    </svg>
  )
}

function VolumeIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="M15.5 9.5a4 4 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10" />
    </svg>
  )
}

function SpeedIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M5 16a8 8 0 1 1 14 0" />
      <path d="M12 16 16 10" />
      <circle cx="12" cy="16" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  )
}

function EqIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M6 20V10M12 20V4M18 20v-7" />
    </svg>
  )
}

function ReplaceIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 8h11l-2.5-2.5M20 16H9l2.5 2.5" />
      <path d="M7 12h.01M12 12h.01M17 12h.01" />
    </svg>
  )
}

function MixIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 8c3 0 3 8 6 8s3-8 6-8 3 8 6 8" />
      <path d="M4 16c3 0 3-8 6-8s3 8 6 8 3-8 6-8" />
    </svg>
  )
}

function DenoiseIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M4 12h3l2-5 3 10 2-5h6" />
    </svg>
  )
}

function CoverIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <rect x="8" y="6" width="8" height="6" rx="1" />
      <path d="M9 15h6M9 18h4" />
    </svg>
  )
}

function RecordIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

function ScriptIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M7 4h8l4 4v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
      <path d="M15 4v4h4M9 12h6M9 16h4" />
    </svg>
  )
}

function ScriptImageIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <rect x="3" y="5" width="14" height="12" rx="1.5" />
      <circle cx="7.5" cy="10" r="1.25" />
      <path d="m17 14-3.5-3.5L8 16" />
      <path d="M19 8v10H9" />
    </svg>
  )
}

function ScriptAudioIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M7 4h8l4 4v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
      <path d="M15 4v4h4" />
      <path d="M9 14v3M12 12v5M15 13.5v2.5" />
    </svg>
  )
}

function ChatIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 3.5V16H7.5A2.5 2.5 0 0 1 5 13.5z" />
      <path d="M9 9h6M9 12h4" />
    </svg>
  )
}

function ListIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M8 7h12M8 12h12M8 17h12" />
      <circle cx="4.5" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="17" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function HistoryIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...baseProps(props)}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4.5 5v4h4" />
      <path d="M12 8v4.5l3 1.5" />
    </svg>
  )
}

const iconMap: Record<ShellIconName, (props: IconProps) => React.JSX.Element> = {
  overview: OverviewIcon,
  video: VideoIcon,
  image: ImageIcon,
  audio: AudioIcon,
  copy: CopyIcon,
  workflow: WorkflowIcon,
  settings: SettingsIcon,
  spark: SparkIcon,
  resolution: ResolutionIcon,
  compress: CompressIcon,
  watermark: WatermarkIcon,
  clone: CloneIcon,
  extractAudio: ExtractAudioIcon,
  mute: MuteIcon,
  trim: TrimIcon,
  convert: ConvertIcon,
  thumbnail: ThumbnailIcon,
  crop: CropIcon,
  rotate: RotateIcon,
  concat: ConcatIcon,
  gif: GifIcon,
  resize: ResizeIcon,
  strip: StripIcon,
  collage: CollageIcon,
  cutout: CutoutIcon,
  volume: VolumeIcon,
  speed: SpeedIcon,
  eq: EqIcon,
  replace: ReplaceIcon,
  mix: MixIcon,
  denoise: DenoiseIcon,
  cover: CoverIcon,
  record: RecordIcon,
  script: ScriptIcon,
  scriptImage: ScriptImageIcon,
  scriptAudio: ScriptAudioIcon,
  chat: ChatIcon,
  list: ListIcon,
  history: HistoryIcon
}

export function ShellIcon({
  name,
  ...props
}: IconProps & { name: ShellIconName }): React.JSX.Element {
  const Icon = iconMap[name]
  return <Icon {...props} />
}
