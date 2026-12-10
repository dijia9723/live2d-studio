/**
 * 文件职责：舞台氛围特效层。
 * 使用本地生成的高质量光效图，配合缓慢漂移与明暗变化；强度由用户控制。
 */
import type { CSSProperties } from 'react'
import petals from '../../assets/builtins/petals.webp'
import petalsThumb from '../../assets/builtins/petals-thumb.webp'
import stardust from '../../assets/builtins/stardust.webp'
import stardustThumb from '../../assets/builtins/stardust-thumb.webp'
import fireflies from '../../assets/builtins/fireflies.webp'
import firefliesThumb from '../../assets/builtins/fireflies-thumb.webp'
import snow from '../../assets/builtins/snow.webp'
import snowThumb from '../../assets/builtins/snow-thumb.webp'
import aurora from '../../assets/builtins/aurora.webp'
import auroraThumb from '../../assets/builtins/aurora-thumb.webp'
import { giftEffectDefinitions } from '../../utils/giftEffects'

export const effectPresets = [
  {
    id: 'sakura',
    name: '樱花飘落',
    description: '立体花瓣缓缓掠过舞台，保留春日的浪漫。',
    icon: '✿',
    image: petals,
    thumbnail: petalsThumb,
    motion: 'fall',
    blend: 'screen',
  },
  {
    id: 'stars',
    name: '鎏金星尘',
    description: '细碎星芒与金紫微光，营造轻盈的梦幻感。',
    icon: '✧',
    image: stardust,
    thumbnail: stardustThumb,
    motion: 'drift',
    blend: 'screen',
  },
  {
    id: 'fireflies',
    name: '萤火流光',
    description: '温暖光点在夜色中缓慢漂浮。',
    icon: '✺',
    image: fireflies,
    thumbnail: firefliesThumb,
    motion: 'rise',
    blend: 'screen',
    tone: 'fireflies',
  },
  {
    id: 'aura',
    name: '极光柔晕',
    description: '薰衣草与香槟色光晕在边缘轻轻呼吸。',
    icon: '◌',
    image: aurora,
    thumbnail: auroraThumb,
    motion: 'breathe',
    blend: 'screen',
    tone: 'aura',
  },
  {
    id: 'snow',
    name: '轻雪纷飞',
    description: '透亮雪粒与柔焦光斑，带来安静的冬日。',
    icon: '❄',
    image: snow,
    thumbnail: snowThumb,
    motion: 'fall',
    blend: 'screen',
    tone: 'snow',
  },
] as const

export const stageEffectPresets = [
  ...effectPresets.map((preset) => ({ ...preset, category: 'ambient' as const })),
  ...giftEffectDefinitions.map((preset) => ({
    id: preset.id,
    name: preset.name,
    description: preset.description,
    icon: preset.icon,
    category: 'gift' as const,
  })),
]

export type StageEffectLayer = 'behind' | 'front'

export interface StageEffect {
  id: string
  enabled: boolean
  intensity: number
  layer?: StageEffectLayer
  /** 粒子缩放与飘散范围，缺省为 1；旧配置无需迁移。 */
  scale?: number
  /** 动画速度倍率，缺省为 1。 */
  speed?: number
}

const clampEffectValue = (value: number | undefined, fallback: number) =>
  Number.isFinite(value) ? Math.max(0.25, Math.min(2, value!)) : fallback

export default function StageEffects({
  effects,
  layer = 'behind',
}: {
  effects: StageEffect[]
  layer?: StageEffectLayer
}) {
  const activeEffects = effectPresets.flatMap((preset) => {
    const setting = effects.find((effect) => effect.id === preset.id && effect.enabled)
    if (!setting) return []
    if ((setting.layer ?? 'behind') !== layer) return []
    const intensity = Number.isFinite(setting.intensity)
      ? Math.max(0, Math.min(1, setting.intensity))
      : 0.5
    const scale = clampEffectValue(setting.scale, 1)
    const speed = clampEffectValue(setting.speed, 1)
    return intensity > 0 ? [{ ...preset, intensity, scale, speed }] : []
  })
  if (!activeEffects.length) return null

  return (
    <div className={`stage-effects stage-effects--${layer}`} aria-hidden="true">
      {activeEffects.map((effect, index) => (
        <div
          key={effect.id}
          className={`stage-effect stage-effect--${effect.id} stage-effect--${effect.motion}`}
          style={
            {
              '--effect-strength': effect.intensity,
              '--effect-scale': effect.scale,
              '--effect-speed': effect.speed,
              '--effect-delay': `${index * -3.7}s`,
              mixBlendMode: effect.blend,
            } as CSSProperties
          }
        >
          <img
            className="stage-effect-image stage-effect-image--back"
            src={effect.image}
            alt=""
            draggable={false}
          />
          <img
            className="stage-effect-image stage-effect-image--front"
            src={effect.image}
            alt=""
            draggable={false}
          />
        </div>
      ))}
    </div>
  )
}
