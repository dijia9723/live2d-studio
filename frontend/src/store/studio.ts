/**
 * 文件职责：全局 Zustand 状态仓库。
 * 状态分区：角色/会话/消息、舞台外观（背景/特效/叠加/缩放）与运行时状态（busy/speaking）。
 * 通过 persist 只持久化用户偏好，其余数据每次启动从本地服务重新拉取。
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Character, Conversation, Message, SceneAsset, Settings } from '../types/api'
import {
  clampModelPosition,
  clampModelZoom,
  defaultModelDragLimits,
  defaultModelPosition,
  defaultModelZoomLimits,
  validModelDragLimits,
  validModelZoomLimits,
  type ModelDragLimits,
  type ModelZoomLimits,
  type StageAppearance,
} from '../types/stage'
import { api } from '../api/client'
import { draftKey, moveDraft } from './chatDrafts'

interface State extends StageAppearance {
  characters: Character[]
  conversations: Conversation[]
  messages: Message[]
  settings?: Settings
  characterID: string
  conversationID: string | null
  ready: boolean
  loadError: string
  busy: boolean
  speaking: boolean
  speechEnabled: boolean
  /** 回复未显式控制表情时，是否根据回复内容给出自动情绪反馈。 */
  autoMood: boolean
  /** 用户手动选过情绪后，自动回复不再覆盖；AI 显式表情或重置可解除。 */
  moodManual: boolean
  expression: string
  expressionRevision: number
  sceneAssets: SceneAsset[]
  desktop: boolean
  notice: string
  chatError: string
  modelZoomLimits: ModelZoomLimits
  modelDragLimits: ModelDragLimits
  patch: (p: Partial<State>) => void
  setModelZoomLimits: (limits: ModelZoomLimits) => void
  setModelDragLimits: (limits: ModelDragLimits) => void
  setMood: (mood: string, source?: 'manual' | 'ai' | 'auto' | 'reset') => void
  initialize: () => Promise<void>
  refreshConversations: () => Promise<void>
  refreshSceneAssets: () => Promise<void>
  openConversation: (c: Conversation) => Promise<boolean>
  newConversation: (characterID?: string) => Promise<Conversation>
  selectCharacter: (id: string) => void
}
// 版本号用于丢弃过期的异步结果，避免快速切换会话/重复初始化时旧响应覆盖新状态。
let openVersion = 0
let initializeVersion = 0
const activeConversationKey = 'live2d-studio-active-conversation'

/** 旧版本偏好缺少新字段或写入异常值时，回落到安全的显示范围。 */
function preferenceNumber(value: number | undefined, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback
}

// 工作台窗口使用 sessionStorage 记住当前会话；桌宠窗口（?pet=1）不共享该记录。
function workbenchSession() {
  try {
    if (new URLSearchParams(window.location.search).get('pet') !== '1') return window.sessionStorage
  } catch {
    // 当前 WebView 可能禁用了存储。
  }
}

function rememberConversation(id: string | null) {
  const storage = workbenchSession()
  try {
    if (id) storage?.setItem(activeConversationKey, id)
    else storage?.removeItem(activeConversationKey)
  } catch {
    // 即使没有存储，也要保证当前窗口内的会话状态正常。
  }
}

// 启动时恢复上次打开的会话及其消息；失败时静默回退到新会话。
async function restoreConversation(conversations: Conversation[], handoff: URLSearchParams) {
  try {
    const fromWindow = handoff.has('character')
    const id = fromWindow
      ? handoff.get('conversation')
      : workbenchSession()?.getItem(activeConversationKey)
    const conversation = conversations.find(
      (item) => item.id === id && (!fromWindow || item.character_id === handoff.get('character')),
    )
    if (conversation) return { conversation, messages: await api.messages(conversation.id) }
  } catch {
    // 读取历史失败不应阻止工作台启动。
  }
  rememberConversation(null)
  return { conversation: undefined, messages: [] as Message[] }
}

