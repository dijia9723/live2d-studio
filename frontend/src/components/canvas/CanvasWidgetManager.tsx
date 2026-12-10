/** 文件职责：可拖拽组件库、画布元素列表、布局开关及元素 / 计数数据面板。 */
import { useState } from 'react'
import type { DragEvent } from 'react'
import {
  Braces,
  ChartNoAxesColumnIncreasing,
  Check,
  Clock3,
  Code2,
  Columns2,
  CircleDollarSign,
  Eye,
  EyeOff,
  GripVertical,
  HandHeart,
  ListOrdered,
  LockKeyhole,
  MessageSquareText,
  MessagesSquare,
  MousePointer2,
  Radio,
  ScrollText,
  Trash2,
  Type,
  Undo2,
  UnlockKeyhole,
  UserRoundPlus,
} from 'lucide-react'
import { useCanvas } from '../../store/canvas'
import {
  canvasDragMime,
  canvasInsertGroups,
  canvasInsertOptions,
  maxCanvasWidgets,
} from '../../utils/canvas'
import type { CanvasInsertPreset } from '../../types/canvas'
import CanvasCounterManager from './CanvasCounterManager'
import CanvasWidgetEditor from './CanvasWidgetEditor'

const presetIcons = {
  title: Type,
  counter: Braces,
  double: Columns2,
  clock: Clock3,
  status: Radio,
  note: MessageSquareText,
  html: Code2,
  stats: ChartNoAxesColumnIncreasing,
  fund: CircleDollarSign,
  liveClock: Radio,
  giftMenu: ListOrdered,
  giftThanks: HandHeart,
  welcome: UserRoundPlus,
  danmaku: MessagesSquare,
  commands: ScrollText,
} as const

