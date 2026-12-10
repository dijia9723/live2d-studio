/** 文件职责：画布元素、共享计数器和布局编辑状态；仅用户配置持久化到本机。 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CanvasCounter, CanvasInsertPreset, CanvasRect, CanvasWidget } from '../types/canvas'
import {
  announcementHTML,
  canvasPresetSizes,
  clampCanvasRect,
  clockHTML,
  commandListHTML,
  counterValue,
  defaultCounterHTML,
  doubleCounterHTML,
  finiteNumber,
  giftMenuHTML,
  giftThanksHTML,
  liveClockHTML,
  liveDanmakuHTML,
  liveFundHTML,
  liveStatsHTML,
  liveWelcomeHTML,
  statusHTML,
  maxCanvasCounters,
  maxCanvasWidgets,
  refreshLegacyWidgetTemplate,
  starterHTML,
} from '../utils/canvas'

interface CanvasState {
  widgets: CanvasWidget[]
  counters: CanvasCounter[]
  editing: boolean
  selectedID: string | null
  dragPreset: CanvasInsertPreset | null
  managerTab: 'widgets' | 'data'
  removed: { widget: CanvasWidget; index: number } | null
  setEditing: (editing: boolean) => void
  setManagerTab: (tab: 'widgets' | 'data') => void
  selectWidget: (id: string) => void
  bringToFront: (id: string) => void
  setDragPreset: (preset: CanvasInsertPreset | null) => void
  addWidget: (preset?: CanvasInsertPreset, rect?: Partial<CanvasRect>) => string | null
  updateWidget: (id: string, patch: Partial<CanvasWidget>) => void
  duplicateWidget: (id: string) => void
  moveWidget: (id: string, direction: number) => void
  removeWidget: (id: string) => void
  undoRemove: () => void
  addCounter: () => void
  updateCounter: (id: string, patch: Partial<CanvasCounter>) => void
  adjustCounter: (id: string, direction: number) => void
  toggleCounter: (id: string) => void
  resetCounter: (id: string) => void
  removeCounter: (id: string) => void
}

function newCounter(index: number): CanvasCounter {
  return {
    id: crypto.randomUUID(),
    name: `计数 ${index}`,
    mode: 'manual',
    value: 0,
    initialValue: 0,
    step: 1,
    intervalSeconds: 1,
    running: false,
    startedAt: Date.now(),
  }
}

export const useCanvas = create<CanvasState>()(
  persist(
    (set, get) => ({
      widgets: [],
      counters: [],
      editing: false,
      selectedID: null,
      dragPreset: null,
      managerTab: 'widgets',
      removed: null,
      setEditing: (editing) => set({ editing }),
      setManagerTab: (managerTab) => set({ managerTab }),
      selectWidget: (selectedID) => set({ selectedID, editing: true, managerTab: 'widgets' }),
      bringToFront: (id) =>
        set((state) => {
          const selected = state.widgets.find((widget) => widget.id === id)
          if (!selected || state.widgets.at(-1)?.id === id) return state
          return { widgets: [...state.widgets.filter((widget) => widget.id !== id), selected] }
        }),
      setDragPreset: (dragPreset) => set({ dragPreset }),
      addWidget: (preset = 'counter', point) => {
        const { widgets, counters } = get()
        if (widgets.length >= maxCanvasWidgets) return null
        const isTitle = preset === 'title'
        const needsCounters = ['counter', 'double', 'fund'].includes(preset)
        const required = preset === 'double' || preset === 'fund' ? 2 : needsCounters ? 1 : 0
        const nextCounters = [...counters]
        while (nextCounters.length < required && nextCounters.length < maxCanvasCounters) {
          const counter = newCounter(nextCounters.length + 1)
          if (preset === 'fund') counter.name = nextCounters.length === 0 ? '干饭基金' : '本场入账'
          nextCounters.push(counter)
        }
        const id = crypto.randomUUID()
        const size = canvasPresetSizes[preset]
        const offset = widgets.length % 6
        const rect = clampCanvasRect({
          x: point?.x ?? 8 + offset * 4,
          y: point?.y ?? 9 + offset * 6,
          ...size,
        })
        const aliases =
          preset === 'double' || preset === 'fund'
            ? ['count', 'second']
            : needsCounters
              ? ['count']
              : []
        const names: Record<CanvasInsertPreset, string> = {
          title: '标题',
          counter: '数据卡片',
          double: '双数据卡',
          clock: '时钟',
          status: '直播状态',
          note: '留言便签',
          html: 'HTML 卡片',
          stats: '互动统计',
          fund: '干饭基金',
          liveClock: 'LIVE 时钟',
          giftMenu: '礼物玩法表',
          giftThanks: '礼物感谢',
          welcome: '进场欢迎',
          danmaku: '互动弹幕',
          commands: '互动指令单',
        }
        const templates: Record<CanvasInsertPreset, string> = {
          title: '',
          counter: defaultCounterHTML,
          double: doubleCounterHTML,
          clock: clockHTML,
          status: statusHTML,
          note: announcementHTML,
          html: starterHTML,
          stats: liveStatsHTML,
          fund: liveFundHTML,
          liveClock: liveClockHTML,
          giftMenu: giftMenuHTML,
          giftThanks: giftThanksHTML,
          welcome: liveWelcomeHTML,
          danmaku: liveDanmakuHTML,
          commands: commandListHTML,
        }
        const widget: CanvasWidget = {
          id,
          kind: isTitle ? 'title' : 'html',
          name: names[preset],
          ...rect,
          visible: true,
          locked: false,
          opacity: 1,
          surfaceOpacity: 0,
          layer: 'behind',
          text: '在这里写下你的标题',
          fontSize: 32,
          color: '#ffffff',
          bold: true,
          align: 'left',
          html: templates[preset],
          bindings: aliases.map((alias, index) => ({
            id: crypto.randomUUID(),
            alias,
            counterID: nextCounters[index]?.id ?? nextCounters[0]?.id ?? '',
          })),
        }
        set({
          widgets: [...widgets, widget],
          counters: nextCounters,
          selectedID: id,
          editing: true,
          managerTab: 'widgets',
        })
        return id
      },
      updateWidget: (id, patch) =>
        set((state) => ({
          widgets: state.widgets.map((widget) =>
            widget.id === id
              ? { ...widget, ...patch, id: widget.id, ...clampCanvasRect({ ...widget, ...patch }) }
              : widget,
          ),
        })),
      duplicateWidget: (id) => {
        const { widgets } = get()
        const widget = widgets.find((item) => item.id === id)
        if (!widget || widgets.length >= maxCanvasWidgets) return
        const copy = {
          ...widget,
          id: crypto.randomUUID(),
          name: `${widget.name} 副本`,
          locked: false,
          bindings: widget.bindings.map((binding) => ({ ...binding, id: crypto.randomUUID() })),
          ...clampCanvasRect({ ...widget, x: widget.x + 3, y: widget.y + 3 }),
        }
        set({
          widgets: [...widgets, copy],
          selectedID: copy.id,
          editing: true,
          managerTab: 'widgets',
        })
      },
      moveWidget: (id, direction) =>
        set((state) => {
          const widgets = [...state.widgets]
          const index = widgets.findIndex((item) => item.id === id)
          if (index < 0) return state
          const siblings = widgets.filter(
            (item) => (item.layer ?? 'behind') === (widgets[index].layer ?? 'behind'),
          )
          const siblingIndex = siblings.findIndex((item) => item.id === id)
          const next =
            siblings[Math.max(0, Math.min(siblings.length - 1, siblingIndex + direction))]
          const target = widgets.findIndex((item) => item.id === next.id)
          ;[widgets[index], widgets[target]] = [widgets[target], widgets[index]]
          return { widgets }
        }),
      removeWidget: (id) =>
        set((state) => {
          const index = state.widgets.findIndex((item) => item.id === id)
          if (index < 0) return state
          return {
            widgets: state.widgets.filter((item) => item.id !== id),
            selectedID: state.selectedID === id ? null : state.selectedID,
            removed: { widget: state.widgets[index], index },
          }
        }),
      undoRemove: () =>
        set((state) => {
          if (!state.removed || state.widgets.length >= maxCanvasWidgets) return state
          const widgets = [...state.widgets]
          widgets.splice(state.removed.index, 0, state.removed.widget)
          return {
            widgets,
            removed: null,
            selectedID: state.removed.widget.id,
            editing: true,
            managerTab: 'widgets',
          }
        }),
      addCounter: () =>
        set((state) =>
          state.counters.length >= maxCanvasCounters
            ? state
            : { counters: [...state.counters, newCounter(state.counters.length + 1)] },
        ),
      updateCounter: (id, patch) =>
        set((state) => ({
          counters: state.counters.map((counter) => {
            if (counter.id !== id) return counter
            const now = Date.now()
            const next = {
              ...counter,
              ...patch,
              id: counter.id,
              value: finiteNumber(patch.value ?? counterValue(counter, now)),
              startedAt: now,
            }
            next.step = Math.max(0.000001, finiteNumber(next.step, 1))
            next.initialValue = finiteNumber(next.initialValue)
            next.intervalSeconds = Math.max(
              1,
              Math.min(86400, finiteNumber(next.intervalSeconds, 1)),
            )
            if (next.mode === 'manual') next.running = false
            // 重命名不应重置自动累加的周期。
            if (Object.keys(patch).every((key) => key === 'name'))
              return { ...counter, name: next.name }
            return next
          }),
        })),
      adjustCounter: (id, direction) =>
        set((state) => ({
          counters: state.counters.map((counter) =>
            counter.id === id
              ? { ...counter, value: finiteNumber(counter.value + direction * counter.step) }
              : counter,
          ),
        })),
      toggleCounter: (id) => {
        const counter = get().counters.find((item) => item.id === id)
        if (counter?.mode === 'auto') get().updateCounter(id, { running: !counter.running })
      },
      resetCounter: (id) => {
        const counter = get().counters.find((item) => item.id === id)
        if (counter) get().updateCounter(id, { value: counter.initialValue })
      },
      removeCounter: (id) =>
        set((state) =>
          state.widgets.some((widget) =>
            widget.bindings.some((binding) => binding.counterID === id),
          )
            ? state
            : { counters: state.counters.filter((item) => item.id !== id) },
        ),
    }),
    {
      name: 'live2d-studio-canvas',
      version: 7,
      partialize: ({ widgets, counters }) => ({ widgets, counters }),
      migrate: (persisted, version) => {
        const state = persisted as { widgets?: CanvasWidget[]; counters?: CanvasCounter[] }
        return {
          ...state,
          counters: state.counters ?? [],
          widgets: (state.widgets ?? []).map((widget): CanvasWidget => ({
            ...widget,
            surfaceOpacity: Number.isFinite(widget.surfaceOpacity)
              ? version < 7 && widget.surfaceOpacity === 1
                ? 0
                : Math.max(0, Math.min(1, widget.surfaceOpacity))
              : 0,
            layer: widget.layer === 'front' ? 'front' : 'behind',
            // 仅升级未修改的内置计数卡，用户自定义模板保持不变。
            html: version < 5 ? refreshLegacyWidgetTemplate(widget.html) : widget.html,
          })),
        }
      },
    },
  ),
)
