/**
 * 文件职责：主应用外壳布局，包含导航、内容区和帮助弹窗。
 */
import { useState } from 'react'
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

export default function StudioLayout() {
  const [helpOpen, setHelpOpen] = useState(false)

  return (
    <SharedLive2DStageProvider>
      <div className="app-shell">
        <aside className="app-sidebar" aria-label="工作台导航">
          <NavLink to="/" className="app-brand" aria-label="Live2D Studio 首页" title="Live2D Studio">
            <span className="app-brand-icon">
              <Flower2 size={24} strokeWidth={1.8} />
            </span>
          </NavLink>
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
                <Icon size={18} />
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
            <CircleHelp size={18} aria-hidden="true" />
          </button>
        </aside>

        <main className="workspace">
          <Outlet />
        </main>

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
  )
}
