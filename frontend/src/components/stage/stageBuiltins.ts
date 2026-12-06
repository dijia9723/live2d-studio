/** 文件职责：本地内置场景与缩略图资源；全部随前端打包，不依赖网络。 */
import moonCourtyard from '../../assets/builtins/moon-courtyard.webp'
import moonCourtyardThumb from '../../assets/builtins/moon-courtyard-thumb.webp'
import rainyWindow from '../../assets/builtins/rainy-window.webp'
import rainyWindowThumb from '../../assets/builtins/rainy-window-thumb.webp'
import cloudDawn from '../../assets/builtins/cloud-dawn.webp'
import cloudDawnThumb from '../../assets/builtins/cloud-dawn-thumb.webp'
import neonTerrace from '../../assets/builtins/neon-terrace.webp'
import neonTerraceThumb from '../../assets/builtins/neon-terrace-thumb.webp'

export interface BuiltinBackground {
  id: string
  name: string
  description: string
  image: string
  thumbnail: string
}

/** id 沿用旧 stage 值，用户已经保存的舞台与模板无需迁移。 */
export const builtinBackgrounds: BuiltinBackground[] = [
  {
    id: 'lavender',
    name: '月庭',
    description: '紫藤与宫灯映照的静夜庭院',
    image: moonCourtyard,
    thumbnail: moonCourtyardThumb,
  },
  {
    id: 'peach',
    name: '暖雨云窗',
    description: '雨声、暖灯与城市夜色',
    image: rainyWindow,
    thumbnail: rainyWindowThumb,
  },
  {
    id: 'mint',
    name: '云上晨曦',
    description: '云海与玫瑰色晨光',
    image: cloudDawn,
    thumbnail: cloudDawnThumb,
  },
  {
    id: 'night',
    name: '霓虹水庭',
    description: '雨夜都市与蓝紫霓虹',
    image: neonTerrace,
    thumbnail: neonTerraceThumb,
  },
]

export function findBuiltinBackground(id: string | null | undefined) {
  return builtinBackgrounds.find((background) => background.id === id)
}
