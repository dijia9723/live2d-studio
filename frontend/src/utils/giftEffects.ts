/**
 * 文件职责：礼物名称归一化、特效匹配与直播事件去重。
 * 抖音不同活动可能给同一礼物加前后缀，匹配时移除空白和常见活动描述。
 */

export type GiftEffectID =
  'gift-rocket' | 'gift-carnival' | 'gift-castle' | 'gift-car' | 'gift-fireworks' | 'gift-heart'

export interface GiftEffectDefinition {
  id: GiftEffectID
  name: string
  description: string
  icon: string
  /** 可在特效面板直接预览，不要求直播事件。 */
  duration: number
  colors: [string, string]
  aliases: string[]
}

export const giftEffectDefinitions: GiftEffectDefinition[] = [
  {
    id: 'gift-rocket',
    name: '抖音一号',
    description: '金色火箭穿云升空，适合高价值礼物的全屏高光。',
    icon: '🚀',
    duration: 4600,
    colors: ['#75e4ff', '#ffd37a'],
    aliases: ['抖音一号', '抖音1号', 'douyin1号', '火箭'],
  },
  {
    id: 'gift-carnival',
    name: '嘉年华',
    description: '霓虹嘉年华舞台、彩灯与彩带，营造全场欢呼氛围。',
    icon: '🎡',
    duration: 5200,
    colors: ['#ff70c8', '#ffd36e'],
    aliases: ['嘉年华', '欢乐嘉年华', '嘉年华邀请函'],
  },
  {
    id: 'gift-castle',
    name: '梦幻城堡',
    description: '星光城堡与烟花升起，保留童话般的金色剪影。',
    icon: '🏰',
    duration: 4800,
    colors: ['#b79cff', '#79ddff'],
    aliases: ['梦幻城堡', '浪漫城堡', '城堡'],
  },
  {
    id: 'gift-car',
    name: '跑车登场',
    description: '炫光跑车横扫舞台，搭配速度线与霓虹灯。',
    icon: '🏎️',
    duration: 4200,
    colors: ['#ff5e75', '#ffc46b'],
    aliases: ['跑车', '保时捷', '法拉利', '兰博基尼', '赛车'],
  },
  {
    id: 'gift-fireworks',
    name: '烟花庆典',
    description: '多组烟花在夜空中绽放，适配仪式感礼物。',
    icon: '🎆',
    duration: 4000,
    colors: ['#ffd36e', '#ff7fb3'],
    aliases: ['烟花', '放烟花', '浪漫烟花', '烟花礼盒'],
  },
  {
    id: 'gift-heart',
    name: '心动花海',
    description: '爱心与花瓣从屏幕两侧汇聚，适合小心心、玫瑰和亲吻。',
    icon: '💖',
    duration: 3400,
    colors: ['#ff78a8', '#ffc2dd'],
    aliases: ['小心心', '爱心', '玫瑰', '亲吻', '比心', '鲜花', '棒棒糖'],
  },
]

export const giftEffectByID = new Map(
  giftEffectDefinitions.map((definition) => [definition.id, definition]),
)

/** 统一大小写、空格、标点与常见后缀，避免“抖音一号 ×1”无法匹配。 */
export function normalizeGiftName(name: string) {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_·:：()（）[\]【】]/g, '')
    .replace(/(?:×|x)\d+$/, '')
    .replace(/(?:连击|组合|特效|礼物)+$/g, '')
}

const aliasEntries = giftEffectDefinitions.flatMap((definition) =>
  definition.aliases.map((alias) => [normalizeGiftName(alias), definition.id] as const),
)

/** 按别名长度优先匹配，防止“浪漫烟花”被更短的通用词抢先命中。 */
aliasEntries.sort(([a], [b]) => b.length - a.length)

export function matchGiftEffect(giftName: string): GiftEffectID | null {
  const normalized = normalizeGiftName(giftName ?? '')
  if (!normalized) return null
  const match = aliasEntries.find(([alias]) => normalized.includes(alias))
  return match?.[1] ?? null
}

export interface GiftTriggerEvent {
  id: number
  text?: string
  viewer?: string
  count: number
  at: string
}

/**
 * 从后端事件快照里找出尚未播放的礼物。
 * 首次载入只建立基线；同场次新增事件和新场次的实时礼物会播放。
 * 后端只保留最近 80 条，因此用事件 ID 水位而不是遍历全部历史。
 */
export function newGiftTriggers(
  events: GiftTriggerEvent[],
  cursor: { session?: string; maxID: number },
  sessionID: string,
) {
  const changedSession = cursor.session !== sessionID
  const baseID = changedSession ? Math.max(0, ...events.map((event) => event.id)) : cursor.maxID
  const triggers: GiftTriggerEvent[] = []
  let maxID = baseID
  for (const event of events) {
    maxID = Math.max(maxID, event.id)
    if (!changedSession && event.id > cursor.maxID && event.text && matchGiftEffect(event.text)) {
      triggers.push(event)
    }
  }
  return { triggers, cursor: { session: sessionID, maxID } }
}
