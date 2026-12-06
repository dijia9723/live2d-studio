/** 文件职责：驱动自动计数与时钟组件刷新，不把每次跳数写入存储。 */
import { useEffect, useState } from 'react'
import type { CanvasCounter } from '../types/canvas'

/** 有时钟组件或自动计数时每秒刷新；计数仍由持久化基准值和时间戳推导。 */
export function useCanvasClock(counters: CanvasCounter[], clockVisible = false) {
  const active =
    clockVisible || counters.some((counter) => counter.mode === 'auto' && counter.running)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active])
  return active ? now : Date.now()
}
