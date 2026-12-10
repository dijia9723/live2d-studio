/** 文件职责：自由画布的拖放接收、卡片移动、八向缩放、层叠与键盘操作。 */
import { Fragment, useEffect, useRef, useState } from 'react'
import type { CSSProperties, DragEvent as ReactDragEvent, KeyboardEvent, PointerEvent } from 'react'
import { Copy, Grip, LockKeyhole, Trash2, UnlockKeyhole } from 'lucide-react'
import type {
  CanvasInsertPreset,
  CanvasRect,
  CanvasResizeDirection,
  CanvasWidget,
} from '../../types/canvas'
import type { LiveState } from '../../api/live'
import { useCanvas } from '../../store/canvas'
import { useCanvasClock } from '../../hooks/useCanvasClock'
import {
  canvasDragMime,
  canvasPresetSizes,
  canvasRectAtPoint,
  clampCanvasRect,
  maxCanvasWidgets,
  resizeCanvasRect,
} from '../../utils/canvas'
import CanvasHTML from './CanvasHTML'

interface DragState {
  id: string
  mode: 'move' | 'resize'
  direction: CanvasResizeDirection
  pointerID: number
  startX: number
  startY: number
  rect: CanvasRect
  bounds: DOMRect
  moved: boolean
}

const resizeDirections: CanvasResizeDirection[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const resizeLabels: Record<CanvasResizeDirection, string> = {
  nw: '左上角',
  n: '顶部',
  ne: '右上角',
  e: '右侧',
  se: '右下角',
  s: '底部',
  sw: '左下角',
  w: '左侧',
}
const dragMimeTypes = [canvasDragMime, 'text/plain']

/** onInspect 将选中的元素同步到左侧组件设置。 */
export default function CanvasLayer({
  onInspect,
  controlsVisible = true,
  scale = 1,
  liveState,
}: {
  onInspect: () => void
  controlsVisible?: boolean
  scale?: number
  liveState?: LiveState
}) {
  const s = useCanvas()
  const draggingFromLibrary = !!s.dragPreset && controlsVisible
  const editing = s.editing && controlsVisible
  const layer = useRef<HTMLDivElement>(null)
  const drag = useRef<DragState | null>(null)
  const lastDraft = useRef<{ id: string; rect: CanvasRect } | null>(null)
  const [draft, setDraft] = useState<{ id: string; rect: CanvasRect } | null>(null)
  const [dropPoint, setDropPoint] = useState<{ x: number; y: number } | null>(null)
  const [dropPreset, setDropPreset] = useState<CanvasInsertPreset>('counter')
  const [showHint, setShowHint] = useState(false)
  const hintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const hasClock = s.widgets.some(
    (widget) =>
      widget.visible &&
      (/\{\{\s*(?:time|date)\s*\}\}/.test(widget.html) ||
        /\{\{\s*liveElapsed\s*\}\}/.test(widget.html)),
  )
  const now = useCanvasClock(s.counters, hasClock)
  const canAdd = s.widgets.length < maxCanvasWidgets

  const pointFromClient = (clientX: number, clientY: number, bounds: DOMRect) => ({
    x: ((clientX - bounds.left) / bounds.width) * 100,
    y: ((clientY - bounds.top) / bounds.height) * 100,
  })

  const begin = (
    event: PointerEvent<HTMLElement>,
    widget: CanvasWidget,
    mode: DragState['mode'],
    direction: CanvasResizeDirection = 'se',
  ) => {
    if (!editing || event.button !== 0 || !layer.current || drag.current) return
    // 编辑状态下锁定卡片也不能把指针操作透传给角色。
    event.preventDefault()
    event.stopPropagation()
    s.selectWidget(widget.id)
    s.bringToFront(widget.id)
    onInspect()
    const owner = event.currentTarget.closest<HTMLElement>('[data-widget-id]')!
    owner.focus({ preventScroll: true })
    if (widget.locked) return
    const bounds = layer.current.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    drag.current = {
      id: widget.id,
      mode,
      direction,
      pointerID: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      rect: { x: widget.x, y: widget.y, width: widget.width, height: widget.height },
      bounds,
      moved: false,
    }
    owner.setPointerCapture(event.pointerId)
    layer.current.classList.add('is-interacting')
  }

  const move = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current
    if (!current || current.pointerID !== event.pointerId) return
    const totalX = ((event.clientX - current.startX) / current.bounds.width) * 100
    const totalY = ((event.clientY - current.startY) / current.bounds.height) * 100
    if (Math.abs(totalX) > 0.15 || Math.abs(totalY) > 0.15) current.moved = true
    const rect =
      current.mode === 'move'
        ? clampCanvasRect({
            ...current.rect,
            x: current.rect.x + totalX,
            y: current.rect.y + totalY,
          })
        : resizeCanvasRect(current.rect, current.direction, totalX, totalY)
    const next = { id: current.id, rect }
    setDraft(next)
    // pointerup 可能发生在下一次 React 渲染前，保存最新坐标供提交使用。
    lastDraft.current = next
  }

  const finish = (event: PointerEvent<HTMLElement>, cancelled = false) => {
    const current = drag.current
    if (!current || current.pointerID !== event.pointerId) return
    drag.current = null
    layer.current?.classList.remove('is-interacting')
    if (!cancelled && lastDraft.current?.id === current.id && current.moved)
      s.updateWidget(current.id, lastDraft.current.rect)
    setDraft(null)
    lastDraft.current = null
    const owner = event.currentTarget.closest<HTMLElement>('[data-widget-id]')
    if (owner?.hasPointerCapture(event.pointerId)) owner.releasePointerCapture(event.pointerId)
  }

  const flashHint = () => {
    clearTimeout(hintTimer.current)
    setShowHint(true)
    hintTimer.current = setTimeout(() => setShowHint(false), 3600)
  }

  // 进入编辑时短暂提示；完成编辑或组件被删除后立即清理所有临时状态。
  useEffect(() => {
    if (editing) flashHint()
    else {
      drag.current = null
      setDraft(null)
      lastDraft.current = null
      setDropPoint(null)
      setShowHint(false)
      useCanvas.getState().setDragPreset(null)
    }
    return () => clearTimeout(hintTimer.current)
  }, [editing])

  useEffect(() => {
    // 节点在拖动中被删除时，pointercancel 不一定触发；主动废弃旧拖动会话。
    if (drag.current && !s.widgets.some((widget) => widget.id === drag.current?.id)) {
      drag.current = null
      lastDraft.current = null
      setDraft(null)
      layer.current?.classList.remove('is-interacting')
    }
    if (!s.widgets.length && s.editing) {
      s.setEditing(false)
      s.setDragPreset(null)
      setDropPoint(null)
      setShowHint(false)
    }
  }, [s.widgets, s.editing])

  useEffect(() => {
    clearTimeout(hintTimer.current)
    setShowHint(false)
  }, [s.widgets.length])

  // 拖出浏览器或松开在画布外时，清理落点预览与左侧拖拽态。
  useEffect(() => {
    if (!draggingFromLibrary) {
      setDropPoint(null)
      return
    }
    const reset = () => {
      setDropPoint(null)
      useCanvas.getState().setDragPreset(null)
    }
    window.addEventListener('dragend', reset)
    window.addEventListener('drop', reset)
    return () => {
      window.removeEventListener('dragend', reset)
      window.removeEventListener('drop', reset)
    }
  }, [draggingFromLibrary])

  const nudge = (event: KeyboardEvent<HTMLElement>, widget: CanvasWidget, resize = false) => {
    if (!editing || widget.locked) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault()
      event.stopPropagation()
      const amount = event.shiftKey ? 5 : 1
      const dx = event.key === 'ArrowRight' ? amount : event.key === 'ArrowLeft' ? -amount : 0
      const dy = event.key === 'ArrowDown' ? amount : event.key === 'ArrowUp' ? -amount : 0
      s.updateWidget(
        widget.id,
        resize
          ? resizeCanvasRect(widget, 'se', dx, dy)
          : clampCanvasRect({ ...widget, x: widget.x + dx, y: widget.y + dy }),
      )
    }
  }

  const readPreset = (event: ReactDragEvent): CanvasInsertPreset | null => {
    const raw =
      event.dataTransfer.getData(canvasDragMime) ||
      (event.dataTransfer.getData('text/plain').startsWith('canvas-preset:')
        ? event.dataTransfer.getData('text/plain').slice('canvas-preset:'.length)
        : '')
    return raw && raw in canvasPresetSizes ? (raw as CanvasInsertPreset) : null
  }

  const dragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!editing && !draggingFromLibrary) return
    if (!canAdd) return
    const types = [...event.dataTransfer.types]
    if (!types.some((type) => dragMimeTypes.includes(type))) return
    const preset = readPreset(event) ?? s.dragPreset
    if (!preset) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'copy'
    const bounds = layer.current?.getBoundingClientRect()
    if (!bounds) return
    setDropPreset(preset)
    setDropPoint(pointFromClient(event.clientX, event.clientY, bounds))
  }

  const drop = (event: ReactDragEvent<HTMLDivElement>) => {
    const preset = readPreset(event) ?? s.dragPreset
    if ((!editing && !draggingFromLibrary) || !canAdd || !preset || !layer.current) return
    event.preventDefault()
    event.stopPropagation()
    const bounds = layer.current.getBoundingClientRect()
    const point = pointFromClient(event.clientX, event.clientY, bounds)
    const rect = canvasRectAtPoint(point, canvasPresetSizes[preset])
    s.addWidget(preset, rect)
    s.setDragPreset(null)
    onInspect()
    setDropPoint(null)
  }

  const previewRect = dropPoint ? canvasRectAtPoint(dropPoint, canvasPresetSizes[dropPreset]) : null

  return (
    <div
      ref={layer}
      className={`canvas-elements ${editing ? 'is-editing' : ''} ${draggingFromLibrary ? 'is-dragging-from-library' : ''} ${dropPoint ? 'is-drop-target' : ''}`}
      aria-label="自由画布组件"
      style={
        {
          inset: `${64 * scale}px auto auto ${12 * scale}px`,
          width: `calc(100% - ${24 * scale}px)`,
          height: `calc(100% - ${120 * scale}px)`,
          '--canvas-scale': scale,
        } as CSSProperties
      }
      onDragOver={dragOver}
      onDragLeave={(event) => {
        const bounds = layer.current?.getBoundingClientRect()
        const outside = bounds
          ? event.clientX <= bounds.left ||
            event.clientX >= bounds.right ||
            event.clientY <= bounds.top ||
            event.clientY >= bounds.bottom
          : true
        const movedToOutside =
          event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)
        if (outside || movedToOutside) setDropPoint(null)
      }}
      onDrop={drop}
    >
      {draggingFromLibrary && <div className="canvas-drop-capture" />}
      {s.widgets
        .filter((widget) => widget.visible)
        .map((widget) => {
          const rect = draft?.id === widget.id ? draft.rect : widget
          const selected = s.selectedID === widget.id && editing
          const position = {
            left: `${rect.x}%`,
            top: `${rect.y}%`,
            width: `${rect.width}%`,
            height: `${rect.height}%`,
          }
          return (
            <Fragment key={widget.id}>
              <div
                data-widget-content={widget.id}
                className={`canvas-element canvas-element-${widget.kind}`}
                style={{ ...position, zIndex: widget.layer === 'front' ? 4 : 0 }}
              >
                <div className="canvas-element-content" style={{ opacity: widget.opacity }}>
                  {widget.kind === 'title' ? (
                    <div
                      className="canvas-title"
                      style={{
                        color: widget.color,
                        fontSize: widget.fontSize,
                        fontWeight: widget.bold ? 700 : 400,
                        textAlign: widget.align,
                      }}
                    >
                      {widget.text}
                    </div>
                  ) : (
                    <CanvasHTML
                      widget={widget}
                      counters={s.counters}
                      now={now}
                      liveState={liveState}
                    />
                  )}
                </div>
              </div>
              {editing && (
                <div
                  data-widget-id={widget.id}
                  className={`canvas-element-editor ${selected ? 'is-selected' : ''} ${widget.locked ? 'is-locked' : ''} ${draft?.id === widget.id ? 'is-dragging' : ''}`}
                  style={position}
                  role="group"
                  tabIndex={editing ? 0 : -1}
                  aria-label={`${widget.name}${widget.locked ? '，已锁定' : '，方向键移动，Shift 加速，Delete 删除'}`}
                  onFocus={() => {
                    if (editing) s.selectWidget(widget.id)
                  }}
                  onPointerDown={(event) => begin(event, widget, 'move')}
                  onPointerMove={move}
                  onPointerUp={(event) => finish(event)}
                  onPointerCancel={(event) => finish(event, true)}
                  onLostPointerCapture={(event) => finish(event, true)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return
                    nudge(event, widget)
                    if (
                      editing &&
                      !widget.locked &&
                      (event.key === 'Delete' || event.key === 'Backspace')
                    ) {
                      event.preventDefault()
                      s.removeWidget(widget.id)
                    }
                    if (
                      editing &&
                      (event.ctrlKey || event.metaKey) &&
                      event.key.toLowerCase() === 'd'
                    ) {
                      event.preventDefault()
                      s.duplicateWidget(widget.id)
                    }
                  }}
                >
                  {editing && (
                    <span className="canvas-element-label">
                      {widget.locked ? <LockKeyhole size={10} /> : <Grip size={10} />}
                      <span>{widget.name}</span>
                    </span>
                  )}
                  {selected && (
                    <div
                      className="canvas-card-actions"
                      role="toolbar"
                      aria-label={`${widget.name} 快捷操作`}
                    >
                      <button
                        type="button"
                        aria-label={`复制 ${widget.name}`}
                        title="复制（Ctrl+D）"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => s.duplicateWidget(widget.id)}
                      >
                        <Copy size={11} />
                      </button>
                      <button
                        type="button"
                        aria-label={widget.locked ? `解锁 ${widget.name}` : `锁定 ${widget.name}`}
                        title={widget.locked ? '解锁位置' : '锁定位置'}
                        aria-pressed={widget.locked}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => s.updateWidget(widget.id, { locked: !widget.locked })}
                      >
                        {widget.locked ? <UnlockKeyhole size={11} /> : <LockKeyhole size={11} />}
                      </button>
                      <button
                        type="button"
                        className="danger"
                        aria-label={`删除 ${widget.name}`}
                        title="删除（Delete）"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={() => s.removeWidget(widget.id)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}
                  {selected &&
                    !widget.locked &&
                    resizeDirections.map((direction) => (
                      <button
                        key={direction}
                        type="button"
                        className={`canvas-resize-handle canvas-resize-${direction}`}
                        aria-label={`调整 ${widget.name} ${resizeLabels[direction]}大小，方向键微调`}
                        onPointerDown={(event) => begin(event, widget, 'resize', direction)}
                        onPointerMove={move}
                        onPointerUp={(event) => finish(event)}
                        onPointerCancel={(event) => finish(event, true)}
                        onLostPointerCapture={(event) => finish(event, true)}
                        onKeyDown={(event) => nudge(event, widget, true)}
                      />
                    ))}
                </div>
              )}
            </Fragment>
          )
        })}
      {previewRect && (
        <div
          className="canvas-drop-preview"
          style={{
            left: `${previewRect.x}%`,
            top: `${previewRect.y}%`,
            width: `${previewRect.width}%`,
            height: `${previewRect.height}%`,
          }}
        >
          <span>松开即可添加</span>
        </div>
      )}
      {draggingFromLibrary && !s.widgets.length && !dropPoint && (
        <div className="canvas-empty-drop" aria-hidden="true">
          <span className="canvas-empty-drop-icon">
            <Grip size={22} />
          </span>
          <strong>把左侧组件拖到这里</strong>
          <small>也可以点击组件快速添加，随后自由拖动、缩放和叠放</small>
        </div>
      )}
      {editing && showHint && !!s.widgets.length && (
        <span className="canvas-edit-hint">
          拖动移动 · 八向缩放 · Shift + 方向键加速 · Ctrl/⌘ + D 复制
        </span>
      )}
    </div>
  )
}
