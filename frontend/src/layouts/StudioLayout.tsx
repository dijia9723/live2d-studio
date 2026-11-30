/**
 * 文件职责：主应用外壳布局，包含顶部栏、左侧导航、内容区和帮助弹窗。
 */
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, Outlet } from 'react-router-dom'
import {
  ArrowUpRight,
  Bug,
  CircleHelp,
  Download,
  Flower2,
  Github,
  Globe,
  LayoutGrid,
  Settings2,
  Users,
  X,
} from 'lucide-react'
import { SharedLive2DStageProvider } from '../components/stage/SharedLive2DStage'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog'

const navigation = [
  { path: '/', label: '工作台', Icon: LayoutGrid },
  { path: '/characters', label: '角色', Icon: Users },
  { path: '/settings', label: '设置', Icon: Settings2 },
]

const TopbarActionsContext = createContext<RefObject<HTMLDivElement | null> | null>(null)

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
  const pageActions = useRef<HTMLDivElement>(null)

  return (
    <TopbarActionsContext.Provider value={pageActions}>
      <SharedLive2DStageProvider>
      <div className="app-shell">
        <header className="app-topbar">
          <NavLink to="/" className="brand" aria-label="Live2D Studio 首页" title="Live2D Studio">
            <span className="brand-mark">
              <Flower2 size={16} strokeWidth={1.9} />
            </span>
          </NavLink>
          <div className="topbar-actions">
            <div className="topbar-page-actions" ref={pageActions} />
            <span className="topbar-status">
              <span className="status-dot" aria-hidden="true" />
              本地服务
            </span>
            <a
              className="icon-button"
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
              className="icon-button"
              aria-label="帮助与关于"
              title="帮助与关于"
              onClick={() => setHelpOpen(true)}
            >
              <CircleHelp size={16} aria-hidden="true" />
            </button>
            <div className="mini-avatar" aria-hidden="true">
              L
            </div>
          </div>
        </header>

        <div className="shell-body">
          <aside className="app-rail" aria-label="工作台导航">
            <nav className="shell-nav" aria-label="主导航">
              {navigation.map(({ path, label, Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  end={path === '/'}
                  className="shell-nav-link"
                  aria-label={label}
                  title={label}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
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
              开源桌面 AI 伙伴工作室。在设置中连接 OpenAI 兼容模型服务，即可与角色对话；图片输入需要模型支持视觉。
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
              are utilized in accordance with terms and conditions set by Live2D Inc. This content
              itself is created at the author’s sole discretion.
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
    </TopbarActionsContext.Provider>
  )
}
