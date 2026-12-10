import { useEffect, useState } from 'react'
import { AudioLines, Copy, Mic, Monitor, Radio, Square } from 'lucide-react'
import {
  outputBrowserURL,
  outputDependencies,
  type useStageOutput,
  type OutputOptions,
} from '../../hooks/useStageOutput'
import { notify } from '../../store/studio'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'

export default function StageOutputDialog({
  output,
}: {
  output: ReturnType<typeof useStageOutput>
}) {
  const [open, setOpen] = useState(false)
  const [options, setOptions] = useState<OutputOptions>({
    audioSource: 'studio',
    microphone: false,
    volume: 1,
    microphoneVolume: 1,
  })
  const [check, setCheck] = useState<{ missing: string[]; busy: boolean }>()
  const [checkError, setCheckError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const { state, start, stop, supported, speechSupported, levels, setVolume } = output
  const running = state.phase === 'live' || state.phase === 'starting'

  useEffect(() => {
    if (!open || !supported || running) return
    const controller = new AbortController()
    setCheck(undefined)
    setCheckError('')
    void outputDependencies(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setCheck(result)
      },
      () => {
        if (!controller.signal.aborted) setCheckError('无法读取画布输出服务，请确认后端已更新。')
      },
    )
    return () => controller.abort()
  }, [open, supported, running, attempt])

  const copy = (value: string) => {
    if (!navigator.clipboard) {
      notify('请选中地址后手动复制。')
      return
    }
    void navigator.clipboard.writeText(value).then(
      () => notify('已复制地址'),
      () => notify('复制失败，请选中地址后手动复制。'),
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label="输出直播流" aria-pressed={state.phase === 'live'}>
          <Radio size={15} aria-hidden="true" />
          {state.phase === 'live' ? '输出中' : '输出直播流'}
        </button>
      </DialogTrigger>
      <DialogContent className="w-[520px] space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xl">
        <div className="space-y-1.5 pr-5">
          <DialogTitle>输出直播流</DialogTitle>
          <DialogDescription>把舞台画面和声音送到 OBS 或抖音直播伴侣。</DialogDescription>
        </div>
        {supported ? (
          <>
            <section className="space-y-2 rounded-xl border border-border p-3">
              <h3 className="flex items-center gap-2 text-sm font-medium">
                <Monitor size={15} /> 画面
              </h3>
              <p className="text-xs text-muted-foreground">
                {output.isDesktop
                  ? '桌面端会弹出窗口选择器，请选择 Live2D Studio 窗口。输出期间舞台会铺满窗口，按 Ctrl+Shift+S 可停止。'
                  : '采集当前舞台，自动隐藏编辑控件。共享时选择当前 Live2D Studio 标签页。'}
              </p>
              <p className="text-xs text-muted-foreground">
                {state.phase === 'live' ? `${state.width} × ${state.height} · ` : ''}30 FPS · H.264
              </p>
            </section>
            <section className="space-y-3 rounded-xl border border-border p-3">
              <h3 className="flex items-center gap-2 text-sm font-medium">
                <AudioLines size={15} /> 音频
              </h3>
              <label className="block space-y-1.5 text-xs">
                <span>音源</span>
                <Select
                  value={options.audioSource}
                  disabled={running}
                  onValueChange={(audioSource) =>
                    setOptions({
                      ...options,
                      audioSource: audioSource as OutputOptions['audioSource'],
                    })
                  }
                >
                  <SelectTrigger aria-label="直播音源">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="studio" disabled={!speechSupported}>
                      Studio 合成语音（含 Qwen3-TTS）
                    </SelectItem>
                    <SelectItem value="tab">当前标签页声音（含系统朗读）</SelectItem>
                    <SelectItem value="none">仅画面</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <p className="text-xs text-muted-foreground">
                {options.audioSource === 'tab'
                  ? '共享时勾选「同时分享标签页音频」。背景音乐会独立混入直播流。'
                  : options.audioSource === 'studio'
                    ? '直接采集正在播放的本地 TTS 和语音 API 音频。已启用的背景音乐也会混入。'
                    : '输出静音音轨，可同时混入麦克风和已启用的背景音乐。'}
              </p>
              {options.audioSource !== 'none' && (
                <label className="block space-y-1.5 text-xs">
                  <span className="flex justify-between">
                    音源音量 <output>{Math.round(options.volume * 100)}%</output>
                  </span>
                  <input
                    aria-label="音源音量"
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={options.volume}
                    className="w-full"
                    onChange={(event) => {
                      const volume = Number(event.target.value)
                      setOptions({ ...options, volume })
                      setVolume('audio', volume)
                    }}
                  />
                  {running && (
                    <meter
                      aria-label="音源电平"
                      className="block h-2 w-full"
                      min={0}
                      max={100}
                      value={levels.audio}
                    />
                  )}
                </label>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={options.microphone}
                  disabled={running}
                  onChange={(event) => setOptions({ ...options, microphone: event.target.checked })}
                />
                <Mic size={15} aria-hidden="true" />
                同时混入麦克风
              </label>
              {options.microphone && (
                <label className="block space-y-1.5 text-xs">
                  <span className="flex justify-between">
                    麦克风音量 <output>{Math.round(options.microphoneVolume * 100)}%</output>
                  </span>
                  <input
                    aria-label="麦克风音量"
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={options.microphoneVolume}
                    className="w-full"
                    onChange={(event) => {
                      const microphoneVolume = Number(event.target.value)
                      setOptions({ ...options, microphoneVolume })
                      setVolume('microphone', microphoneVolume)
                    }}
                  />
                  {running && (
                    <meter
                      aria-label="麦克风电平"
                      className="block h-2 w-full"
                      min={0}
                      max={100}
                      value={levels.microphone}
                    />
                  )}
                </label>
              )}
            </section>
          </>
        ) : (
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              当前环境无法启动画布输出。桌面客户端可直接选择 Studio 窗口，网页端请使用桌面版 Chrome
              或 Edge。
            </p>
            <input
              aria-label="浏览器工作台地址"
              className="w-full rounded-md border border-border px-2 py-1.5"
              readOnly
              value={outputBrowserURL()}
              onFocus={(event) => event.currentTarget.select()}
            />
            <button type="button" className="button ghost" onClick={() => copy(outputBrowserURL())}>
              <Copy size={14} /> 复制工作台地址
            </button>
          </div>
        )}
        {supported && !running && (
          <div className="flex items-center justify-between gap-3 text-sm">
            <p role="status" className="text-muted-foreground">
              {checkError ||
                (check?.missing.length
                  ? `请安装 ${check.missing.join('、')}，并将程序放到 PATH 或 Studio 程序同目录。`
                  : check?.busy
                    ? '另一个窗口可能正在输出。'
                    : check
                      ? '本机转码工具已就绪'
                      : '正在检查本机转码工具…')}
            </p>
            {(checkError || !!check?.missing.length || check?.busy) && (
              <button
                type="button"
                className="button ghost shrink-0"
                onClick={() => setAttempt(attempt + 1)}
              >
                重新检测
              </button>
            )}
          </div>
        )}
        {state.phase === 'error' && (
          <p className="panel-error" role="alert">
            {state.message}
          </p>
        )}
        {state.phase === 'starting' && (
          <p role="status" className="text-sm text-muted-foreground">
            等待共享画布并启动编码…
          </p>
        )}
        {state.phase === 'live' && (
          <div className="space-y-3">
            <p role="status" className="text-xs text-muted-foreground">
              正在输出画面与 AAC 音频。OBS 添加「媒体源」，取消本地文件后填入 RTSP 地址。
            </p>
            {(
              [
                ['RTSP', state.sources.rtsp],
                ['RTMP', state.sources.rtmp],
                ['HLS', state.sources.hls],
                ['网页播放器', new URL('./?muted=false', state.sources.hls).href],
              ] as const
            ).map(([label, url]) => (
              <label key={label} className="block text-xs text-muted-foreground">
                {label}
                <span className="mt-1 flex gap-2">
                  <input
                    readOnly
                    className="min-w-0 flex-1 rounded-md border border-border px-2 py-1.5 font-mono text-foreground"
                    value={url}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <button
                    type="button"
                    className="button ghost"
                    aria-label={`复制${label}地址`}
                    onClick={() => copy(url)}
                  >
                    <Copy size={14} />
                  </button>
                </span>
              </label>
            ))}
          </div>
        )}
        {supported && (
          <div className="flex justify-end gap-2">
            {running ? (
              <button type="button" className="button danger" onClick={stop}>
                <Square size={14} /> {state.phase === 'live' ? '停止输出' : '取消'}
              </button>
            ) : (
              <button
                type="button"
                className="button primary"
                disabled={
                  !check ||
                  !!check.missing.length ||
                  check.busy ||
                  (options.audioSource === 'studio' && !speechSupported)
                }
                onClick={() => void start(options)}
              >
                <Radio size={14} /> 开始输出
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
