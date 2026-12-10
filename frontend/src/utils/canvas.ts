/** 文件职责：计数推导、画布边界约束和 HTML 模板的数据绑定。 */
import type {
  CanvasBinding,
  CanvasCounter,
  CanvasInsertPreset,
  CanvasRect,
  CanvasResizeDirection,
} from '../types/canvas'
import type { LiveState } from '../api/live'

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
  stats: { width: 57, height: 12 },
  fund: { width: 37, height: 15 },
  liveClock: { width: 36, height: 10 },
  giftMenu: { width: 43, height: 37 },
  giftThanks: { width: 39, height: 12 },
  welcome: { width: 72, height: 9 },
  danmaku: { width: 61, height: 9 },
  commands: { width: 34, height: 25 },
}

export const canvasInsertOptions: Array<{
  id: CanvasInsertPreset
  name: string
  description: string
  group: 'basic' | 'live'
}> = [
  { id: 'title', name: '标题文字', description: '舞台标语与说明', group: 'basic' },
  { id: 'counter', name: '数据卡片', description: '实时计数与目标', group: 'basic' },
  { id: 'double', name: '双数据卡', description: '两组统计并排', group: 'basic' },
  { id: 'clock', name: '时钟卡片', description: '本地时间与日期', group: 'basic' },
  { id: 'status', name: '状态标签', description: '直播与在线状态', group: 'basic' },
  { id: 'note', name: '留言便签', description: '公告与直播须知', group: 'basic' },
  { id: 'html', name: 'HTML 卡片', description: '自由样式与内容', group: 'basic' },
  { id: 'stats', name: '互动统计', description: '真实互动与进场数据', group: 'live' },
  { id: 'fund', name: '干饭基金', description: '基金与入账双计数', group: 'live' },
  { id: 'liveClock', name: 'LIVE 时钟', description: '直播计时风格', group: 'live' },
  { id: 'giftThanks', name: '礼物感谢', description: '显示最新礼物', group: 'live' },
  { id: 'giftMenu', name: '礼物玩法表', description: '礼物与动作对照', group: 'live' },
  { id: 'welcome', name: '进场欢迎', description: '自动读取进场观众', group: 'live' },
  { id: 'danmaku', name: '互动弹幕条', description: '显示最新弹幕', group: 'live' },
  { id: 'commands', name: '互动指令单', description: 'Wink、悄悄话等玩法', group: 'live' },
]

export const canvasInsertGroups = [
  { id: 'basic', name: '基础组件' },
  { id: 'live', name: '直播互动' },
] as const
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

const liveFont = "'DM Sans','Noto Sans SC','Microsoft YaHei',system-ui,sans-serif"
const livePanel = 'linear-gradient(135deg,rgba(20,20,27,.88),rgba(14,14,20,.76))'
const liveBorder = '1px solid rgba(255,255,255,.1)'
const liveShadow = '0 12px 30px rgba(0,0,0,.22),inset 0 1px rgba(255,255,255,.05)'

/**
 * 直播组件只读取本机后端已经归一化的事件，不使用 mock 观众或互动数字。
 * 最近一条对应事件不存在时保留明确的等待文案。
 */
export function liveCanvasValues(state: LiveState | undefined, now = Date.now()) {
  const events = state?.events ?? []
  const latest = (kind: 'chat' | 'gift' | 'enter') =>
    [...events].reverse().find((event) => event.kind === kind)
  const gift = latest('gift')
  const enter = latest('enter')
  const chat = latest('chat')
  const startedAt = Date.parse(state?.started_at ?? '')
  const elapsed = Number.isFinite(startedAt) ? Math.max(0, now - startedAt) : 0
  const total = Object.values(state?.counts ?? {}).reduce((sum, value) => sum + (value ?? 0), 0)
  return {
    interactions: formatCounter(total),
    visits: formatCounter(state?.counts?.enter ?? 0),
    gifts: formatCounter(state?.counts?.gift ?? 0),
    likes: formatCounter(state?.counts?.like ?? 0),
    gift: gift?.text || '等待第一份礼物',
    viewer: gift?.viewer || '',
    thanks: gift?.viewer ? `谢谢 ${gift.viewer}` : '收到礼物后自动感谢',
    giftCount: gift ? `×${formatCounter(gift.count)}` : '',
    welcome: enter?.viewer || '第一位进场的朋友',
    chat: chat?.text || '等待观众发弹幕…',
    chatViewer: chat?.viewer || '直播间',
    liveElapsed: formatLiveElapsed(elapsed),
  }
}

