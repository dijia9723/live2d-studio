/** 文件职责：画布标题、HTML 组件及共享计数数据的类型。 */

export interface CanvasCounter {
  id: string
  name: string
  mode: 'manual' | 'auto'
  value: number
  initialValue: number
  step: number
  intervalSeconds: number
  running: boolean
  startedAt: number
}

export interface CanvasBinding {
  id: string
  alias: string
  counterID: string
}

export interface CanvasRect {
  x: number
  y: number
  width: number
  height: number
}

export type CanvasWidgetKind = 'title' | 'html'

/** 左侧组件库可直接插入的预设；双计数与 HTML 模板最终仍复用 title/html 两种渲染器。 */
export type CanvasInsertPreset =
  | 'title'
  | 'counter'
  | 'double'
  | 'clock'
  | 'status'
  | 'note'
  | 'html'
  | 'stats'
  | 'fund'
  | 'liveClock'
  | 'giftMenu'
  | 'giftThanks'
  | 'welcome'
  | 'danmaku'
  | 'commands'

export type CanvasResizeDirection = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

export interface CanvasWidget extends CanvasRect {
  id: string
  kind: CanvasWidgetKind
  name: string
  visible: boolean
  locked: boolean
  /** 整个组件（含文字）的不透明度。 */
  opacity: number
  /** 仅卡片底板、边框与阴影的不透明度，文字保持清晰。 */
  surfaceOpacity: number
  /** 相对于皮套的显示层级，缺省为皮套下方。 */
  layer?: 'behind' | 'front'
  text: string
  fontSize: number
  color: string
  bold: boolean
  align: 'left' | 'center' | 'right'
  html: string
  bindings: CanvasBinding[]
}
