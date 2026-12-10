/**
 * 文件职责：舞台设置面板，组合角色控制、背景、特效与自由画布组件。
 * 包含完整的方向键/Home/End 键盘导航与 ARIA tab 语义。
 */
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import type { Live2DModel } from 'pixi-live2d-display'
import { useNavigate } from 'react-router-dom'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  ChevronRight,
  Gift,
  Image,
  LayoutTemplate,
  PanelsTopLeft,
  Play,
  Plus,
  Search,
  Settings2,
  Smile,
  Sparkles,
} from 'lucide-react'
import StageControls from './StageControls'
import BackgroundManager from './BackgroundManager'
import OverlayManager from './OverlayManager'
import CanvasWidgetManager from '../canvas/CanvasWidgetManager'
import StageTemplateManager from './StageTemplateManager'
import { effectPresets, stageEffectPresets } from './StageEffects'
import { Switch } from '../ui/switch'
import { createCharacterPreviewRenderer } from '../../utils/characterPreviewRenderer'
import type { CharacterPreviewRenderer } from '../../utils/characterPreviewRenderer'
import { loadLive2DRuntime } from '../../utils/live2dRuntime'
import { useStudio } from '../../store/studio'
import type { Character } from '../../types/api'
import type { Live2DCapabilities, Live2DStageHandle } from './Live2DStage'

export const stageCategories = [
  { id: 'character', name: '角色', Icon: Smile },
  { id: 'background', name: '背景', Icon: Image },
  { id: 'effects', name: '特效', Icon: Sparkles },
  { id: 'widgets', name: '组件', Icon: LayoutTemplate },
  { id: 'templates', name: '模板', Icon: PanelsTopLeft },
]

/** 渲染模型上半身作为头像；模型未就绪或加载失败时显示角色名首字。 */
function LiveAvatar({
  character,
  renderer,
}: {
  character: Character
  renderer: CharacterPreviewRenderer
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const target = canvas.current
    if (!target || !character.model_path) return
    let cancelled = false
    let model: Live2DModel | undefined
    let detach: (() => void) | undefined
    setReady(false)
    const release = () => {
      if (detach) detach()
      else if (model) renderer.release(model)
      detach = undefined
      model = undefined
    }
    const load = async () => {
      try {
        const { Live2DModel: Model } = await loadLive2DRuntime(character.model_path)
        if (cancelled) return
        model = await Model.from(character.model_path, { autoInteract: false, autoUpdate: false })
        if (cancelled) {
          release()
          return
        }
        detach = renderer.attach(
          target,
          model,
          () => setReady(true),
          () => {
            release()
            if (!cancelled) setReady(false)
          },
          { zoom: 2.1 },
        )
      } catch {
        // 保持首字占位，不影响角色选择。
      }
    }
    void load()
    return () => {
      cancelled = true
      release()
    }
  }, [character.model_path, renderer])
  return (
    <>
      {!ready && <span className="asset-character-initial">{Array.from(character.name)[0]}</span>}
      <canvas
        ref={canvas}
        className="asset-character-live"
        style={{ visibility: ready ? 'visible' : 'hidden' }}
        aria-hidden="true"
      />
    </>
  )
}

/** 优先使用模型目录中的预览图；没有预览图时用模型实时渲染代替纹理图层。 */
function CharacterAvatar({
  character,
  renderer,
}: {
  character: Character
  renderer: CharacterPreviewRenderer
}) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [character.thumbnail])
  return (
    <span
      className="asset-character-avatar"
      style={{ '--character-color': character.color } as CSSProperties}
    >
      {character.thumbnail && !broken ? (
        <img src={character.thumbnail} alt="" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <LiveAvatar character={character} renderer={renderer} />
      )}
    </span>
  )
}