function formatLiveElapsed(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}

/** 直播变量与计数共用 {{name}} 语法，不计入计数器绑定检查。 */
const liveValueNames = new Set([
  'interactions',
  'visits',
  'gifts',
  'likes',
  'gift',
  'viewer',
  'thanks',
  'giftCount',
  'welcome',
  'chat',
  'chatViewer',
  'liveElapsed',
])

export const liveStatsHTML = `<style>
.stats { display:flex; gap:clamp(7px,1.3vmin,12px); height:100%; font-family:${liveFont}; color:#fff; }
.stat { position:relative; flex:1; min-width:0; display:flex; align-items:center; gap:clamp(8px,1.5vmin,13px); padding:clamp(9px,1.7vmin,15px) clamp(12px,2.2vmin,19px); overflow:hidden; border:${liveBorder}; border-radius:15px; background:${livePanel}; box-shadow:${liveShadow}; backdrop-filter:blur(16px); }
.stat::after { content:''; position:absolute; inset:-80% -20% auto auto; width:60%; aspect-ratio:1; border-radius:50%; background:radial-gradient(circle,rgba(139,124,246,.16),transparent 70%); }
.mark { display:grid; place-items:center; width:clamp(25px,3.8vmin,35px); aspect-ratio:1; flex:none; border-radius:10px; background:#8b7cf626; color:#c7bcff; font-size:clamp(10px,1.4vmin,12px); }
.copy { display:flex; align-items:baseline; gap:8px; min-width:0; white-space:nowrap; }
.label { color:#d7d2e4; font-size:clamp(10px,1.55vmin,13px); font-weight:600; }
.sub { color:#ffffff55; font-size:clamp(8px,1.15vmin,10px); }
.value { margin-left:auto; font-size:clamp(20px,3.7vmin,31px); line-height:1; font-weight:700; letter-spacing:-.04em; font-variant-numeric:tabular-nums; }
</style>
<div class="stats"><div class="stat"><span class="mark">互</span><span class="copy"><span class="label">本场互动</span></span><strong class="value">{{interactions}}</strong></div><div class="stat"><span class="mark">客</span><span class="copy"><span class="label">来过的人</span><small class="sub">进场人次</small></span><strong class="value">{{visits}}</strong></div></div>`

export const liveFundHTML = `<style>
.fund { height:100%; display:flex; flex-direction:column; justify-content:center; gap:clamp(7px,1.3vmin,11px); padding:clamp(11px,2vmin,17px) clamp(13px,2.3vmin,20px); border:${liveBorder}; border-radius:16px; background:${livePanel}; box-shadow:${liveShadow}; backdrop-filter:blur(16px); color:#fff; font-family:${liveFont}; }
.row { display:flex; align-items:center; gap:9px; min-width:0; }
.mark { width:8px; height:8px; flex:none; border-radius:50%; background:#f0b45e; box-shadow:0 0 10px #f0b45e88; }
.row:last-child .mark { background:#7ee0b0; box-shadow:0 0 10px #7ee0b088; }
.label { color:#b9b3c5; font-size:clamp(9px,1.35vmin,12px); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.value { margin-left:auto; font-size:clamp(16px,2.8vmin,23px); font-weight:700; font-variant-numeric:tabular-nums; color:#f4cf83; }
.row:last-child .value { color:#9ce8c3; font-size:clamp(13px,2.2vmin,18px); }
.sub { color:#ffffff55; font-size:clamp(8px,1.1vmin,10px); }
</style>
<div class="fund"><div class="row"><i class="mark"></i><span class="label">{{count.label}}</span><strong class="value">{{count}}</strong></div><div class="row"><i class="mark"></i><span class="label">{{second.label}}</span><small class="sub">本场</small><strong class="value">{{second}}</strong></div></div>`

export const liveClockHTML = `<style>
.live { height:100%; display:flex; align-items:center; gap:clamp(9px,1.6vmin,14px); padding:clamp(8px,1.5vmin,13px) clamp(14px,2.5vmin,21px); width:max-content; min-width:100%; border:${liveBorder}; border-radius:999px; background:rgba(14,14,19,.84); box-shadow:${liveShadow}; backdrop-filter:blur(14px); color:#fff; font-family:${liveFont}; }
.dot { width:clamp(7px,1.1vmin,10px); aspect-ratio:1; border-radius:50%; background:#ff6377; box-shadow:0 0 12px #ff6377aa; }
.name { font-size:clamp(13px,2.1vmin,18px); font-weight:750; letter-spacing:.06em; }
.time { color:#e7e2ef; font-size:clamp(13px,2.1vmin,18px); font-variant-numeric:tabular-nums; letter-spacing:.03em; }
</style>
<div class="live"><i class="dot"></i><strong class="name">LIVE</strong><span class="time">{{liveElapsed}}</span></div>`

