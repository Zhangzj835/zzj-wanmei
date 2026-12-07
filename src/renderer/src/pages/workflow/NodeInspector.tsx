import { useEffect, useState } from 'react'
import type { AiModelOption } from '../../../../shared/types'
import type {
  WfNode,
  WfNodeRun,
  WfNodeType,
  WfValidateRules
} from '../../../../shared/workflow-types'
import { getNodeCatalogEntry } from '../../../../shared/workflow-catalog'
import { toMediaSrc } from '../../utils/mediaSrc'

interface Props {
  node: WfNode | null
  nodeRun?: WfNodeRun | null
  onChange: (nodeId: string, data: Record<string, unknown>) => void
  onDelete: (nodeId: string) => void
}

export function NodeInspector({
  node,
  nodeRun,
  onChange,
  onDelete
}: Props): React.JSX.Element {
  const [models, setModels] = useState<AiModelOption[]>([])

  useEffect(() => {
    if (!node) return
    const cap =
      node.type === 'ai.script'
        ? 'chat'
        : node.type === 'ai.image'
          ? 'image'
          : node.type === 'ai.video'
            ? 'video'
            : node.type === 'ai.tts'
              ? 'audio'
              : null
    if (!cap) {
      setModels([])
      return
    }
    void window.wanmeiAPI.aiListModels(cap).then(setModels).catch(() => setModels([]))
  }, [node?.id, node?.type])

  if (!node) {
    return (
      <div className="wf-inspector">
        <h3 className="wf-inspector__title">属性</h3>
        <p className="wf-inspector__empty">选中节点以编辑参数。</p>
      </div>
    )
  }

  const entry = getNodeCatalogEntry(node.type as WfNodeType)
  const data = node.data as Record<string, unknown>

  function setField(key: string, value: unknown): void {
    onChange(node!.id, { ...data, [key]: value })
  }

  function onModelPick(compositeId: string): void {
    const m = models.find((x) => x.id === compositeId)
    if (!m) return
    const real = m.id.includes(':') ? m.id.slice(m.id.indexOf(':') + 1) : m.id
    onChange(node!.id, { ...data, providerId: m.providerId, model: real })
  }

  const selectedModelId =
    data.providerId && data.model ? `${data.providerId}:${data.model}` : ''

  const rules = (data.rules || {}) as WfValidateRules

  return (
    <div className="wf-inspector">
      <h3 className="wf-inspector__title">{entry?.label || node.type}</h3>
      <p className="wf-inspector__empty" style={{ marginBottom: 12 }}>
        {entry?.description}
      </p>

      <div className="wf-field">
        <label>显示名</label>
        <input
          value={String(data.label || '')}
          onChange={(e) => setField('label', e.target.value)}
        />
      </div>

      {node.type === 'input.topic' ? (
        <div className="wf-field">
          <label>选题</label>
          <textarea
            value={String(data.topic || '')}
            onChange={(e) => setField('topic', e.target.value)}
          />
        </div>
      ) : null}

      {node.type === 'input.text' ? (
        <div className="wf-field">
          <label>文本</label>
          <textarea
            value={String(data.text || '')}
            onChange={(e) => setField('text', e.target.value)}
          />
        </div>
      ) : null}

      {node.type === 'input.image' ? (
        <div className="wf-field">
          <label>图片路径</label>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              style={{ flex: 1 }}
              value={String(data.imagePath || '')}
              onChange={(e) => setField('imagePath', e.target.value)}
            />
            <button
              type="button"
              className="btn"
              onClick={() =>
                void window.wanmeiAPI.openImageDialog().then((p) => {
                  if (p) setField('imagePath', p)
                })
              }
            >
              选…
            </button>
          </div>
        </div>
      ) : null}

      {node.type === 'input.video' ? (
        <div className="wf-field">
          <label>视频路径</label>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              style={{ flex: 1 }}
              value={String(data.videoPath || '')}
              onChange={(e) => setField('videoPath', e.target.value)}
            />
            <button
              type="button"
              className="btn"
              onClick={() =>
                void window.wanmeiAPI.openVideoDialog().then((p) => {
                  if (p) setField('videoPath', p)
                })
              }
            >
              选…
            </button>
          </div>
        </div>
      ) : null}

      {node.type.startsWith('ai.') ? (
        <>
          <div className="wf-field">
            <label>模型</label>
            <select
              value={selectedModelId}
              onChange={(e) => onModelPick(e.target.value)}
            >
              <option value="">自动（已配置优先）</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="wf-field">
            <label>
              <input
                type="checkbox"
                checked={Boolean(data.skipOnItemFailure)}
                onChange={(e) => setField('skipOnItemFailure', e.target.checked)}
              />{' '}
              批处理单项失败时跳过
            </label>
          </div>
        </>
      ) : null}

      {node.type === 'ai.script' ? (
        <>
          <div className="wf-field">
            <label>模板</label>
            <select
              value={String(data.template || 'shotlist')}
              onChange={(e) => setField('template', e.target.value)}
            >
              <option value="outline">大纲</option>
              <option value="shotlist">分镜</option>
              <option value="voiceover">口播</option>
              <option value="full">全案</option>
            </select>
          </div>
          <div className="wf-field">
            <label>目标时长（秒）</label>
            <input
              type="number"
              value={Number(data.durationSec || 30)}
              onChange={(e) => setField('durationSec', Number(e.target.value))}
            />
          </div>
          <div className="wf-field">
            <label>风格</label>
            <input
              value={String(data.style || '')}
              onChange={(e) => setField('style', e.target.value)}
            />
          </div>
        </>
      ) : null}

      {node.type === 'ai.image' || node.type === 'ai.video' || node.type === 'ai.tts' ? (
        <div className="wf-field">
          <label>
            {node.type === 'ai.tts' ? '文本模板' : '提示词模板'}
          </label>
          <textarea
            value={String(
              (node.type === 'ai.tts' ? data.textTemplate : data.promptTemplate) || ''
            )}
            onChange={(e) =>
              setField(node.type === 'ai.tts' ? 'textTemplate' : 'promptTemplate', e.target.value)
            }
            placeholder="{{shot.visual}} / {{topic}}"
          />
        </div>
      ) : null}

      {node.type === 'ai.video' ? (
        <>
          <div className="wf-field">
            <label>输入模式</label>
            <select
              value={String(data.inputMode || 'first_frame')}
              onChange={(e) => setField('inputMode', e.target.value)}
            >
              <option value="text">文生视频</option>
              <option value="first_frame">图生（首帧）</option>
            </select>
          </div>
          <div className="wf-field">
            <label>时长（秒）</label>
            <input
              type="number"
              value={Number(data.durationSec || 5)}
              onChange={(e) => setField('durationSec', Number(e.target.value))}
            />
          </div>
          <div className="wf-field">
            <label>画幅</label>
            <input
              value={String(data.aspectRatio || '9:16')}
              onChange={(e) => setField('aspectRatio', e.target.value)}
            />
          </div>
        </>
      ) : null}

      {node.type === 'qa.validate' ? (
        <>
          <div className="wf-field">
            <label>
              <input
                type="checkbox"
                checked={data.requireHumanApproval !== false}
                onChange={(e) => setField('requireHumanApproval', e.target.checked)}
              />{' '}
              规则通过后人工确认
            </label>
          </div>
          <div className="wf-field">
            <label>最短时长（秒）</label>
            <input
              type="number"
              value={rules.minDurationSec ?? ''}
              onChange={(e) =>
                setField('rules', {
                  ...rules,
                  minDurationSec: e.target.value === '' ? undefined : Number(e.target.value)
                })
              }
            />
          </div>
          <div className="wf-field">
            <label>最长时长（秒）</label>
            <input
              type="number"
              value={rules.maxDurationSec ?? ''}
              onChange={(e) =>
                setField('rules', {
                  ...rules,
                  maxDurationSec: e.target.value === '' ? undefined : Number(e.target.value)
                })
              }
            />
          </div>
          <div className="wf-field">
            <label>最小宽度</label>
            <input
              type="number"
              value={rules.minWidth ?? ''}
              onChange={(e) =>
                setField('rules', {
                  ...rules,
                  minWidth: e.target.value === '' ? undefined : Number(e.target.value)
                })
              }
            />
          </div>
          <div className="wf-field">
            <label>最小高度</label>
            <input
              type="number"
              value={rules.minHeight ?? ''}
              onChange={(e) =>
                setField('rules', {
                  ...rules,
                  minHeight: e.target.value === '' ? undefined : Number(e.target.value)
                })
              }
            />
          </div>
          <div className="wf-field">
            <label>
              <input
                type="checkbox"
                checked={Boolean(rules.requireAudio)}
                onChange={(e) =>
                  setField('rules', { ...rules, requireAudio: e.target.checked })
                }
              />{' '}
              要求含音轨
            </label>
          </div>
        </>
      ) : null}

      {node.type === 'output.export' ? (
        <div className="wf-field">
          <label>导出目录（可空）</label>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              style={{ flex: 1 }}
              value={String(data.targetDir || '')}
              onChange={(e) => setField('targetDir', e.target.value)}
            />
            <button
              type="button"
              className="btn"
              onClick={() =>
                void window.wanmeiAPI.openDirectoryDialog().then((p) => {
                  if (p) setField('targetDir', p)
                })
              }
            >
              选…
            </button>
          </div>
        </div>
      ) : null}

      {nodeRun?.outputs ? (
        <div style={{ marginTop: 16 }}>
          <h4 className="wf-inspector__title" style={{ fontSize: '0.9rem' }}>
            最近输出
          </h4>
          {nodeRun.message ? (
            <p className="wf-inspector__empty">{nodeRun.message}</p>
          ) : null}
          {typeof nodeRun.outputs.markdown === 'string' ? (
            <pre
              style={{
                maxHeight: 120,
                overflow: 'auto',
                fontSize: '0.75rem',
                whiteSpace: 'pre-wrap'
              }}
            >
              {nodeRun.outputs.markdown.slice(0, 800)}
            </pre>
          ) : null}
          {typeof nodeRun.outputs.image === 'string' ? (
            <img
              src={toMediaSrc(nodeRun.outputs.image)}
              alt=""
              style={{ maxWidth: '100%', borderRadius: 8, marginTop: 8 }}
            />
          ) : null}
          {typeof nodeRun.outputs.video === 'string' ? (
            <video
              src={toMediaSrc(nodeRun.outputs.video)}
              controls
              style={{ maxWidth: '100%', marginTop: 8, borderRadius: 8 }}
            />
          ) : null}
          {typeof nodeRun.outputs.video === 'string' ||
          typeof nodeRun.outputs.image === 'string' ||
          typeof nodeRun.outputs.path === 'string' ? (
            <button
              type="button"
              className="btn"
              style={{ marginTop: 8 }}
              onClick={() => {
                const p =
                  (nodeRun.outputs!.video as string) ||
                  (nodeRun.outputs!.image as string) ||
                  (nodeRun.outputs!.path as string)
                if (p) void window.wanmeiAPI.showItemInFolder(p)
              }}
            >
              打开位置
            </button>
          ) : null}
          {nodeRun.ruleResults?.length ? (
            <ul className="wf-rules">
              {nodeRun.ruleResults.map((r) => (
                <li key={r.rule} className={r.ok ? 'ok' : 'bad'}>
                  {r.detail || r.rule}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        className="btn"
        style={{ marginTop: 12 }}
        onClick={() => onDelete(node.id)}
      >
        删除节点
      </button>
    </div>
  )
}
