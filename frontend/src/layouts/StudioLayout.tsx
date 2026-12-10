/**
 * 文件职责：主应用外壳布局，包含顶部栏、左侧导航、内容区和帮助弹窗。
 */
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  Bug,
  ChevronDown,
  CircleHelp,
  Download,
  FolderOpen,
  Github,
  Globe,
  History,
  Image,
  LayoutTemplate,
  PanelsTopLeft,
  Save,
  Settings2,
  Sparkles,
  Users,
  Volume2,
  X,
} from 'lucide-react'
import { SharedLive2DStageProvider } from '../components/stage/SharedLive2DStage'
import BackgroundMusicPlayer from '../components/stage/BackgroundMusicPlayer'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog'
import { useStudio } from '../store/studio'

const assetNavigation = [
  { id: 'character', label: '角色', Icon: Users },
  { id: 'background', label: '背景', Icon: Image },
  { id: 'effects', label: '特效', Icon: Sparkles },
  { id: 'widgets', label: '组件', Icon: LayoutTemplate },
  { id: 'templates', label: '模板', Icon: PanelsTopLeft },
]

const TopbarActionsContext = createContext<RefObject<HTMLDivElement | null> | null>(null)
const StudioAssetsContext = createContext<{
  assetsOpen: boolean
  stageCategory: string
  setAssetsOpen: (open: boolean) => void
  setStageCategory: (category: string) => void
  openAssets: (category?: string) => void
} | null>(null)

/** 让窄轨导航与页面内的素材入口共享同一个左侧面板状态。 */
export function useStudioAssets() {
  const value = useContext(StudioAssetsContext)
  if (!value) throw new Error('useStudioAssets 必须在 StudioLayout 内使用')
  return value
}

/** 把页面级操作放进顶部栏，避免再占一整行。 */
export function TopbarActions({ children }: { children: ReactNode }) {
  const target = useContext(TopbarActionsContext)
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => setReady(true), [])
  if (!ready || !target?.current) return null
  return createPortal(children, target.current)
}

