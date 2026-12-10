import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Play, RefreshCw, Save, Square, Trash2, Upload, Volume2 } from 'lucide-react'
import { api } from '../../api/client'
import { indexTTSAPI } from '../../api/indextts'
import type { IndexTTSConfig, IndexTTSStatus, IndexTTSVoice } from '../../types/api'
import { notify, useStudio } from '../../store/studio'
import { registerSpeechAudio } from '../../utils/speechAudio'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select'
import '../../assets/indextts.css'

function normalizeVoices(voices: IndexTTSVoice[]) {
  return voices.map((voice) =>
    voice.builtin ? { ...voice, id: voice.id.toLowerCase() } : voice,
  )
}

export default function IndexTTSPage() {
  const [status, setStatus] = useState<IndexTTSStatus>()
  const [form, setForm] = useState<IndexTTSConfig>()
  const [voices, setVoices] = useState<IndexTTSVoice[]>([])
  const [text, setText] = useState('你好，欢迎来到直播间。今天也一起度过愉快的时光吧。')
  const [activity, setActivity] = useState('')
  const [error, setError] = useState('')
  const [connectionError, setConnectionError] = useState('')
  const [preview, setPreview] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  const player = useRef<HTMLAudioElement>(null)
  const release = useRef<(() => void) | null>(null)
  const request = useRef<AbortController | null>(null)
  const previewURL = useRef('')
  const initialized = useRef(false)
  const revision = useRef(0)
  const dirty = !!form && JSON.stringify(form) !== JSON.stringify(status?.config)

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const refresh = async () => {
      const startedAt = revision.current
      try {
        const result = await indexTTSAPI.status(controller.signal)
        if (controller.signal.aborted || startedAt !== revision.current) return
        setStatus(result)
        setConnectionError('')
        if (!initialized.current) {
          setForm(result.config)
          initialized.current = true
        }
        if (result.ready) {
          const list = normalizeVoices(await indexTTSAPI.voices(controller.signal))
          if (!controller.signal.aborted && startedAt === revision.current) setVoices(list)
        }
      } catch (cause) {
        if (!controller.signal.aborted && startedAt === revision.current)
          setConnectionError(cause instanceof Error ? cause.message : '读取服务失败')
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 4000)
      }
    }
    void refresh()
    return () => {
      controller.abort()
      clearTimeout(timer)
      request.current?.abort()
      release.current?.()
      URL.revokeObjectURL(previewURL.current)
    }
  }, [])

  const run = async (name: string, action: () => Promise<void>) => {
    revision.current++
    setActivity(name)
    setError('')
    try {
      await action()
    } catch (cause) {
      if (name !== 'synthesize' || !request.current?.signal.aborted)
        setError(cause instanceof Error ? cause.message : '操作失败')
    } finally {
      revision.current++
      setActivity('')
    }
  }

  const save = async (defaultTTS?: boolean) => {
    if (!form) return
    const result = await indexTTSAPI.save(form, defaultTTS)
    setStatus(result)
    setForm(result.config)
    useStudio.getState().patch({ settings: await api.settings() })
  }

  const synthesize = async () => {
    if (!form) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    await save()
    if (controller.signal.aborted) return
    const blob = await indexTTSAPI.synthesize(text, form.voice, controller.signal)
    if (controller.signal.aborted) return
    player.current?.pause()
    release.current?.()
    URL.revokeObjectURL(previewURL.current)
    previewURL.current = URL.createObjectURL(blob)
    setPreview(previewURL.current)
  }

  return (
    <div className="index-tts-page">
      <header className="index-tts-header">
        <div>
          <h1>Qwen3-TTS 工作台</h1>
          <p>连接本地语音服务，管理预置与克隆音色并试听角色声音。</p>
        </div>
        <span className={`index-tts-status ${status?.ready ? 'is-ready' : ''}`} role="status">
          <i />
          {status?.ready
            ? status.busy
              ? '正在合成'
              : '服务已就绪'
            : status?.managed
              ? '正在加载模型'
              : '等待连接'}
        </span>
      </header>
      {(error || connectionError) && (
        <p className="panel-error" role="alert">
          {error || connectionError}
        </p>
      )}
      {!form ? (
        <p role="status">读取工作台设置…</p>
      ) : (
        <div className="index-tts-grid">
          <section className="index-tts-card">
            <h2>本地服务</h2>
            <label className="form-field">
              服务地址
              <input
                value={form.base_url}
                disabled={status?.managed || !!activity}
                placeholder="http://127.0.0.1:8001"
                onChange={(event) => setForm({ ...form, base_url: event.target.value })}
              />
            </label>
            <label className="form-field">
              Qwen3-TTS 项目目录
              <span className="index-tts-directory">
                <input
                  value={form.directory}
                  disabled={status?.managed || !!activity}
                  placeholder="选择含 api_server.py 与 .venv 的目录"
                  onChange={(event) => setForm({ ...form, directory: event.target.value })}
                />
                <button
                  type="button"
                  className="button ghost"
                  disabled={!status?.can_choose || status.managed || !!activity}
                  onClick={() =>
                    void run('directory', async () => {
                      const directory = await indexTTSAPI.directory()
                      if (directory) setForm({ ...form, directory })
                    })
                  }
                >
                  <FolderOpen size={15} />
                  选择
                </button>
              </span>
              <small>桌面端可打开目录选择器，网页端可填写本机绝对路径。</small>
            </label>
            <div className="index-tts-actions">
              <button
                type="button"
                className="button primary"
                disabled={!!activity || !dirty}
                onClick={() =>
                  void run('save', async () => {
                    await save()
                    notify('Qwen3-TTS 设置已保存')
                  })
                }
              >
                <Save size={15} />
                保存设置
              </button>
              <button
                type="button"
                className="button ghost"
                disabled={!!activity}
                onClick={() =>
                  void run('refresh', async () => {
                    await save()
                    setStatus(await indexTTSAPI.status())
                  })
                }
              >
                <RefreshCw size={15} />
                检测连接
              </button>
              {status?.managed ? (
                <button
                  type="button"
                  className="button danger"
                  disabled={!!activity}
                  onClick={() => void run('stop', async () => setStatus(await indexTTSAPI.stop()))}
                >
                  <Square size={14} />
                  停止服务
                </button>
              ) : (
                <button
                  type="button"
                  className="button ghost"
                  disabled={!!activity || status?.ready || !form.directory.trim()}
                  onClick={() =>
                    void run('start', async () => {
                      await save()
                      setStatus(await indexTTSAPI.start())
                    })
                  }
                >
                  <Play size={15} />
                  启动服务
                </button>
              )}
            </div>
            <p className="index-tts-hint">
              {status?.ready
                ? `${status.model} · ${status.device} · ${status.managed ? '工作台启动' : '已连接现有服务'}`
                : status?.message}
            </p>
            {!!status?.logs && (
              <details>
                <summary>启动日志</summary>
                <pre className="index-tts-log">{status.logs}</pre>
              </details>
            )}
          </section>
          <section className="index-tts-card">
            <h2>音色与试听</h2>
            <label className="form-field">
              音色
              <Select
                value={form.voice}
                disabled={!!activity}
                onValueChange={(voice) => setForm({ ...form, voice })}
              >
                <SelectTrigger aria-label="Qwen3-TTS 音色">
                  <SelectValue placeholder="选择音色" />
                </SelectTrigger>
                <SelectContent>
                  {form.voice && !voices.some((voice) => voice.id === form.voice) && (
                    <SelectItem value={form.voice}>{form.voice}</SelectItem>
                  )}
                  {voices.map((voice) => (
                    <SelectItem key={voice.id} value={voice.id}>
                      {voice.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            {form.voice && voices.find((voice) => voice.id === form.voice && !voice.builtin) && (
              <button
                type="button"
                className="button ghost index-tts-delete-voice"
                disabled={!!activity}
                onClick={() =>
                  void run('delete-voice', async () => {
                    if (!window.confirm('删除当前克隆音色？删除后无法恢复。')) return
                    await indexTTSAPI.deleteVoice(form.voice)
                    const remaining = normalizeVoices(await indexTTSAPI.voices())
                    setVoices(remaining)
                    const nextForm = {
                      ...form,
                      voice: remaining.find((voice) => voice.builtin)?.id ?? '',
                    }
                    setForm(nextForm)
                    const saved = await indexTTSAPI.save(nextForm, status?.default_tts)
                    setStatus(saved)
                    setForm(saved.config)
                    useStudio.getState().patch({ settings: await api.settings() })
                    notify('克隆音色已删除')
                  })
                }
              >
                <Trash2 size={14} />
                删除当前克隆音色
              </button>
            )}
            <div className="index-tts-actions">
              <button
                className="button ghost"
                type="button"
                disabled={!!activity || !status?.ready}
                onClick={() => upload.current?.click()}
              >
                <Upload size={14} />
                上传参考音频
              </button>
              <small>3–10 秒 · WAV、MP3、M4A、FLAC、OGG · 最大 25 MB</small>
              <input
                ref={upload}
                hidden
                type="file"
                accept=".wav,.mp3,.m4a,.flac,.ogg"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  if (file.size > 25 * 1024 * 1024) {
                    setError('参考音频请控制在 25 MB 内')
                    return
                  }
                  void run('upload', async () => {
                    const voice = await indexTTSAPI.upload(file, file.name.replace(/\.[^.]+$/, ''))
                    setVoices(normalizeVoices(await indexTTSAPI.voices()))
                    setForm({ ...form, voice: voice.id })
                    notify('音色已上传，请保存设置')
                  })
                }}
              />
            </div>
            <div className="form-row">
              <label className="form-field">
                语言
                <Select
                  value={form.language}
                  disabled={!!activity}
                  onValueChange={(language) =>
                    setForm({ ...form, language: language as IndexTTSConfig['language'] })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[
                      ['auto', '自动识别'],
                      ['zh', '中文'],
                      ['en', 'English'],
                      ['ja', '日本語'],
                      ['ko', '한국어'],
                      ['de', 'Deutsch'],
                      ['fr', 'Français'],
                      ['ru', 'Русский'],
                      ['pt', 'Português'],
                      ['es', 'Español'],
                      ['it', 'Italiano'],
                    ].map(([id, label]) => (
                      <SelectItem value={id} key={id}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="form-field">
                语速 <output>{form.speed.toFixed(2)}×</output>
                <input
                  aria-label="Qwen3-TTS 语速"
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.05}
                  value={form.speed}
                  disabled={!!activity}
                  onChange={(event) => setForm({ ...form, speed: Number(event.target.value) })}
                />
              </label>
            </div>
            <label className="form-field">
              试听文本
              <textarea
                rows={4}
                maxLength={1000}
                value={text}
                disabled={!!activity}
                onChange={(event) => setText(event.target.value)}
              />
            </label>
            <div className="index-tts-actions">
              <button
                type="button"
                className="button primary"
                disabled={!!activity || !status?.ready || !text.trim() || !form.voice}
                onClick={() => void run('synthesize', synthesize)}
              >
                <Volume2 size={15} />
                {activity === 'synthesize' ? '合成中…' : '生成试听'}
              </button>
              {activity === 'synthesize' && (
                <button
                  type="button"
                  className="button ghost"
                  onClick={() => request.current?.abort()}
                >
                  取消
                </button>
              )}
              <button
                type="button"
                className="button ghost"
                disabled={!!activity || !status?.ready}
                onClick={() =>
                  void run('default', async () => {
                    await save(!status?.default_tts)
                    notify(status?.default_tts ? '已恢复默认朗读方式' : 'Qwen3-TTS 已设为默认朗读')
                  })
                }
              >
                {status?.default_tts ? '恢复全局朗读方式' : '设为默认朗读'}
              </button>
            </div>
            {status?.default_tts && (
              <p className="index-tts-hint">跟随全局设置的角色将使用此音色朗读。</p>
            )}
            {preview && (
              <audio
                ref={player}
                controls
                src={preview}
                onPlay={(event) => {
                  release.current?.()
                  release.current = registerSpeechAudio(event.currentTarget)
                }}
                onPause={() => {
                  release.current?.()
                  release.current = null
                }}
                onEnded={() => {
                  release.current?.()
                  release.current = null
                }}
              />
            )}
          </section>
        </div>
      )}
    </div>
  )
}
