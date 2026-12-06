/** 文件职责：计数推导、画布边界约束和 HTML 模板的数据绑定。 */
import type {
  CanvasBinding,
  CanvasCounter,
  CanvasInsertPreset,
  CanvasRect,
  CanvasResizeDirection,
} from '../types/canvas'

export const maxCanvasWidgets = 50
export const maxCanvasCounters = 50
export const maxWidgetHTML = 50000
export const canvasDragMime = 'application/x-live2d-canvas-preset'

export const canvasPresetSizes: Record<CanvasInsertPreset, Pick<CanvasRect, 'width' | 'height'>> = {
  title: { width: 60, height: 12 },
  counter: { width: 46, height: 16 },
  double: { width: 64, height: 19 },
  clock: { width: 34, height: 16 },
  status: { width: 37, height: 10 },
  note: { width: 42, height: 24 },
  html: { width: 48, height: 21 },
}

export const canvasInsertOptions: Array<{
  id: CanvasInsertPreset
  name: string
  description: string
}> = [
  { id: 'title', name: '标题文字', description: '舞台标语与说明' },
  { id: 'counter', name: '数据卡片', description: '实时计数与目标' },
  { id: 'double', name: '双数据卡', description: '两组统计并排' },
  { id: 'clock', name: '时钟卡片', description: '本地时间与日期' },
  { id: 'status', name: '状态标签', description: '直播与在线状态' },
  { id: 'note', name: '留言便签', description: '公告与直播须知' },
  { id: 'html', name: 'HTML 卡片', description: '自由样式与内容' },
]
export const bindingAliasPattern = /^[A-Za-z][A-Za-z0-9_]{0,31}$/
const limit = 1e12
const numberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 6 })

/** 将输入限制为有限数字，避免无效输入污染持久化数据。 */
export function finiteNumber(value: number, fallback = 0) {
  return Number.isFinite(value) ? Math.max(-limit, Math.min(limit, value)) : fallback
}

/** 自动计数按时间戳推导，后台节流、刷新和重新进入页面不会丢失经过的周期。 */
export function counterValue(counter: CanvasCounter, now = Date.now()) {
  const periods =
    counter.mode === 'auto' && counter.running
      ? Math.floor(Math.max(0, now - counter.startedAt) / (counter.intervalSeconds * 1000))
      : 0
  return Math.round(finiteNumber(counter.value + periods * counter.step) * 1e6) / 1e6
}

/** 统一计数的展示格式；模板也可以通过 .raw 取得不含千分位的值。 */
export function formatCounter(value: number) {
  return numberFormat.format(value)
}

/** 百分比坐标适配不同画布尺寸，并保证元素完整留在画布内。 */
export function clampCanvasRect(rect: CanvasRect): CanvasRect {
  const width = Math.max(8, Math.min(100, finiteNumber(rect.width, 40)))
  const height = Math.max(5, Math.min(100, finiteNumber(rect.height, 16)))
  return {
    width,
    height,
    x: Math.max(0, Math.min(100 - width, finiteNumber(rect.x))),
    y: Math.max(0, Math.min(100 - height, finiteNumber(rect.y))),
  }
}

/** 将指针在画布中的位置换算为百分比坐标，并让新组件以落点为中心。 */
export function canvasRectAtPoint(
  point: { x: number; y: number },
  size: Pick<CanvasRect, 'width' | 'height'>,
): CanvasRect {
  return clampCanvasRect({
    x: point.x - size.width / 2,
    y: point.y - size.height / 2,
    width: size.width,
    height: size.height,
  })
}

/** 八向缩放；拖出边界时保留对边位置，并限制最小尺寸。 */
export function resizeCanvasRect(
  rect: CanvasRect,
  direction: CanvasResizeDirection,
  dx: number,
  dy: number,
): CanvasRect {
  let { x, y, width, height } = rect
  if (direction.includes('e')) {
    width = Math.max(8, Math.min(100 - x, width + dx))
  }
  if (direction.includes('s')) {
    height = Math.max(5, Math.min(100 - y, height + dy))
  }
  if (direction.includes('w')) {
    const right = x + width
    width = Math.max(8, Math.min(right, width - dx))
    x = right - width
  }
  if (direction.includes('n')) {
    const bottom = y + height
    height = Math.max(5, Math.min(bottom, height - dy))
    y = bottom - height
  }
  return clampCanvasRect({ x, y, width, height })
}

