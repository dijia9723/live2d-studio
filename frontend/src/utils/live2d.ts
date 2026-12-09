/**
 * 文件职责：Live2D 模型的参数/表情/动作能力封装（纯函数，便于单元测试）。
 * 核心目标是兼容两套 Cubism 参数命名（ParamXxx 与 PARAM_XXX）并只写入模型真实存在的参数。
 */

/** 模型自带表情的展示信息。 */
export interface Live2DExpression {
  id: string
  label: string
}

/** 模型自带动作；id 用 group+index 序列化，避免依赖库内部的回调。 */
export interface Live2DMotion {
  id: string
  group: string
  index: number
  label: string
}

/** 舞台可用于 UI 的能力描述。 */
export interface Live2DCapabilities {
  ready: boolean
  expressions: Live2DExpression[]
  motions: Live2DMotion[]
  supportsMoods: boolean
}

/** 参数索引与取值范围，用于把情绪值钳制到模型允许的区间。 */
export interface ParameterBinding {
  index: number
  minimum: number
  maximum: number
}

/** 归一化参数 ID：去掉下划线并转小写，使 ParamXxx 与 PARAM_XXX 命中同一个键。 */
const normalize = (id: string) => id.replace(/_/g, '').toLowerCase()

/**
 * 建立“归一化参数名 → 索引/范围”的映射。
 * 后续所有参数写入都通过它查找，保证不会写入不存在的参数。
 */
export function createParameterBindings(
  ids: readonly string[],
  minimumValues: ArrayLike<number>,
  maximumValues: ArrayLike<number>,
) {
  const bindings = new Map<string, ParameterBinding>()
  ids.forEach((id, index) => {
    bindings.set(normalize(id), {
      index,
      minimum: minimumValues[index],
      maximum: maximumValues[index],
    })
  })
  return bindings
}

/** 从两代 Cubism 清单定义推导舞台可用的表情与动作列表。 */
export function modelCapabilities(
  expressions: ({ Name: string } | { name: string })[] | undefined,
  motions: Partial<Record<string, ({ File: string } | { file: string })[]>>,
  bindings: Map<string, ParameterBinding>,
): Live2DCapabilities {
  return {
    ready: true,
    expressions: (expressions || []).map((expression) => {
      const name = 'Name' in expression ? expression.Name : expression.name
      return { id: name, label: name }
    }),
    motions: Object.entries(motions).flatMap(([group, items]) =>
      (items || []).map((m, index) => ({
        id: JSON.stringify([group, index]),
        group,
        index,
        label: `${group || '动作'} · ${
          ('File' in m ? m.File : m.file)
            .split(/[\\/]/)
            .pop()
            ?.replace(/(?:\.motion3?\.json|\.mtn)$/i, '') || index + 1
        }`,
      })),
    ),
    // 只要命中任意一个通用面部参数即认为支持情绪预设。
    supportsMoods: ['ParamMouthForm', 'ParamMouthUp', 'ParamEyeLOpen', 'ParamBrowLY'].some((id) =>
      bindings.has(normalize(id)),
    ),
  }
}

/** 按 id 精确选择动作；未指定时优先从非 Idle 的“反应动作”中随机选择。 */
export function chooseMotion(motions: Live2DMotion[], id?: string, random = Math.random) {
  if (id !== undefined) {
    try {
      const key: unknown = JSON.parse(id)
      // 后端 JSON 会转义 & 等字符；按组名和索引匹配，兼容不同的合法 JSON 写法。
      if (
        !Array.isArray(key) ||
        key.length !== 2 ||
        typeof key[0] !== 'string' ||
        !Number.isInteger(key[1])
      )
        return undefined
      return motions.find((m) => m.group === key[0] && m.index === key[1])
    } catch {
      return undefined
    }
  }
  const reactions = motions.filter((m) => !/^idle$/i.test(m.group))
  const candidates = reactions.length ? reactions : motions
  return candidates[Math.floor(random() * candidates.length)]
}

// 情绪预设只作用于模型实际拥有的参数。特别是 Cubism 2 转换的模型使用
// PARAM_MOUTH_FORM，而不是 ParamMouthForm。
const moods: Record<string, Record<string, number>> = {
  happy: {
    ParamEyeLOpen: 0.65,
    ParamEyeROpen: 0.65,
    ParamEyeLSmile: 1,
    ParamEyeRSmile: 1,
    ParamBrowLY: 0.25,
    ParamBrowRY: 0.25,
    ParamMouthForm: 1,
    ParamMouthUp: 1,
    ParamMouthDown: 0,
    ParamMouthOpenY: 0.12,
    ParamA: 0.12,
    ParamCheek: 0.35,
    ParamTere: 0.35,
  },
  sad: {
    ParamEyeLOpen: 0.6,
    ParamEyeROpen: 0.6,
    ParamBrowLY: -0.4,
    ParamBrowRY: -0.4,
    ParamBrowLAngle: -0.6,
    ParamBrowRAngle: -0.6,
    ParamBrowLForm: -0.6,
    ParamBrowRForm: -0.6,
    ParamMouthForm: -1,
    ParamMouthUp: 0,
    ParamMouthDown: 1,
    ParamMouthOpenY: 0.05,
    ParamA: 0.05,
  },
  surprised: {
    ParamEyeLOpen: 1.2,
    ParamEyeROpen: 1.2,
    ParamBrowLY: 1,
    ParamBrowRY: 1,
    ParamMouthForm: 0,
    ParamMouthUp: 0,
    ParamMouthDown: 0,
    ParamMouthOpenY: 0.75,
    ParamA: 0.75,
    ParamO: 0.8,
  },
}

/**
 * 从助手回复中保守地推断即时情绪，仅用于未显式调用表情工具时的舞台反馈。
 * 否定式的“不开心”优先归入难过，避免被其中的“开心”误判为积极情绪。
 */
export function inferCompanionMood(text: string): 'neutral' | 'happy' | 'sad' | 'surprised' {
  // 代码里的变量名和示例字符串不代表角色情绪。
  const value = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .trim()
  if (!value) return 'neutral'
  if (/不开心|不高兴|不快乐|难过|伤心|失落|沮丧|抱歉|遗憾|焦虑|疲惫|好累|很累|失败/.test(value))
    return 'sad'
  if (/惊讶|震惊|吃惊|真的吗|没想到|居然|竟然|哇|天哪|惊喜/.test(value)) return 'surprised'
  if (/开心|高兴|快乐|喜欢|太好了|真棒|哈哈|嘻嘻|可爱|谢谢|欢迎|期待|放松|晚安|早安/.test(value))
    return 'happy'
  return 'neutral'
}

/** 把某情绪的预设值转换为可直接写入的参数列表，并钳制到模型合法区间。 */
export function moodParameters(mood: string, bindings: Map<string, ParameterBinding>) {
  return Object.entries(moods[mood] || {}).flatMap(([id, value]) => {
    const binding = bindings.get(normalize(id))
    return binding
      ? [
          {
            index: binding.index,
            value: Math.max(binding.minimum, Math.min(binding.maximum, value)),
          },
        ]
      : []
  })
}

/**
 * 选择口型同步使用的参数：优先使用模型 lipSyncIds 中声明的参数，
 * 否则回退到常见的嘴部参数；不存在的参数会被忽略。
 */
export function lipSyncParameters(
  bindings: Map<string, ParameterBinding>,
  parameterIDs: string[] = [],
) {
  const ids = parameterIDs.length ? parameterIDs : ['ParamMouthOpenY', 'ParamA']
  return ids.flatMap((id) => {
    const binding = bindings.get(normalize(id))
    return binding ? [binding] : []
  })
}
