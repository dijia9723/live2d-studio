import { useEffect, useRef } from 'react'
import { mediaURL } from '../../api/client'
import { useStudio } from '../../store/studio'
import { registerBackgroundMusicAudio } from '../../utils/speechAudio'

/** 工作台常驻的背景音乐播放器，同时为直播混音器保留可采集音轨。 */
export default function BackgroundMusicPlayer() {
  const audio = useRef<HTMLAudioElement>(null)
  const assetID = useStudio((state) => state.backgroundMusicAssetID)
  const enabled = useStudio((state) => state.backgroundMusicEnabled)
  const volume = useStudio((state) => state.backgroundMusicVolume)
  const asset = useStudio((state) =>
    state.sceneAssets.find((item) => item.id === assetID && item.kind === 'audio'),
  )

  useEffect(() => {
    const element = audio.current
    if (!element) return
    return registerBackgroundMusicAudio(element)
  }, [])

  useEffect(() => {
    const element = audio.current
    if (!element) return
    element.volume = Math.max(0, Math.min(1, volume / 2))
    if (!asset) {
      element.pause()
      element.removeAttribute('src')
      element.load()
      return
    }
    const source = mediaURL(asset.url)
    if (element.src !== source) {
      element.src = source
      element.load()
    }
    if (enabled) void element.play().catch(() => {})
    else element.pause()
  }, [asset, enabled, volume])

  return <audio ref={audio} loop preload="auto" crossOrigin="anonymous" aria-hidden="true" />
}