const widgetFont = "'DM Sans','Noto Sans SC','Microsoft YaHei',system-ui,sans-serif"
const widgetPanel = 'linear-gradient(135deg,rgba(34,29,52,.94),rgba(17,16,27,.9))'
const widgetBorder = '1px solid rgba(214,207,255,.17)'
const widgetShadow = '0 12px 32px rgba(5,3,15,.22), inset 0 1px rgba(255,255,255,.06)'
const widgetBackdrop = 'backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);'

export const starterHTML = `<style>
.note { height:100%; display:flex; flex-direction:column; justify-content:center; gap:8px; padding:clamp(12px,2.4vmin,22px); border:${widgetBorder}; border-radius:18px; background:${widgetPanel}; box-shadow:${widgetShadow}; ${widgetBackdrop} color:#fff; font-family:${widgetFont}; }
.note small { color:#bdb3ff; font-size:clamp(8px,1.2vmin,11px); letter-spacing:.18em; }
.note strong { font-size:clamp(16px,3.4vmin,28px); font-weight:650; letter-spacing:-.02em; }
.note p { margin:0; color:#ffffffa8; font-size:clamp(10px,1.5vmin,13px); line-height:1.7; }
</style>
<div class="note"><small>MY WIDGET</small><strong>自由组合你的舞台</strong><p>在左侧编辑 HTML / CSS，或绑定计数数据。</p></div>`

export const clockHTML = `<style>
.clock { position:relative; height:100%; display:flex; flex-direction:column; justify-content:center; gap:3px; padding:clamp(12px,2.5vmin,22px); overflow:hidden; border:${widgetBorder}; border-radius:18px; background:${widgetPanel}; box-shadow:${widgetShadow}; ${widgetBackdrop} font-family:${widgetFont}; color:#fff; }
.clock::after { content:''; position:absolute; width:70%; height:140%; right:-35%; top:-70%; background:radial-gradient(ellipse,rgba(139,124,246,.25),transparent 68%); pointer-events:none; }
.label { display:flex; align-items:center; gap:7px; color:#a99fff; font-size:clamp(8px,1.2vmin,11px); letter-spacing:.14em; }
.dot { width:6px; height:6px; border-radius:50%; background:#c8baff; box-shadow:0 0 10px #a99fff; }
.time { position:relative; z-index:1; font-size:clamp(25px,5.2vmin,43px); font-weight:650; line-height:1.08; letter-spacing:-.04em; font-variant-numeric:tabular-nums; }
.date { color:#ffffff8c; font-size:clamp(9px,1.35vmin,12px); }
</style>
<div class="clock"><div class="label"><i class="dot"></i>LOCAL TIME</div><strong class="time">{{time}}</strong><span class="date">{{date}}</span></div>`

export const statusHTML = `<style>
.status { height:100%; display:flex; align-items:center; gap:clamp(9px,1.8vmin,15px); padding:clamp(9px,1.8vmin,15px) clamp(13px,2.4vmin,20px); border:${widgetBorder}; border-radius:999px; background:rgba(19,18,28,.78); box-shadow:${widgetShadow}; ${widgetBackdrop} color:#fff; font-family:${widgetFont}; }
.live { position:relative; display:grid; place-items:center; width:clamp(24px,3.6vmin,34px); aspect-ratio:1; border-radius:50%; background:linear-gradient(145deg,#8b7cf6,#6656c9); box-shadow:0 0 18px #8b7cf64d; }
.live::after { content:''; width:7px; height:7px; border-radius:50%; background:#fff; box-shadow:0 0 8px #fff; }
.copy { display:flex; flex-direction:column; gap:2px; }
.copy strong { font-size:clamp(11px,1.7vmin,14px); font-weight:600; letter-spacing:.04em; }
.copy small { color:#ffffff80; font-size:clamp(8px,1.15vmin,10px); letter-spacing:.08em; }
.signal { display:flex; align-items:end; gap:3px; height:16px; margin-left:auto; }
.signal i { width:3px; border-radius:3px; background:#bdb3ff; }
.signal i:nth-child(1){height:5px;opacity:.55}.signal i:nth-child(2){height:9px;opacity:.75}.signal i:nth-child(3){height:14px;box-shadow:0 0 7px #a99fff}
</style>
<div class="status"><span class="live"></span><span class="copy"><strong>直播进行中</strong><small>LIVE WITH YOU</small></span><span class="signal"><i></i><i></i><i></i></span></div>`