export default function CanvasWidgetManager() {
  const s = useCanvas()
  const tab = s.managerTab
  const setTab = s.setManagerTab
  const [dragging, setDragging] = useState<CanvasInsertPreset | null>(null)
  const selected = s.widgets.find((widget) => widget.id === s.selectedID)
  const add = (preset: CanvasInsertPreset) => {
    s.addWidget(preset)
    setTab('widgets')
  }
  const startDrag = (event: DragEvent<HTMLButtonElement>, preset: CanvasInsertPreset) => {
    if (s.widgets.length >= maxCanvasWidgets) {
      event.preventDefault()
      return
    }
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData(canvasDragMime, preset)
    // 兼容只读取 text/plain 的拖放目标，同时保留应用内的精确类型。
    event.dataTransfer.setData('text/plain', `canvas-preset:${preset}`)
    setDragging(preset)
    s.setDragPreset(preset)
  }
  return (
    <div className="canvas-widget-manager">
      <div className="canvas-section-heading canvas-library-heading">
        <div>
          <h3>组件库</h3>
          <p>拖到舞台任意位置，或点击快速添加。</p>
        </div>
        <button
          className={`canvas-small-button canvas-edit-toggle ${s.editing ? 'active' : ''}`}
          aria-pressed={s.editing}
          onClick={() => s.setEditing(!s.editing)}
        >
          {s.editing ? <Check size={14} /> : <MousePointer2 size={14} />}
          {s.editing ? '完成' : '编辑布局'}
        </button>
      </div>
      <div className="canvas-preset-groups" aria-label="可添加的画布组件">
        {canvasInsertGroups.map((group) => (
          <section className="canvas-preset-group" key={group.id}>
            <div className="canvas-preset-group-label">
              <span>{group.name}</span>
              <small>{group.id === 'live' ? '连接直播消息后自动更新' : '自由拖放与编辑'}</small>
            </div>
            <div className="canvas-preset-grid">
              {canvasInsertOptions
                .filter((preset) => preset.group === group.id)
                .map((preset) => {
                  const Icon = presetIcons[preset.id]
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`canvas-preset-card ${dragging === preset.id ? 'is-dragging' : ''}`}
                      draggable={s.widgets.length < maxCanvasWidgets}
                      disabled={s.widgets.length >= maxCanvasWidgets}
                      onDragStart={(event) => startDrag(event, preset.id)}
                      onDragEnd={() => {
                        setDragging(null)
                        s.setDragPreset(null)
                      }}
                      onClick={() => add(preset.id)}
                      title={`添加${preset.name}，也可直接拖到画布`}
                    >
                      <span className="canvas-preset-icon">
                        <Icon size={16} />
                      </span>
                      <span className="canvas-preset-copy">
                        <strong>{preset.name}</strong>
                        <small>{preset.description}</small>
                      </span>
                      <GripVertical className="canvas-preset-grip" size={13} aria-hidden="true" />
                    </button>
                  )
                })}
            </div>
          </section>
        ))}
      </div>
      {s.widgets.length >= maxCanvasWidgets && (
        <p className="canvas-field-error">
          最多添加 {maxCanvasWidgets} 个组件，请先删除不需要的组件。
        </p>
      )}
      <div className="canvas-manager-tabs" role="group" aria-label="画布管理分类">
        <button aria-pressed={tab === 'widgets'} onClick={() => setTab('widgets')}>
          元素 <span>{s.widgets.length}</span>
        </button>
        <button aria-pressed={tab === 'data'} onClick={() => setTab('data')}>
          计数数据 <span>{s.counters.length}</span>
        </button>
      </div>
      {tab === 'data' ? (
        <CanvasCounterManager />
      ) : (
        <>
          {!s.widgets.length && (
            <div className="canvas-empty">
              <Braces size={25} />
              <strong>从上方拖入第一个组件</strong>
              <p>标题、数据卡和 HTML 卡片都可以自由堆放。</p>
            </div>
          )}
          <div className="canvas-widget-list">
            {[
              ...s.widgets.filter((widget) => widget.layer === 'front').reverse(),
              ...s.widgets.filter((widget) => widget.layer !== 'front').reverse(),
            ].map((widget) => (
              <div
                className={`canvas-widget-row ${s.selectedID === widget.id ? 'active' : ''}`}
                key={widget.id}
              >
                <button
                  className="canvas-widget-select"
                  aria-pressed={s.selectedID === widget.id}
                  onClick={() => s.selectWidget(widget.id)}
                >
                  {widget.kind === 'title' ? <Type size={15} /> : <Braces size={15} />}
                  <span>{widget.name || '未命名元素'}</span>
                </button>
                <button
                  className="canvas-icon-button"
                  title={widget.visible ? '隐藏' : '显示'}
                  aria-label={`${widget.visible ? '隐藏' : '显示'} ${widget.name}`}
                  aria-pressed={widget.visible}
                  onClick={() => s.updateWidget(widget.id, { visible: !widget.visible })}
                >
                  {widget.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
                <button
                  className="canvas-icon-button"
                  title={widget.locked ? '解锁' : '锁定位置'}
                  aria-label={`${widget.locked ? '解锁' : '锁定'} ${widget.name}`}
                  aria-pressed={widget.locked}
                  onClick={() => s.updateWidget(widget.id, { locked: !widget.locked })}
                >
                  {widget.locked ? <LockKeyhole size={14} /> : <UnlockKeyhole size={14} />}
                </button>
                <button
                  className="canvas-icon-button danger"
                  aria-label={`删除 ${widget.name}`}
                  onClick={() => s.removeWidget(widget.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          {s.removed && (
            <button
              className="canvas-undo canvas-small-button"
              disabled={s.widgets.length >= maxCanvasWidgets}
              onClick={s.undoRemove}
            >
              <Undo2 size={13} />
              撤销删除「{s.removed.widget.name}」
            </button>
          )}
          {selected && <CanvasWidgetEditor key={selected.id} widget={selected} />}
          {!!s.widgets.length && (
            <p className="canvas-help">
              可在元素设置中调整皮套前后层级，同层组件点选或拖动时自动置顶。布局与计数自动保存在本机。
            </p>
          )}
        </>
      )}
    </div>
  )
}
