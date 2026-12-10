/**
 * 文件职责：舞台背景渲染层。
 * 渲染图片、静音循环视频或隔离的 HTML 背景，并应用压暗遮罩。
 */
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { ImageOff } from 'lucide-react'
import { api, mediaURL } from '../../api/client'
import { useStudio } from '../../store/studio'
import StageHTMLFrame from './StageHTMLFrame'
import { backgroundHTMLPresets } from './stageHTMLPresets'
import { findBuiltinBackground } from './stageBuiltins'

export default function StageBackground() {
  const {
    sceneAssets,
    stage,
    backgroundAssetID,
    backgroundFit,
    backgroundOpacity,
    backgroundBlur,
    backgroundDim,
    backgroundVignette,
    stageTransparent,
    videoPlaying,
  } = useStudio()
  const asset = sceneAssets.find((item) => item.id === backgroundAssetID && item.kind !== 'audio')
  const preset = backgroundHTMLPresets.find((item) => item.id === backgroundAssetID)
  const builtin = findBuiltinBackground(backgroundAssetID || stage)
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState(false)
  const [html, setHTML] = useState<{ id: string; source: string }>()
  useEffect(() => {
    setError(false)
    setHTML(undefined)
    if (asset?.kind !== 'html') return
    const controller = new AbortController()
    void api.sceneAssetHTML(asset.url, controller.signal).then(
      (source) => {
        if (!controller.signal.aborted) setHTML({ id: asset.id, source })
      },
      () => {
        if (!controller.signal.aborted) setError(true)
      },
    )
    return () => controller.abort()
  }, [backgroundAssetID, asset?.id, asset?.kind, asset?.url])
  // 与全局播放状态同步视频；浏览器可能因自动播放策略拒绝 play，忽略即可。
  useEffect(() => {
    const element = video.current
    if (!element) return
    if (videoPlaying) void element.play().catch(() => {})
    else element.pause()
  }, [videoPlaying, asset?.id])
  const name = builtin?.name ?? preset?.name ?? asset?.name
  const source = preset?.source ?? (html && html.id === asset?.id ? html.source : undefined)
  if (!asset && !preset && !builtin) return null
  if (stageTransparent) return null
  const mediaStyle = {
    '--stage-background-blur': `${Number.isFinite(backgroundBlur) ? backgroundBlur : 0}px`,
  } as CSSProperties
  return (
    <div className="stage-media" aria-label={`当前背景：${name}`} style={mediaStyle}>
      <div
        className="stage-media-visual"
        style={{ opacity: Number.isFinite(backgroundOpacity) ? backgroundOpacity : 1 }}
      >
        {asset?.kind === 'video' ? (
          <video
            key={asset.id}
            ref={video}
            src={mediaURL(asset.url)}
            muted
            loop
            playsInline
            autoPlay={videoPlaying}
            preload="auto"
            style={{ objectFit: backgroundFit }}
            onError={() => setError(true)}
          />
        ) : asset?.kind === 'image' ? (
          <img
            src={mediaURL(asset.url)}
            alt=""
            style={{ objectFit: backgroundFit }}
            onError={() => setError(true)}
          />
        ) : builtin ? (
          <img
            className="stage-builtin-image"
            src={builtin.image}
            alt=""
            draggable={false}
            style={{ objectFit: backgroundFit }}
          />
        ) : source !== undefined ? (
          <StageHTMLFrame key={backgroundAssetID} title={`HTML 背景：${name}`} source={source} />
        ) : null}
      </div>
      <div className="stage-media-shade" style={{ opacity: backgroundDim }} />
      <div
        className="stage-media-vignette"
        style={{ opacity: Number.isFinite(backgroundVignette) ? backgroundVignette : 0.24 }}
        aria-hidden="true"
      />
      {asset && error && (
        <span className="stage-media-error" role="alert">
          <ImageOff size={14} />
          背景加载失败，请重新选择或导入
        </span>
      )}
    </div>
  )
}