export const announcementHTML = `<style>
.note { position:relative; height:100%; display:flex; flex-direction:column; justify-content:center; gap:clamp(7px,1.4vmin,12px); padding:clamp(14px,2.6vmin,23px); overflow:hidden; border:${widgetBorder}; border-radius:18px; background:${widgetPanel}; box-shadow:${widgetShadow}; ${widgetBackdrop} color:#fff; font-family:${widgetFont}; }
.note::before { content:''; position:absolute; left:0; top:18%; bottom:18%; width:2px; border-radius:2px; background:linear-gradient(transparent,#bdb3ff,transparent); }
.eyebrow { color:#bdb3ff; font-size:clamp(8px,1.15vmin,10px); font-weight:600; letter-spacing:.18em; }
.title { font-size:clamp(15px,2.8vmin,23px); font-weight:650; letter-spacing:-.02em; }
.text { color:#ffffffa6; font-size:clamp(10px,1.55vmin,13px); line-height:1.75; }
.footer { display:flex; align-items:center; gap:6px; color:#ffffff55; font-size:clamp(8px,1.1vmin,10px); }
.footer i { width:14px; height:1px; background:#8b7cf6; }
</style>
<div class="note"><span class="eyebrow">TODAY&apos;S NOTE</span><strong class="title">今晚也一起度过吧</strong><p class="text">聊天、唱歌，或者只是安静地陪着你。<br>有什么想说的，随时告诉我。</p><span class="footer"><i></i>欢迎来到我的小天地</span></div>`

/** 收集模板变量名，用于提示遗漏的计数绑定。 */
export function templateAliases(html: string) {
  return [
    ...new Set(
      [...html.matchAll(/\{\{\s*([A-Za-z][A-Za-z0-9_]*)(?:\.(?:label|raw))?\s*\}\}/g)]
        .map((match) => match[1])
        .filter((alias) => alias !== 'time' && alias !== 'date'),
    ),
  ]
}

/** 替换文本或属性中的变量；调用方通过 DOM 文本赋值，计数名称不会被解析成 HTML。 */
const clockTimeFormat = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const clockDateFormat = new Intl.DateTimeFormat('zh-CN', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
})

/** 内置时间变量与计数变量共用模板语法，但不会出现在计数绑定列表中。 */
export function bindCanvasText(
  template: string,
  bindings: CanvasBinding[],
  counters: CanvasCounter[],
  now: number,
) {
  const builtins: Record<string, string> = {
    time: clockTimeFormat.format(now),
    date: clockDateFormat.format(now),
  }
  return template
    .replace(/\{\{\s*(time|date)\s*\}\}/g, (_, alias: string) => builtins[alias] ?? '')
    .replace(
      /\{\{\s*([A-Za-z][A-Za-z0-9_]*)(?:\.(label|raw))?\s*\}\}/g,
      (_, alias: string, field?: string) => {
        const binding = bindings.find((item) => item.alias === alias)
        const counter = counters.find((item) => item.id === binding?.counterID)
        if (!counter) return '—'
        if (field === 'label') return counter.name
        const value = counterValue(counter, now)
        return field === 'raw' ? String(value) : formatCounter(value)
      },
    )
}

/**
 * HTML 只承载样式和展示，放在禁止脚本的独立 iframe 中。
 * 移除导航和嵌套文档，防止模板跳转；CSP 同时禁止脚本、表单和网络请求接口。
 */
export function widgetDocument(html: string) {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  parsed
    .querySelectorAll('script, iframe, frame, frameset, object, embed, base, link, meta, form')
    .forEach((element) => element.remove())
  parsed.querySelectorAll('*').forEach((element) => {
    for (const attribute of [...element.attributes]) {
      if (
        /^on/i.test(attribute.name) ||
        ['href', 'srcdoc', 'action', 'formaction', 'target', 'autofocus'].includes(attribute.name)
      ) {
        element.removeAttribute(attribute.name)
      }
    }
  })
  const policy =
    "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob: https: http:; font-src data: https:; base-uri 'none'; form-action 'none'"
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}*{box-sizing:border-box}body{font-family:system-ui,'Microsoft YaHei',sans-serif;color:#fff}img{max-width:100%}</style>${parsed.head.innerHTML}</head><body>${parsed.body.innerHTML}</body></html>`
}

