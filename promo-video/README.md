# Live2D Studio 宣传片

《让角色自己开场》是一支 36 秒的中文产品宣传片。成片为 1920×1080、30 fps 的 H.264 MP4，剪辑工程使用 HyperFrames 0.10.33。

- `index.html` 定义完整时间线，`compositions/` 存放各镜头。
- `assets/` 包含 GitHub 仓库页面、Studio 截图、内置浏览器采集的动作与特效片段、字体和配乐。
- `audio/generate-audio.mjs` 生成电子配乐和转场音效。时长与镜头表可在 `SPEC.md` 查阅。

在本目录预览或渲染时使用 Node.js、FFmpeg 和 Chrome。可通过 `HYPERFRAMES_BROWSER_PATH` 指向本机 Chrome。

```powershell
npm run dev
npm run check
npm run render -- --fps 30 --quality delivery -o Live2D-Studio-宣传片-1080p.mp4
```

角色库和自由画布镜头取自项目文档。Mao 与 Shizuku 是 Live2D Inc. 的样本角色，授权来源见 [项目第三方资源说明](../THIRD_PARTY.md)。中文字体使用 Noto Sans SC 的字形子集，许可证位于 `assets/fonts/OFL-NotoSansSC.txt`。
