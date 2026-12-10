/** 文件职责：画布外的比例与预览入口，隐藏画布按钮后仍能恢复操作。 */
import {
  Eye,
  EyeOff,
  MoreHorizontal,
  PanelsTopLeft,
  Ratio,
  RefreshCw,
  RotateCcw,
  Video,
  VideoOff,
} from 'lucide-react'
import { useHotkeys } from '../../store/hotkeys'
import { useStudio } from '../../store/studio'
import { stageAspectPresets, type StageAspect } from '../../types/stage'
import { ariaHotkey, formatHotkey } from '../../utils/hotkeys'
import type { useStageOutput } from '../../hooks/useStageOutput'
import StageOutputDialog from './StageOutputDialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'

interface Props {
  onTemplates: () => void
  cameraAvailable: boolean
  cameraEnabled: boolean
  onToggleCamera: () => void
  onResetModelView: () => void
  onReloadModel: () => void
  output: ReturnType<typeof useStageOutput>
}

export default function StageViewToolbar({
  onTemplates,
  cameraAvailable,
  cameraEnabled,
  onToggleCamera,
  onResetModelView,
  onReloadModel,
  output,
}: Props) {
  const { aspect, controlsVisible, patch, zoom } = useStudio()
  const bindings = useHotkeys((s) => s.bindings)
  const controlsLabel = `${controlsVisible ? '隐藏' : '显示'}角色、编辑与缩放按钮`
  return (
    <div className="stage-view-toolbar" role="group" aria-label="画布显示设置">
      <div className="stage-aspect-switcher" role="group" aria-label="画布比例">
        <Ratio size={13} aria-hidden="true" className="stage-aspect-icon" />
        {stageAspectPresets.slice(0, 5).map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={aspect === preset.id ? 'selected' : ''}
            aria-pressed={aspect === preset.id}
            title={preset.label}
            onClick={() => patch({ aspect: preset.id })}
          >
            {preset.id === 'auto' ? '自适应' : preset.id}
          </button>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="更多画布比例" title="更多画布比例">
              <MoreHorizontal size={14} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {stageAspectPresets.map((preset) => (
              <DropdownMenuItem
                key={preset.id}
                onSelect={() => patch({ aspect: preset.id as StageAspect })}
              >
                {preset.label}
                {aspect === preset.id && <Eye size={13} className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="stage-view-actions">
        <button
          type="button"
          aria-label="刷新模型"
          title="重新加载当前 Live2D 模型"
          onClick={onReloadModel}
        >
          <RefreshCw size={14} aria-hidden="true" />
          刷新模型
        </button>
        <button
          type="button"
          aria-label="重置模型位置与缩放"
          aria-keyshortcuts={ariaHotkey(bindings.resetCanvas)}
          title="重置模型位置与缩放"
          onClick={onResetModelView}
        >
          <RotateCcw size={14} aria-hidden="true" />
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          aria-pressed={cameraEnabled}
          title={cameraEnabled ? '关闭摄像头并恢复鼠标跟随' : '用摄像头实时跟随头脸和上半身动作'}
          disabled={!cameraAvailable}
          onClick={onToggleCamera}
        >
          {cameraEnabled ? <Video size={15} /> : <VideoOff size={15} />}
          摄像头跟随
        </button>
        <button title="保存或应用舞台模板" onClick={onTemplates}>
          <PanelsTopLeft size={15} />
          模板
        </button>
        <StageOutputDialog output={output} />
        <button
          aria-label={controlsVisible ? '隐藏画布按钮' : '显示画布按钮'}
          aria-pressed={!controlsVisible}
          aria-keyshortcuts={ariaHotkey(bindings.toggleControls)}
          title={
            bindings.toggleControls
              ? `${controlsLabel}（${formatHotkey('toggleControls', bindings.toggleControls)}）`
              : controlsLabel
          }
          onClick={() => patch({ controlsVisible: !controlsVisible })}
        >
          {controlsVisible ? <Eye size={15} /> : <EyeOff size={15} />}
          {controlsVisible ? '隐藏按钮' : '显示按钮'}
        </button>
      </div>
    </div>
  )
}