export const giftThanksHTML = `<style>
.thanks { position:relative; height:100%; display:flex; align-items:center; gap:clamp(10px,1.8vmin,16px); padding:clamp(10px,1.8vmin,16px) clamp(13px,2.3vmin,20px); overflow:hidden; border:1px solid rgba(255,143,168,.18); border-radius:16px; background:linear-gradient(135deg,rgba(43,26,35,.9),rgba(19,17,25,.82)); box-shadow:${liveShadow}; backdrop-filter:blur(16px); color:#fff; font-family:${liveFont}; }
.thanks::after { content:''; position:absolute; right:-15%; top:-90%; width:55%; aspect-ratio:1; border-radius:50%; background:radial-gradient(circle,#ff8fa82b,transparent 70%); }
.mark { position:relative; z-index:1; display:grid; place-items:center; width:clamp(31px,4.8vmin,43px); aspect-ratio:1; flex:none; border-radius:50%; background:linear-gradient(145deg,#ff8fa8,#b85c83); color:#fff; font-size:clamp(11px,1.7vmin,14px); box-shadow:0 0 18px #ff8fa833; }
.copy { position:relative; z-index:1; display:flex; flex-direction:column; gap:4px; min-width:0; }
.name { color:#fff; font-size:clamp(12px,1.9vmin,16px); font-weight:650; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.message { color:#ff9db4; font-size:clamp(11px,1.75vmin,15px); font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.count { position:relative; z-index:1; margin-left:auto; color:#ffd6a0; font-size:clamp(12px,1.8vmin,16px); white-space:nowrap; }
</style>
<div class="thanks"><span class="mark">礼</span><div class="copy"><strong class="name">{{gift}}</strong><span class="message">{{thanks}}</span></div><span class="count">{{giftCount}}</span></div>`

const giftMenuRows: Array<[string, string, string]> = [
  ['人气票', '吃白饭', '票'],
  ['小心心', '舞狮头', '心'],
  ['玫瑰', '吹气球', '玫'],
  ['大啤酒', '骑木马', '酒'],
  ['棒棒糖', '玩水枪', '糖'],
  ['加油鸭', '变鸽子', '鸭'],
  ['亲吻', '荡秋千', '吻'],
  ['捏捏小脸', '放烟花', '脸'],
  ['墨镜', '贴屏挥爪', '镜'],
]

export const giftMenuHTML = `<style>
.menu { height:100%; padding:clamp(11px,1.9vmin,17px) clamp(12px,2.1vmin,18px); border:${liveBorder}; border-radius:17px; background:${livePanel}; box-shadow:${liveShadow}; backdrop-filter:blur(17px); color:#fff; font-family:${liveFont}; overflow:hidden; }
.head { display:flex; justify-content:space-between; align-items:center; margin-bottom:clamp(7px,1.2vmin,11px); color:#ffffff70; font-size:clamp(8px,1.15vmin,10px); letter-spacing:.12em; }
.rows { display:grid; grid-template-columns:1fr 1fr; column-gap:clamp(14px,2.8vmin,25px); row-gap:clamp(5px,1.05vmin,9px); }
.row { display:flex; align-items:center; gap:7px; min-width:0; font-size:clamp(9px,1.45vmin,12px); white-space:nowrap; }
.row:nth-child(2n) { color:#f2d58c; }
.mark { display:grid; place-items:center; width:clamp(17px,2.5vmin,22px); aspect-ratio:1; flex:none; border-radius:6px; background:linear-gradient(145deg,#8b7cf633,#ff8fa824); color:#d7c8ff; font-size:clamp(7px,1vmin,9px); }
.gift { color:#d9d3e5; overflow:hidden; text-overflow:ellipsis; }
.action { margin-left:auto; color:#e8cd88; overflow:hidden; text-overflow:ellipsis; }
.foot { margin-top:clamp(7px,1.2vmin,11px); padding-top:7px; border-top:1px solid #ffffff0c; color:#ffffff38; font-size:clamp(7px,1vmin,9px); }
</style>
<div class="menu"><div class="head"><span>礼物</span><span>互动玩法</span></div><div class="rows">${giftMenuRows
  .map(
    ([gift, action, mark]) =>
      `<div class="row"><i class="mark">${mark}</i><span class="gift">${gift}</span><span class="action">${action}</span></div>`,
  )
  .join('')}</div><div class="foot">玩法展示卡片 · 文案可在 HTML 中自由修改</div></div>`