export default function StudioLayout() {
  const [helpOpen, setHelpOpen] = useState(false)
  const [assetsOpen, setAssetsOpen] = useState(() => window.innerWidth > 1120)
  const [stageCategory, setStageCategory] = useState('character')
  const pageActions = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const characters = useStudio((state) => state.characters)
  const characterID = useStudio((state) => state.characterID)
  const character = characters.find((item) => item.id === characterID) ?? characters[0]
  const onStudio = location.pathname === '/'
  // 桌面窗口已有原生标题栏；仅在该环境隐藏应用内重复的品牌文字，网页端保留完整标识。
  const desktop = !!(window as Window & { __STUDIO_API_BASE_URL__?: string })
    .__STUDIO_API_BASE_URL__

  const openAssets = useCallback(
    (category?: string) => {
      if (category) setStageCategory(category)
      setAssetsOpen(true)
      if (location.pathname !== '/') navigate('/')
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>('.stage-category-tabs [aria-selected="true"]')
          ?.focus({ preventScroll: true })
      })
    },
    [location.pathname, navigate],
  )

  const saveTemplate = () => {
    openAssets('templates')
    window.setTimeout(() => document.getElementById('stage-template-name')?.focus(), 120)
  }

  const openHistory = () => {
    if (location.pathname !== '/') navigate('/?panel=history')
    else {
      navigate('/?panel=history')
      window.dispatchEvent(new CustomEvent('studio:open-history'))
    }
  }

  return (
    <TopbarActionsContext.Provider value={pageActions}>
      <StudioAssetsContext.Provider
        value={{ assetsOpen, stageCategory, setAssetsOpen, setStageCategory, openAssets }}
      >
        <SharedLive2DStageProvider>
          <BackgroundMusicPlayer />
          <div className="app-shell">
            <header className="app-topbar">
              <NavLink
                to="/"
                className={`brand${desktop ? ' brand--desktop' : ''}`}
                aria-label="Live2D Studio 首页"
                title="Live2D Studio"
              >
                <span className="brand-mark">
                  <Sparkles size={16} strokeWidth={1.9} />
                </span>
                <span className="brand-name">
                  Live2D<span>Studio</span>
                </span>
              </NavLink>
              <span className="topbar-divider" aria-hidden="true" />
              <button
                type="button"
                className="project-switcher"
                onClick={() => openAssets('character')}
                title="切换当前角色与舞台设置"
              >
                <span className="status-dot" aria-hidden="true" />
                <span>{character ? `${character.name} 的舞台` : '准备舞台'}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>
              <div className="topbar-actions">
                <div className="topbar-page-actions" ref={pageActions} />
                <button
                  type="button"
                  className="topbar-button topbar-projects"
                  aria-label="角色库"
                  title="角色库"
                  onClick={() => navigate('/characters')}
                >
                  <FolderOpen size={15} aria-hidden="true" />
                  <span>角色库</span>
                </button>
                <button
                  type="button"
                  className="topbar-button topbar-history"
                  aria-label="对话历史"
                  title="对话历史"
                  onClick={openHistory}
                >
                  <History size={15} aria-hidden="true" />
                  <span>历史</span>
                </button>
                <button
                  type="button"
                  className="topbar-button primary"
                  aria-label="保存舞台模板"
                  title="保存舞台模板"
                  onClick={saveTemplate}
                >
                  <Save size={15} aria-hidden="true" />
                  <span>保存模板</span>
                </button>
                <NavLink
                  to="/settings"
                  className={({ isActive }) =>
                    `icon-button topbar-icon${isActive ? ' active' : ''}`
                  }
                  aria-label="设置"
                  title="设置"
                >
                  <Settings2 size={16} aria-hidden="true" />
                </NavLink>
                <a
                  className="icon-button topbar-icon topbar-github"
                  href="https://github.com/dijia9723/live2d-studio"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="打开项目主页"
                  title="项目主页"
                >
                  <Github size={16} aria-hidden="true" />
                </a>
                <button
                  type="button"
                  className="icon-button topbar-icon"
                  aria-label="帮助与关于"
                  title="帮助与关于"
                  onClick={() => setHelpOpen(true)}
                >
                  <CircleHelp size={16} aria-hidden="true" />
                </button>
                <div className="mini-avatar" aria-hidden="true">
                  {Array.from(character?.name ?? 'L')[0]}
                </div>
              </div>
            </header>

            <div className="shell-body">
              <aside className="app-rail" aria-label="工作台导航">
                <nav className="shell-nav" aria-label="舞台素材">
                  {assetNavigation.map(({ id, label, Icon }) => {
                    const active = onStudio && stageCategory === id
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`shell-nav-link${active ? ' active' : ''}`}
                        aria-label={label}
                        aria-pressed={active}
                        title={label}
                        onClick={() => openAssets(id)}
                      >
                        <Icon size={19} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    )
                  })}
                </nav>
                <nav className="shell-nav shell-nav-bottom" aria-label="系统导航">
                  <NavLink
                    to="/indextts"
                    className={({ isActive }) => `shell-nav-link${isActive ? ' active' : ''}`}
                    aria-label="Qwen3-TTS 工作台"
                    title="Qwen3-TTS 工作台"
                  >
                    <Volume2 size={19} aria-hidden="true" />
                    <span>语音</span>
                  </NavLink>
                  <button
                    type="button"
                    className="shell-nav-link"
                    aria-label="对话历史"
                    title="对话历史"
                    onClick={openHistory}
                  >
                    <History size={19} aria-hidden="true" />
                    <span>历史</span>
                  </button>
                  <NavLink
                    to="/settings"
                    className={({ isActive }) => `shell-nav-link${isActive ? ' active' : ''}`}
                    aria-label="设置"
                    title="设置"
                  >
                    <Settings2 size={19} aria-hidden="true" />
                    <span>设置</span>
                  </NavLink>
                  <button
                    type="button"
                    className="shell-help"
                    aria-label="帮助与关于"
                    title="帮助与关于"
                    onClick={() => setHelpOpen(true)}
                  >
                    <CircleHelp size={19} aria-hidden="true" />
                    <span>帮助</span>
                  </button>
                </nav>
              </aside>

              <main className="workspace">
                <Outlet />
              </main>
            </div>

            <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
              <DialogContent className="modal shell-dialog" showCloseButton={false}>
                <button
                  className="modal-close icon-button"
                  aria-label="关闭帮助"
                  onClick={() => setHelpOpen(false)}
                >
                  <X size={18} />
                </button>
                <DialogTitle>关于 Live2D Studio</DialogTitle>
                <DialogDescription>
                  开源桌面 AI 伙伴工作室。在设置中连接 OpenAI
                  兼容模型服务，即可与角色对话；图片输入需要模型支持视觉。
                </DialogDescription>
                <dl className="shell-meta">
                  <div>
                    <dt>项目地址</dt>
                    <dd>
                      <a
                        href="https://github.com/dijia9723/live2d-studio"
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Github size={13} aria-hidden="true" />
                        github.com/dijia9723/live2d-studio
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt>官网地址</dt>
                    <dd>
                      <a href="https://syhappy.top/" target="_blank" rel="noreferrer">
                        <Globe size={13} aria-hidden="true" />
                        MIMIKU · Live2D 创作者委托平台
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt>下载更新</dt>
                    <dd>
                      <a
                        href="https://github.com/dijia9723/live2d-studio/releases"
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Download size={13} aria-hidden="true" />
                        GitHub Releases
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt>问题反馈</dt>
                    <dd>
                      <a
                        href="https://github.com/dijia9723/live2d-studio/issues"
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Bug size={13} aria-hidden="true" />
                        GitHub Issues
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    </dd>
                  </div>
                </dl>
                <p>
                  This content uses sample data owned and copyrighted by Live2D Inc. The sample data
                  are utilized in accordance with terms and conditions set by Live2D Inc. This
                  content itself is created at the author’s sole discretion.
                </p>
                <a
                  className="text-link"
                  href="/live2d-models/LICENSE-Live2D.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  Live2D 样本模型使用条款 <ArrowUpRight size={14} />
                </a>
              </DialogContent>
            </Dialog>
          </div>
        </SharedLive2DStageProvider>
      </StudioAssetsContext.Provider>
    </TopbarActionsContext.Provider>
  )
}