function CharacterLibrary({ onSelect }: { onSelect: (id: string) => void }) {
  const s = useStudio()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  // 共享一个预览渲染器，避免每个头像各建一个 WebGL 上下文。
  const [previewRenderer] = useState(createCharacterPreviewRenderer)
  const characters = s.characters.filter((character) =>
    `${character.name} ${character.description}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div className="character-library">
      <label className="asset-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder="搜索角色"
          aria-label="搜索角色"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="asset-section-label">
        <span>全部角色</span>
        <small>{s.characters.length}</small>
      </div>
      <div className="asset-character-list">
        {characters.map((character) => {
          const selected = character.id === s.characterID
          return (
            <button
              type="button"
              key={character.id}
              className={`asset-character-card${selected ? ' selected' : ''}`}
              aria-pressed={selected}
              disabled={s.busy}
              onClick={() => onSelect(character.id)}
            >
              <CharacterAvatar character={character} renderer={previewRenderer} />
              <span className="asset-character-copy">
                <strong>{character.name}</strong>
                <small>{character.description || 'Live2D 角色'}</small>
              </span>
              {selected ? (
                <span className="asset-character-check">
                  <Check size={11} />
                </span>
              ) : (
                <ChevronRight className="asset-character-chevron" size={13} />
              )}
            </button>
          )
        })}
        {!characters.length && <p className="asset-empty-copy">没有匹配的角色</p>}
      </div>
      <button type="button" className="asset-import-card" onClick={() => navigate('/characters')}>
        <span>
          <Plus size={17} />
        </span>
        <span>
          <strong>导入或管理角色</strong>
          <small>ZIP 模型、文件夹与角色编辑</small>
        </span>
      </button>
      <button
        type="button"
        className="asset-manage-button"
        onClick={() => {
          if (s.characterID) navigate(`/characters/${s.characterID}/edit`)
          else navigate('/characters')
        }}
      >
        <Settings2 size={14} />
        打开角色工作台
      </button>
    </div>
  )
}

/**
 * @param stageRef 舞台控制句柄，透传给角色控制子面板
 * @param capabilities 当前模型能力
 * @param interaction 舞台反馈文案（来自 Live2DStage）
 * @param category 当前分类，由工作台控制以支持从画布打开组件编辑器
 * @param onCategoryChange 分类切换回调
 */
export default function StageSettingsPanel({
  stageRef,
  capabilities,
  interaction,
  category: tab,
  onCategoryChange: setTab,
  previewGift,
}: {
  stageRef: RefObject<Live2DStageHandle | null>
  capabilities: Live2DCapabilities | null
  interaction: string
  category: string
  onCategoryChange: (category: string) => void
  previewGift?: (effect: string, intensity?: number) => void
}) {
  const s = useStudio()
  // 合并写入单个特效设置：不存在时创建，已存在时覆盖指定字段。
  const setEffect = (
    id: string,
    patch: {
      enabled?: boolean
      intensity?: number
      scale?: number
      speed?: number
      layer?: 'behind' | 'front'
    },
  ) => {
    const current = s.effects.find((effect) => effect.id === id)
    s.patch({
      effects: [
        ...s.effects.filter((effect) => effect.id !== id),
        { id, enabled: false, intensity: 0.5, ...current, ...patch },
      ],
    })
  }
  const activeEffects = s.effects.filter(
    (effect) => effect.enabled && effectPresets.some((preset) => preset.id === effect.id),
  ).length
  const totalEffects = activeEffects + (s.overlayAssetID ? 1 : 0)
  const currentCategory =
    stageCategories.find((category) => category.id === tab) ?? stageCategories[0]
  const selectCharacter = (id: string) => {
    if (id !== s.characterID) s.selectCharacter(id)
  }
  return (
    <section className="stage-settings-panel" aria-label="舞台设置面板">
      <header className="assets-panel-heading">
        <div>
          <span className="assets-eyebrow">STAGE ASSETS</span>
          <h2>{currentCategory.name}</h2>
        </div>
        <button
          type="button"
          className="assets-heading-add"
          aria-label={tab === 'background' ? '导入背景素材' : `管理${currentCategory.name}`}
          title={tab === 'background' ? '导入背景素材' : `管理${currentCategory.name}`}
          onClick={() => {
            if (tab === 'background') {
              document.querySelector<HTMLButtonElement>('.background-upload')?.click()
            } else if (tab === 'character') {
              document.querySelector<HTMLButtonElement>('.asset-import-card')?.click()
            } else if (tab === 'effects') {
              document.querySelector<HTMLButtonElement>('.overlay-upload-button')?.click()
            } else if (tab === 'widgets') {
              document.querySelector<HTMLButtonElement>('.canvas-preset-card')?.click()
            } else {
              document.getElementById('stage-template-name')?.focus()
            }
          }}
        >
          <Plus size={15} />
        </button>
      </header>
      <div
        className="stage-category-tabs"
        role="tablist"
        aria-label="舞台设置分类"
        onKeyDown={(event) => {
          const current = stageCategories.findIndex((category) => category.id === tab)
          const last = stageCategories.length - 1
          let next: number
          switch (event.key) {
            case 'ArrowLeft':
              next = current === 0 ? last : current - 1
              break
            case 'ArrowRight':
              next = current === last ? 0 : current + 1
              break
            case 'Home':
              next = 0
              break
            case 'End':
              next = last
              break
            default:
              return
          }
          event.preventDefault()
          setTab(stageCategories[next].id)
          event.currentTarget.querySelectorAll('button')[next]?.focus()
        }}
      >
        {stageCategories.map(({ id, name, Icon }) => (
          <button
            key={id}
            id={`stage-tab-${id}`}
            role="tab"
            tabIndex={tab === id ? 0 : -1}
            aria-selected={tab === id}
            aria-controls={`stage-category-${id}`}
            title={name}
            onClick={() => setTab(id)}
          >
            <Icon size={14} />
            {name}
            {id === 'effects' && totalEffects > 0 && <span>{totalEffects}</span>}
          </button>
        ))}
      </div>
      <div className="stage-settings-scroll">
        <div
          role="tabpanel"
          id="stage-category-character"
          aria-labelledby="stage-tab-character"
          hidden={tab !== 'character'}
        >
          <CharacterLibrary onSelect={selectCharacter} />
          <div className="character-library-controls">
            <div className="asset-section-label">
              <span>角色控制</span>
              <small>{capabilities?.ready ? '模型已连接' : '正在读取'}</small>
            </div>
            <StageControls stageRef={stageRef} capabilities={capabilities} />
            {interaction && (
              <div className="character-interaction" role="status" aria-live="polite">
                <span />
                {interaction}
              </div>
            )}
          </div>
        </div>
        <div
          role="tabpanel"
          id="stage-category-background"
          aria-labelledby="stage-tab-background"
          hidden={tab !== 'background'}
        >
          <BackgroundManager />
        </div>
        <div
          role="tabpanel"
          id="stage-category-effects"
          aria-labelledby="stage-tab-effects"
          hidden={tab !== 'effects'}
        >
          <OverlayManager />
          <div className="effects-heading">
            <span className="panel-label">氛围特效 · {activeEffects} 个已开启</span>
            <button
              disabled={!activeEffects}
              onClick={() =>
                s.patch({
                  effects: s.effects.map((effect) =>
                    effectPresets.some((preset) => preset.id === effect.id)
                      ? { ...effect, enabled: false }
                      : effect,
                  ),
                })
              }
            >
              全部关闭
            </button>
          </div>
          <div className="effect-library">
            {stageEffectPresets
              .filter((preset) => preset.category === 'ambient')
              .map((preset) => {
                const effect = s.effects.find((item) => item.id === preset.id)
                const enabled = effect?.enabled ?? false
                return (
                  <div
                    className={`effect-card effect-card-${preset.id} ${enabled ? 'enabled' : ''}`}
                    key={preset.id}
                  >
                    <div className="effect-card-top">
                      <span className={`effect-preview effect-preview-${preset.id}`}>
                        <img src={preset.thumbnail} alt="" loading="lazy" />
                        <span className="effect-preview-shade" aria-hidden="true" />
                        <span className="effect-preview-icon" aria-hidden="true">
                          {preset.icon}
                        </span>
                      </span>
                      <div>
                        <h4>{preset.name}</h4>
                        <p>{preset.description}</p>
                      </div>
                      <Switch
                        aria-label={`启用${preset.name}`}
                        className="ml-auto"
                        checked={enabled}
                        onCheckedChange={(checked) => setEffect(preset.id, { enabled: checked })}
                      />
                    </div>
                    {enabled && (
                      <div className="effect-settings">
                        <label className="effect-intensity">
                          效果强度
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.1}
                            value={effect?.intensity ?? 0.5}
                            aria-label={`${preset.name}强度`}
                            onChange={(e) =>
                              setEffect(preset.id, { intensity: Number(e.target.value) })
                            }
                          />
                          <span>{Math.round((effect?.intensity ?? 0.5) * 100)}%</span>
                        </label>
                        <div className="effect-motion-settings">
                          <label className="effect-intensity">
                            粒子大小
                            <input
                              type="range"
                              min={0.5}
                              max={1.6}
                              step={0.1}
                              value={effect?.scale ?? 1}
                              aria-label={`${preset.name}粒子大小`}
                              onChange={(e) =>
                                setEffect(preset.id, { scale: Number(e.target.value) })
                              }
                            />
                            <span>{Math.round((effect?.scale ?? 1) * 100)}%</span>
                          </label>
                          <label className="effect-intensity">
                            动画速度
                            <input
                              type="range"
                              min={0.4}
                              max={1.8}
                              step={0.1}
                              value={effect?.speed ?? 1}
                              aria-label={`${preset.name}动画速度`}
                              onChange={(e) =>
                                setEffect(preset.id, { speed: Number(e.target.value) })
                              }
                            />
                            <span>{(effect?.speed ?? 1).toFixed(1)}×</span>
                          </label>
                        </div>
                        <div
                          className="effect-layer-row"
                          role="group"
                          aria-label={`${preset.name}显示层级`}
                        >
                          <span>显示位置</span>
                          <div className="effect-layer-options">
                            <button
                              type="button"
                              aria-pressed={(effect?.layer ?? 'behind') === 'behind'}
                              title="显示在背景与模型之间，不遮挡角色"
                              onClick={() => setEffect(preset.id, { layer: 'behind' })}
                            >
                              <ArrowDownToLine size={12} />
                              模型后方
                            </button>
                            <button
                              type="button"
                              aria-pressed={effect?.layer === 'front'}
                              title="显示在模型前方、画布组件下方"
                              onClick={() => setEffect(preset.id, { layer: 'front' })}
                            >
                              <ArrowUpToLine size={12} />
                              模型前方
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
          </div>
          <div className="effects-heading gift-effects-heading">
            <span className="panel-label">
              <Gift size={13} /> 礼物特效 · 收到对应礼物自动播放
            </span>
          </div>
          <p className="gift-effects-help">
            开启匹配后，直播间接收到对应礼物会在舞台中央播放一次。强度同时影响粒子数量，可随时预览。
          </p>
          <div className="effect-library gift-effect-library">
            {stageEffectPresets
              .filter((preset) => preset.category === 'gift')
              .map((preset) => {
                const effect = s.effects.find((item) => item.id === preset.id)
                const enabled = effect?.enabled ?? false
                return (
                  <div
                    className={`effect-card gift-effect-card gift-effect-card-${preset.id} ${enabled ? 'enabled' : ''}`}
                    key={preset.id}
                  >
                    <div className="effect-card-top">
                      <span className={`effect-preview effect-preview-${preset.id}`}>
                        <span className="gift-effect-emoji" aria-hidden="true">
                          {preset.icon}
                        </span>
                      </span>
                      <div>
                        <h4>{preset.name}</h4>
                        <p>{preset.description}</p>
                      </div>
                      <Switch
                        aria-label={`收到礼物时播放${preset.name}`}
                        className="ml-auto"
                        checked={enabled}
                        onCheckedChange={(checked) => setEffect(preset.id, { enabled: checked })}
                      />
                    </div>
                    <div className="gift-effect-actions">
                      <button
                        type="button"
                        className="canvas-small-button"
                        disabled={!previewGift}
                        onClick={() => previewGift?.(preset.id, effect?.intensity ?? 0.7)}
                      >
                        <Play size={12} /> 预览特效
                      </button>
                      {enabled && (
                        <label className="effect-intensity">
                          强度
                          <input
                            type="range"
                            min={0.2}
                            max={1}
                            step={0.1}
                            value={effect?.intensity ?? 0.7}
                            aria-label={`${preset.name}强度`}
                            onChange={(event) =>
                              setEffect(preset.id, { intensity: Number(event.target.value) })
                            }
                          />
                          <span>{Math.round((effect?.intensity ?? 0.7) * 100)}%</span>
                        </label>
                      )}
                    </div>
                  </div>
                )
              })}
          </div>
        </div>
        <div
          role="tabpanel"
          id="stage-category-widgets"
          aria-labelledby="stage-tab-widgets"
          hidden={tab !== 'widgets'}
        >
          <CanvasWidgetManager />
        </div>
        <div
          role="tabpanel"
          id="stage-category-templates"
          aria-labelledby="stage-tab-templates"
          hidden={tab !== 'templates'}
        >
          <StageTemplateManager />
        </div>
      </div>
    </section>
  )
}