export const liveWelcomeHTML = `<style>
.welcome { height:100%; display:flex; align-items:center; gap:clamp(8px,1.5vmin,13px); padding:0 clamp(8px,1.5vmin,14px); border:1px solid rgba(255,255,255,.08); border-radius:14px; background:linear-gradient(90deg,rgba(17,17,24,.82),rgba(17,17,24,.58)); color:#fff; font-family:${liveFont}; text-shadow:0 3px 12px #0009; overflow:hidden; }
.mark { display:grid; place-items:center; width:clamp(25px,3.8vmin,34px); aspect-ratio:1; flex:none; border:1px solid #ffffff26; border-radius:50%; background:#17171c99; color:#c9bcff; font-size:clamp(10px,1.5vmin,12px); backdrop-filter:blur(10px); }
.text { min-width:0; font-size:clamp(13px,2.25vmin,19px); font-weight:650; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.name { color:#d6c9ff; }
.tail { color:#ffffffb8; font-weight:500; }
</style>
<div class="welcome"><span class="mark">迎</span><div class="text"><span class="name">{{welcome}}</span><span class="tail"> · 进场后自动欢迎</span></div></div>`

export const liveDanmakuHTML = `<style>
.bar { height:100%; display:flex; align-items:center; gap:clamp(9px,1.6vmin,14px); padding:clamp(7px,1.3vmin,11px) clamp(11px,2vmin,17px); overflow:hidden; border:1px solid rgba(183,167,255,.2); border-radius:999px; background:rgba(20,18,31,.8); box-shadow:${liveShadow}; backdrop-filter:blur(15px); color:#fff; font-family:${liveFont}; }
.badge { flex:none; padding:4px 8px; border-radius:999px; background:linear-gradient(135deg,#7667d9,#9a70c7); font-size:clamp(8px,1.15vmin,10px); font-weight:650; }
.viewer { flex:none; max-width:28%; color:#c9bcff; font-size:clamp(9px,1.35vmin,12px); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.text { min-width:0; color:#ffffffb8; font-size:clamp(10px,1.5vmin,13px); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
</style>
<div class="bar"><span class="badge">互动弹幕</span><strong class="viewer">{{chatViewer}}</strong><span class="text">{{chat}}</span></div>`

const commandRows: Array<[string, string]> = [
  ['Wink', '眨眼互动'],
  ['认识 DJ', '音乐点名'],
  ['动态壁纸 DJ', '场景切换'],
  ['悄悄话', '静音说说'],
  ['回家', '欢迎回家'],
]

export const commandListHTML = `<style>
.commands { height:100%; display:flex; flex-direction:column; justify-content:center; gap:clamp(7px,1.4vmin,11px); padding:clamp(12px,2.2vmin,19px); border:${liveBorder}; border-radius:17px; background:${livePanel}; box-shadow:${liveShadow}; backdrop-filter:blur(16px); color:#fff; font-family:${liveFont}; }
.head { color:#c8b9ff; font-size:clamp(9px,1.3vmin,11px); letter-spacing:.14em; margin-bottom:2px; }
.row { display:flex; align-items:center; gap:9px; font-size:clamp(10px,1.55vmin,13px); }
.dot { width:6px; height:6px; flex:none; border-radius:50%; background:#ff8fa8; box-shadow:0 0 8px #ff8fa866; }
.name { color:#e4deef; }
.desc { margin-left:auto; color:#ffffff45; font-size:clamp(8px,1.1vmin,10px); }
</style>
<div class="commands"><div class="head">互动指令 / EFFECTS</div>${commandRows
  .map(
    ([name, desc], index) =>
      `<div class="row"><i class="dot" style="background:${index % 2 ? '#a99fff' : '#ff8fa8'}"></i><span class="name">${name}</span><span class="desc">${desc}</span></div>`,
  )
  .join('')}</div>`

/** 收集模板变量名，用于提示遗漏的计数绑定。 */
export function templateAliases(html: string) {
  return [
    ...new Set(
      [...html.matchAll(/\{\{\s*([A-Za-z][A-Za-z0-9_]*)(?:\.(?:label|raw))?\s*\}\}/g)]
        .map((match) => match[1])
        .filter((alias) => alias !== 'time' && alias !== 'date' && !liveValueNames.has(alias)),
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
  liveValues: Record<string, string> = {},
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
        if (!field && Object.hasOwn(liveValues, alias)) return liveValues[alias]
        const binding = bindings.find((item) => item.alias === alias)
        const counter = counters.find((item) => item.id === binding?.counterID)
        if (!counter) return '—'
        if (field === 'label') return counter.name
        const value = counterValue(counter, now)
        return field === 'raw' ? String(value) : formatCounter(value)
      },
    )
}