export const defaultCounterHTML = `<style>
.card { position:relative; height:100%; padding:clamp(13px,2.4vmin,22px); overflow:hidden; border:${widgetBorder}; border-radius:18px; background:${widgetPanel}; box-shadow:${widgetShadow}; ${widgetBackdrop} color:#fff; display:flex; align-items:center; justify-content:space-between; gap:16px; font-family:${widgetFont}; }
.card::after { content:''; position:absolute; inset:auto -20% -90% 30%; height:120%; background:radial-gradient(ellipse,rgba(139,124,246,.24),transparent 70%); pointer-events:none; }
.copy { position:relative; z-index:1; display:flex; flex-direction:column; gap:7px; min-width:0; }
.label { display:flex; align-items:center; gap:7px; color:#b7adc9; font-size:clamp(9px,1.35vmin,12px); letter-spacing:.04em; }
.dot { width:6px; height:6px; flex:none; border-radius:50%; background:#b9a9ff; box-shadow:0 0 9px #a99fff; }
.caption { color:#ffffff4d; font-size:clamp(8px,1.1vmin,10px); letter-spacing:.12em; }
.value { position:relative; z-index:1; font-size:clamp(28px,5.8vmin,48px); font-weight:650; line-height:1; letter-spacing:-.045em; font-variant-numeric:tabular-nums; background:linear-gradient(180deg,#fff,#cfc7f3); -webkit-background-clip:text; color:transparent; }
</style>
<div class="card"><div class="copy"><div class="label"><span class="dot"></span>{{count.label}}</div><span class="caption">LIVE STATISTICS</span></div><strong class="value">{{count}}</strong></div>`

export const doubleCounterHTML = `<style>
.stats { display:flex; gap:clamp(8px,1.4vmin,12px); height:100%; color:white; font-family:${widgetFont}; }
.stat { position:relative; flex:1; min-width:0; padding:clamp(12px,2vmin,18px); overflow:hidden; border:${widgetBorder}; border-radius:17px; background:${widgetPanel}; box-shadow:${widgetShadow}; ${widgetBackdrop} display:flex; flex-direction:column; justify-content:center; gap:8px; }
.stat::after { content:''; position:absolute; top:-50%; right:-40%; width:90%; aspect-ratio:1; border-radius:50%; background:radial-gradient(circle,rgba(139,124,246,.18),transparent 70%); }
small { position:relative; z-index:1; color:#b7adc9; font-size:clamp(9px,1.3vmin,12px); }
strong { position:relative; z-index:1; font-size:clamp(23px,4.4vmin,38px); line-height:1; font-weight:650; letter-spacing:-.04em; font-variant-numeric:tabular-nums; }
.bar { width:34%; height:2px; margin-top:2px; border-radius:2px; background:linear-gradient(90deg,#8b7cf6,transparent); }
.stat:nth-child(2) .bar { background:linear-gradient(90deg,#e4b98c,transparent); }
</style>
<div class="stats"><div class="stat"><small>{{count.label}}</small><strong>{{count}}</strong><i class="bar"></i></div><div class="stat"><small>{{second.label}}</small><strong>{{second}}</strong><i class="bar"></i></div></div>`

const legacyCounterHTML = `<style>
.card { height:100%; padding:18px 24px; border-radius:18px; background:linear-gradient(120deg,#7253adf0,#a16eabeb); color:white; display:flex; align-items:center; justify-content:space-between; gap:16px; box-shadow:0 8px 28px #38245322; }
.label { font-size:14px; opacity:.85; }
.value { font-size:clamp(24px,6vw,48px); font-weight:750; font-variant-numeric:tabular-nums; }
.dot { display:inline-block; width:7px; height:7px; margin-right:7px; border-radius:50%; background:#d7ffc6; animation:pulse 2s infinite; }
@keyframes pulse { 50% { opacity:.35; } }
</style>
<div class="card"><div class="label"><span class="dot"></span>{{count.label}}</div><strong class="value">{{count}}</strong></div>`

const legacyDoubleHTML = `<style>
.stats { display:flex; gap:12px; height:100%; color:white; }
.stat { flex:1; min-width:0; padding:16px 20px; border:1px solid #ffffff40; border-radius:16px; background:#302344dd; display:flex; flex-direction:column; justify-content:center; gap:6px; }
small { font-size:13px; opacity:.7; } strong { font-size:clamp(22px,5vw,40px); font-variant-numeric:tabular-nums; }
</style>
<div class="stats"><div class="stat"><small>{{count.label}}</small><strong>{{count}}</strong></div><div class="stat"><small>{{second.label}}</small><strong>{{second}}</strong></div></div>`

