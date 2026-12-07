/**
 * 文件职责：一次性礼物全屏特效。
 * 用 CSS 绘制火箭、嘉年华、城堡、跑车、烟花与爱心，不依赖外部素材或网络请求。
 * 动画结束立即卸载；同一种礼物的连续触发会合并为一次，避免叠加拖垮舞台。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { giftEffectByID } from '../../utils/giftEffects'
import type { GiftEffectID } from '../../utils/giftEffects'

export interface GiftCue {
  key: number
  effect: GiftEffectID
  viewer?: string
  gift?: string
  count?: number
  intensity: number
}

interface ActiveCue extends GiftCue {
  leaving?: boolean
}

const maxParticles = 28

/** 稳定的伪随机分布：同一 cue 不随 React 重渲染跳动。 */
function particleStyle(index: number, seed: number): CSSProperties {
  const random = (salt: number) => {
    const value = Math.sin(index * 127.1 + seed * 311.7 + salt * 74.7) * 43758.5453
    return value - Math.floor(value)
  }
  return {
    '--particle-x': `${Math.round(random(1) * 100)}%`,
    '--particle-y': `${Math.round(random(2) * 88)}%`,
    '--particle-delay': `${(random(3) * 1.6).toFixed(2)}s`,
    '--particle-size': `${Math.round(4 + random(4) * 8)}px`,
    '--particle-drift': `${Math.round((random(5) - 0.5) * 180)}px`,
    '--particle-rotate': `${Math.round(random(6) * 360)}deg`,
  } as CSSProperties
}

function Particles({ cue }: { cue: ActiveCue }) {
  const particles = useMemo(
    () =>
      Array.from({ length: Math.round(maxParticles * cue.intensity) }, (_, index) => (
        <i key={index} style={particleStyle(index, cue.key)} />
      )),
    [cue.key, cue.intensity],
  )
  return <div className="gift-particles">{particles}</div>
}

function Fireworks({ cue }: { cue: ActiveCue }) {
  return (
    <div className="gift-fireworks">
      {[18, 42, 68, 84].map((left, index) => (
        <span
          key={`${left}-${index}`}
          style={
            {
              left: `${left}%`,
              top: `${20 + (index % 2) * 22}%`,
              '--firework-delay': `${index * 0.34}s`,
              '--firework-scale': index % 2 ? 0.78 : 1,
            } as CSSProperties
          }
        >
          {Array.from({ length: 12 }, (_, ray) => (
            <i key={`ray-${ray}`} style={{ '--ray': ray } as CSSProperties} />
          ))}
        </span>
      ))}
      <Particles cue={cue} />
    </div>
  )
}

function GiftVisual({ cue }: { cue: ActiveCue }) {
  switch (cue.effect) {
    case 'gift-rocket':
      return (
        <div className="gift-scene gift-rocket-scene">
          <div className="gift-cloud gift-cloud--one" />
          <div className="gift-cloud gift-cloud--two" />
          <div className="gift-rocket">
            <span className="gift-rocket-flame" />
            <span className="gift-rocket-body">🚀</span>
          </div>
          <div className="gift-speed-lines" />
          <Particles cue={cue} />
        </div>
      )
    case 'gift-carnival':
      return (
        <div className="gift-scene gift-carnival-scene">
          <div className="gift-carnival-lights">
            {Array.from({ length: 18 }, (_, index) => (
              <i key={index} style={{ '--bulb': index } as CSSProperties} />
            ))}
          </div>
          <div className="gift-ferris-wheel">🎡</div>
          <div className="gift-carnival-stage">
            <span>嘉年华</span>
            <small>CARNIVAL NIGHT</small>
          </div>
          <div className="gift-confetti">
            {Array.from({ length: 24 }, (_, index) => (
              <i key={index} style={particleStyle(index, cue.key)} />
            ))}
          </div>
        </div>
      )
    case 'gift-castle':
      return (
        <div className="gift-scene gift-castle-scene">
          <div className="gift-castle-halo" />
          <div className="gift-castle">🏰</div>
          <Fireworks cue={cue} />
        </div>
      )
    case 'gift-car':
      return (
        <div className="gift-scene gift-car-scene">
          <div className="gift-car-lines">
            {Array.from({ length: 9 }, (_, index) => (
              <i key={index} style={{ '--line': index } as CSSProperties} />
            ))}
          </div>
          <div className="gift-car">🏎️</div>
          <div className="gift-car-glow" />
          <Particles cue={cue} />
        </div>
      )
    case 'gift-fireworks':
      return (
        <div className="gift-scene">
          <Fireworks cue={cue} />
        </div>
      )
    case 'gift-heart':
      return (
        <div className="gift-scene gift-heart-scene">
          <div className="gift-heart-core">💖</div>
          <div className="gift-hearts">
            {Array.from({ length: 20 }, (_, index) => (
              <i key={index} style={particleStyle(index, cue.key)}>
                {index % 3 === 0 ? '🌹' : index % 3 === 1 ? '💗' : '✨'}
              </i>
            ))}
          </div>
        </div>
      )
  }
}

export default function GiftEffects({ cues }: { cues: GiftCue[] }) {
  const [active, setActive] = useState<ActiveCue[]>([])
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const known = useRef(new Set<number>())

  useEffect(() => {
    for (const cue of cues) {
      if (known.current.has(cue.key)) continue
      known.current.add(cue.key)
      const definition = giftEffectByID.get(cue.effect)
      if (!definition) continue
      setActive((current) => [...current.slice(-2), cue])
      const timer = setTimeout(() => {
        timers.current.delete(timer)
        setActive((current) =>
          current.map((item) => (item.key === cue.key ? { ...item, leaving: true } : item)),
        )
        const remove = setTimeout(() => {
          timers.current.delete(remove)
          setActive((current) => current.filter((item) => item.key !== cue.key))
        }, 360)
        timers.current.add(remove)
      }, definition.duration)
      timers.current.add(timer)
    }
  }, [cues])

  useEffect(() => {
    const pending = timers.current
    const played = known.current
    return () => {
      for (const timer of pending) clearTimeout(timer)
      played.clear()
    }
  }, [])

  if (!active.length) return null
  return (
    <div className="gift-effect-layer" aria-hidden="true">
      {active.map((cue) => {
        const definition = giftEffectByID.get(cue.effect)!
        return (
          <div
            key={cue.key}
            className={`gift-cue gift-cue--${cue.effect}${cue.leaving ? ' is-leaving' : ''}`}
            style={
              {
                '--gift-strength': cue.intensity,
                '--gift-primary': definition.colors[0],
                '--gift-secondary': definition.colors[1],
              } as CSSProperties
            }
          >
            <div className="gift-flash" />
            <GiftVisual cue={cue} />
            <div className="gift-shout">
              <span className="gift-shout-icon">{definition.icon}</span>
              <div>
                <strong>{cue.gift || definition.name}</strong>
                <p>
                  {cue.viewer ? `${cue.viewer} 送出` : '礼物特效预览'}
                  {!!cue.count && cue.count > 1 ? ` ×${cue.count}` : ''}
                </p>
              </div>
              <small>{definition.name}</small>
            </div>
          </div>
        )
      })}
    </div>
  )
}