export const useStudio = create<State>()(
  persist(
    (set, get) => ({
      characters: [],
      conversations: [],
      messages: [],
      characterID: 'mao',
      conversationID: null,
      ready: false,
      loadError: '',
      busy: false,
      speaking: false,
      speechEnabled: true,
      autoMood: true,
      moodManual: false,
      expression: 'neutral',
      expressionRevision: 0,
      stage: 'lavender',
      // 新用户默认使用参考稿的竖屏舞台；已有选择会从本地偏好恢复。
      aspect: '9:16',
      controlsVisible: true,
      sceneAssets: [],
      backgroundAssetID: null,
      backgroundFit: 'cover',
      backgroundOpacity: 1,
      backgroundBlur: 0,
      backgroundDim: 0.08,
      backgroundVignette: 0.24,
      stageTransparent: false,
      videoPlaying: true,
      backgroundMusicAssetID: null,
      backgroundMusicEnabled: false,
      backgroundMusicVolume: 0.6,
      effects: [],
      overlayAssetID: null,
      overlayOpacity: 0.7,
      overlayBlendMode: 'screen',
      overlayLayer: 'front',
      zoom: 1,
      modelPosition: defaultModelPosition,
      modelZoomLimits: defaultModelZoomLimits,
      modelDragLimits: defaultModelDragLimits,
      desktop: false,
      notice: '',
      chatError: '',
      patch: (p) => {
        const { modelZoomLimits, modelDragLimits } = get()
        set({
          ...p,
          ...(p.zoom !== undefined && { zoom: clampModelZoom(p.zoom, modelZoomLimits) }),
          ...(p.modelPosition && {
            modelPosition: clampModelPosition(p.modelPosition, modelDragLimits),
          }),
        })
      },
      setModelZoomLimits: (limits) => {
        if (validModelZoomLimits(limits)) {
          set((state) => ({ modelZoomLimits: limits, zoom: clampModelZoom(state.zoom, limits) }))
        }
      },
      setModelDragLimits: (limits) => {
        if (validModelDragLimits(limits)) {
          set((state) => ({
            modelDragLimits: limits,
            modelPosition: clampModelPosition(state.modelPosition, limits),
          }))
        }
      },
      // revision 自增用于通知舞台重新应用表情（相同表情也能触发一次过渡）。
      // 手动选择会暂停本轮会话的自动情绪；AI 显式表情和重置恢复自动跟随。
      setMood: (expression, source = 'manual') =>
        set((s) => ({
          expression,
          expressionRevision: s.expressionRevision + 1,
          moodManual:
            source === 'manual'
              ? true
              : source === 'ai' || source === 'reset'
                ? false
                : s.moodManual,
        })),
      initialize: async () => {
        const version = ++initializeVersion
        try {
          // 素材接口缺失时降级为空列表，不阻塞整个启动流程。
          const [characters, conversations, settings, desktop, sceneAssets] = await Promise.all([
            api.characters(),
            api.conversations(),
            api.settings(),
            api.desktop(),
            api.sceneAssets().catch(() => [] as SceneAsset[]),
          ])
          if (version !== initializeVersion) return
          const address = new URL(window.location.href)
          const fromWindow = address.searchParams.has('character')
          const restored = await restoreConversation(conversations, address.searchParams)
          if (version !== initializeVersion) return
          const preferredCharacter = address.searchParams.get('character') || get().characterID
          set({
            characters,
            conversations,
            settings,
            sceneAssets,
            desktop: desktop.available,
            ready: true,
            loadError: '',
            conversationID: restored.conversation?.id ?? null,
            messages: restored.messages,
            // 优先沿用恢复会话的角色，否则回落到已保存的偏好角色（若仍存在）。
            characterID:
              restored.conversation?.character_id ??
              (characters.some((c) => c.id === preferredCharacter)
                ? preferredCharacter
                : characters[0]?.id),
          })
          if (fromWindow) {
            rememberConversation(restored.conversation?.id ?? null)
            // 交接完成后由本窗口管理会话，普通页面刷新继续使用已保存的选择。
            for (const key of ['switch', 'character', 'conversation'])
              address.searchParams.delete(key)
            window.history.replaceState(window.history.state, '', address)
          }
        } catch (e) {
          if (version === initializeVersion) set({ loadError: (e as Error).message })
        }
      },
      refreshConversations: async () => {
        set({ conversations: await api.conversations() })
      },
      refreshSceneAssets: async () => {
        set({ sceneAssets: await api.sceneAssets() })
      },
      openConversation: async (c) => {
        if (get().busy || get().characterID !== c.character_id) return false
        const version = ++openVersion
        const messages = await api.messages(c.id)
        // 请求期间角色可能已切换，或会话已被删除。
        const state = get()
        if (
          version !== openVersion ||
          state.busy ||
          state.characterID !== c.character_id ||
          !state.conversations.some((item) => item.id === c.id)
        ) {
          return false
        }
        set({
          messages,
          conversationID: c.id,
          expression: 'neutral',
          expressionRevision: state.expressionRevision + 1,
          moodManual: false,
          chatError: '',
        })
        rememberConversation(c.id)
        return true
      },
      newConversation: async (id) => {
        ++openVersion
        const c = await api.createConversation(id || get().characterID)
        // 把“新会话草稿”迁移到真实会话 ID 下，避免已输入内容丢失。
        moveDraft(draftKey(null, c.character_id), c.id)
        set({
          conversationID: c.id,
          characterID: c.character_id,
          messages: [],
          chatError: '',
          conversations: [c, ...get().conversations],
        })
        rememberConversation(c.id)
        return c
      },
      selectCharacter: (id) => {
        if (get().busy) return
        ++openVersion
        set({
          characterID: id,
          conversationID: null,
          messages: [],
          expression: 'neutral',
          expressionRevision: get().expressionRevision + 1,
          moodManual: false,
          chatError: '',
        })
        rememberConversation(null)
      },
    }),
    {
      name: 'live2d-studio-preferences',
      // 仅持久化用户偏好（角色与舞台外观），消息、会话、运行状态不写入磁盘。
      partialize: (s) => ({
        characterID: s.characterID,
        speechEnabled: s.speechEnabled,
        autoMood: s.autoMood,
        stage: s.stage,
        aspect: s.aspect,
        controlsVisible: s.controlsVisible,
        backgroundAssetID: s.backgroundAssetID,
        backgroundFit: s.backgroundFit,
        backgroundOpacity: s.backgroundOpacity,
        backgroundBlur: s.backgroundBlur,
        backgroundDim: s.backgroundDim,
        backgroundVignette: s.backgroundVignette,
        stageTransparent: s.stageTransparent,
        videoPlaying: s.videoPlaying,
        backgroundMusicAssetID: s.backgroundMusicAssetID,
        backgroundMusicEnabled: s.backgroundMusicEnabled,
        backgroundMusicVolume: s.backgroundMusicVolume,
        effects: s.effects,
        overlayAssetID: s.overlayAssetID,
        overlayOpacity: s.overlayOpacity,
        overlayBlendMode: s.overlayBlendMode,
        overlayLayer: s.overlayLayer ?? 'front',
        zoom: s.zoom,
        modelPosition: s.modelPosition,
        modelZoomLimits: s.modelZoomLimits,
        modelDragLimits: s.modelDragLimits,
      }),
      merge: (stored, state) => {
        const saved = stored as Partial<State> | undefined
        const modelZoomLimits = validModelZoomLimits(saved?.modelZoomLimits)
          ? saved.modelZoomLimits
          : defaultModelZoomLimits
        const modelDragLimits = validModelDragLimits(saved?.modelDragLimits)
          ? saved.modelDragLimits
          : defaultModelDragLimits
        return {
          ...state,
          ...saved,
          backgroundOpacity: preferenceNumber(
            saved?.backgroundOpacity,
            state.backgroundOpacity,
            0,
            1,
          ),
          backgroundBlur: preferenceNumber(saved?.backgroundBlur, state.backgroundBlur, 0, 30),
          backgroundDim: preferenceNumber(saved?.backgroundDim, state.backgroundDim, 0, 0.8),
          backgroundVignette: preferenceNumber(
            saved?.backgroundVignette,
            state.backgroundVignette,
            0,
            1,
          ),
          backgroundMusicVolume: preferenceNumber(
            saved?.backgroundMusicVolume,
            state.backgroundMusicVolume,
            0,
            2,
          ),
          zoom: clampModelZoom(saved?.zoom ?? state.zoom, modelZoomLimits),
          modelPosition: clampModelPosition(saved?.modelPosition, modelDragLimits),
          modelZoomLimits,
          modelDragLimits,
        }
      },
    },
  ),
)
/** 显示一条全局 Toast 提示（自动由布局在数秒后清除）。 */
export function notify(message: string) {
  useStudio.setState({ notice: message })
}
