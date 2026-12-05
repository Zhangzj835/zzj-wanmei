import type { AiProviderId } from '../../../shared/types'
import openaiIcon from '../assets/providers/openai.svg'
import deepseekIcon from '../assets/providers/deepseek.svg'
import dashscopeIcon from '../assets/providers/dashscope.svg'
import siliconflowIcon from '../assets/providers/siliconflow.svg'
import klingIcon from '../assets/providers/kling.svg'
import volcengineIcon from '../assets/providers/volcengine.svg'

const ICONS: Partial<Record<AiProviderId, string>> = {
  openai: openaiIcon,
  deepseek: deepseekIcon,
  dashscope: dashscopeIcon,
  siliconflow: siliconflowIcon,
  kling: klingIcon,
  volcengine: volcengineIcon
}

export function ProviderIcon({
  providerId,
  size = 18,
  className
}: {
  providerId: AiProviderId | null | undefined
  size?: number
  className?: string
}): React.JSX.Element | null {
  if (!providerId) return null
  const src = ICONS[providerId]
  if (!src) {
    return (
      <span
        className={`provider-icon provider-icon--fallback ${className || ''}`.trim()}
        style={{ width: size, height: size }}
        aria-hidden
      >
        {providerId.slice(0, 1).toUpperCase()}
      </span>
    )
  }
  return (
    <img
      className={`provider-icon ${className || ''}`.trim()}
      src={src}
      alt=""
      width={size}
      height={size}
      draggable={false}
    />
  )
}