// 上一版深色玻璃模板也纳入精确升级，避免老用户停留在偏灰的初代样式。
const legacyCounterHTMLV1 = `<style>
.card { position:relative; height:100%; padding:clamp(13px,2.4vmin,22px); overflow:hidden; border:1px solid rgba(199,190,255,.2); border-radius:18px; background:linear-gradient(135deg,rgba(24,21,38,.9),rgba(19,18,28,.76)); box-shadow:0 14px 38px rgba(5,3,15,.28), inset 0 1px rgba(255,255,255,.07); backdrop-filter:blur(18px); color:#fff; display:flex; align-items:center; justify-content:space-between; gap:16px; font-family:'DM Sans','Noto Sans SC','Microsoft YaHei',system-ui,sans-serif; }
.card::after { content:''; position:absolute; inset:auto -20% -90% 30%; height:120%; background:radial-gradient(ellipse,rgba(139,124,246,.24),transparent 70%); pointer-events:none; }
.copy { position:relative; z-index:1; display:flex; flex-direction:column; gap:7px; min-width:0; }
.label { display:flex; align-items:center; gap:7px; color:#b7adc9; font-size:clamp(9px,1.35vmin,12px); letter-spacing:.04em; }
.dot { width:6px; height:6px; flex:none; border-radius:50%; background:#b9a9ff; box-shadow:0 0 9px #a99fff; }
.caption { color:#ffffff4d; font-size:clamp(8px,1.1vmin,10px); letter-spacing:.12em; }
.value { position:relative; z-index:1; font-size:clamp(28px,5.8vmin,48px); font-weight:650; line-height:1; letter-spacing:-.045em; font-variant-numeric:tabular-nums; background:linear-gradient(180deg,#fff,#cfc7f3); -webkit-background-clip:text; color:transparent; }
</style>
<div class="card"><div class="copy"><div class="label"><span class="dot"></span>{{count.label}}</div><span class="caption">LIVE STATISTICS</span></div><strong class="value">{{count}}</strong></div>`

const legacyDoubleHTMLV1 = `<style>
.stats { display:flex; gap:clamp(8px,1.4vmin,12px); height:100%; color:white; font-family:'DM Sans','Noto Sans SC','Microsoft YaHei',system-ui,sans-serif; }
.stat { position:relative; flex:1; min-width:0; padding:clamp(12px,2vmin,18px); overflow:hidden; border:1px solid rgba(199,190,255,.2); border-radius:17px; background:linear-gradient(135deg,rgba(24,21,38,.9),rgba(19,18,28,.76)); box-shadow:0 14px 38px rgba(5,3,15,.28), inset 0 1px rgba(255,255,255,.07); backdrop-filter:blur(18px); display:flex; flex-direction:column; justify-content:center; gap:8px; }
.stat::after { content:''; position:absolute; top:-50%; right:-40%; width:90%; aspect-ratio:1; border-radius:50%; background:radial-gradient(circle,rgba(139,124,246,.18),transparent 70%); }
small { position:relative; z-index:1; color:#b7adc9; font-size:clamp(9px,1.3vmin,12px); }
strong { position:relative; z-index:1; font-size:clamp(23px,4.4vmin,38px); line-height:1; font-weight:650; letter-spacing:-.04em; font-variant-numeric:tabular-nums; }
.bar { width:34%; height:2px; margin-top:2px; border-radius:2px; background:linear-gradient(90deg,#8b7cf6,transparent); }
.stat:nth-child(2) .bar { background:linear-gradient(90deg,#e4b98c,transparent); }
</style>
<div class="stats"><div class="stat"><small>{{count.label}}</small><strong>{{count}}</strong><i class="bar"></i></div><div class="stat"><small>{{second.label}}</small><strong>{{second}}</strong><i class="bar"></i></div></div>`

/** 只迁移完全未修改的旧内置模板，自定义样式和变量保持原样。 */
export function refreshLegacyWidgetTemplate(html: string) {
  const source = html.trim()
  if ([legacyCounterHTML, legacyCounterHTMLV1].some((template) => template.trim() === source))
    return defaultCounterHTML
  if ([legacyDoubleHTML, legacyDoubleHTMLV1].some((template) => template.trim() === source))
    return doubleCounterHTML
  return html
}