const surfaceProperty =
  /^(?:background(?:-color|-image)?|border(?:-[a-z]+)*|outline(?:-[a-z]+)*|box-shadow)$/i
const backdropProperty = /^(?:-webkit-)?backdrop-filter$/i
const surfaceColor =
  /(?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|#[0-9a-f]{4}\b|#[0-9a-f]{3}\b|\b(?:white|black|red|orange|yellow|green|blue|purple|pink|gray|grey)\b/gi

/** 底板完全透明时取消毛玻璃模糊，避免“没有底色但仍挡住背景”。 */
function mixBackdropFilter(value: string) {
  return value.replace(
    /blur\(\s*([\d.]+)(px|rem|em)\s*\)/gi,
    (_filter, length: string, unit: string) =>
      `blur(calc(${length}${unit} * var(--canvas-surface-opacity, 1)))`,
  )
}

/** 只把背景、边框和阴影中的颜色交给透明度变量，避免淡化正文与文字渐变。 */
function mixSurfaceColors(value: string) {
  // 已有 color-mix 的颜色不再嵌套包装，避免破坏用户自定义的现代 CSS。
  const protectedMixes: string[] = []
  const protect = (css: string, pattern: RegExp) =>
    css.replace(pattern, (mix) => {
      protectedMixes.push(mix)
      return `\u0000${protectedMixes.length - 1}\u0000`
    })
  const source = protect(protect(value, /color-mix\([^)]*\)/gi), /url\([^)]*\)/gi)
  return source
    .replace(surfaceColor, (color) =>
      color.startsWith('\u0000')
        ? color
        : `color-mix(in srgb, ${color} calc(var(--canvas-surface-opacity, 1) * 100%), transparent)`,
    )
    .replace(/\u0000(\d+)\u0000/g, (_, index: string) => protectedMixes[Number(index)] ?? '')
}

/** 处理 <style> 与内联样式；规则中的 background-clip:text 属于文字填充，必须跳过。 */
export function applySurfaceOpacity(css: string): string {
  if (!css.includes('{')) {
    return applySurfaceOpacity(`inline{${css}}`).slice(7, -1)
  }
  return css.replace(/([^{}]+)\{([^{}]*)\}/g, (_rule, selector: string, body: string) => {
    const textFill = /(?:^|;)\s*(?:-webkit-)?background-clip\s*:\s*text\b/i.test(body)
    const nextBody = body.replace(
      /(^|;)(\s*)([a-z-]+)(\s*:\s*)([^;]*)/gi,
      (
        declaration,
        boundary: string,
        space: string,
        property: string,
        colon: string,
        value: string,
      ) => {
        if (backdropProperty.test(property))
          return `${boundary}${space}${property}${colon}${mixBackdropFilter(value)}`
        if (!surfaceProperty.test(property)) return declaration
        if (textFill && property.toLowerCase().startsWith('background')) return declaration
        return `${boundary}${space}${property}${colon}${mixSurfaceColors(value)}`
      },
    )
    return `${selector}{${nextBody}}`
  })
}

/**
 * HTML 只承载样式和展示，放在禁止脚本的独立 iframe 中。
 * 移除导航和嵌套文档，防止模板跳转；CSP 同时禁止脚本、表单和网络请求接口。
 * 底板透明度通过 CSS 变量实时调整，拖动滑块不会重建 iframe 或打断动画。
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
      if (attribute.name.toLowerCase() === 'style') {
        element.setAttribute('style', applySurfaceOpacity(attribute.value))
      }
    }
  })
  parsed.querySelectorAll('style').forEach((style) => {
    style.textContent = applySurfaceOpacity(style.textContent ?? '')
  })
  const policy =
    "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob: https: http:; font-src data: https:; base-uri 'none'; form-action 'none'"
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>:root{--canvas-surface-opacity:0;color-scheme:dark}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}*{box-sizing:border-box}body{font-family:system-ui,'Microsoft YaHei',sans-serif;color:#fff}img{max-width:100%}</style>${parsed.head.innerHTML}</head><body>${parsed.body.innerHTML}</body></html>`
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
