# Paseo 开屏动画（Windows）

Paseo 桌面端一启动，就在它的窗口上播放一段开屏动画（Claude / Codex / Gemini 三套随机轮播），播完后循环段半透明、点击穿透，一直留在窗口里当背景。是一个独立的小程序，不改 Paseo 的任何文件。

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1     # 下载素材、编译、设开机自启并打开设置
powershell -ExecutionPolicy Bypass -File uninstall.ps1   # 停掉、删开机自启、删程序和设置
```

- 用 Windows 自带的 .NET Framework 编译器编译，不用装 SDK。
- 默认装到剩余空间最大的非系统盘 `X:\AIBootAnimations\PaseoBootAnimation`，`install.ps1 -Dir <目录>` 可改。
- 视频素材不在仓库里，`fetch-assets.ps1` 从 [wynneceles/ai-boot-animations](https://github.com/wynneceles/ai-boot-animations) 下载，约 180 MB；装了 ffmpeg 时会顺便生成 `loop-x2.mp4`，循环衔接更顺。
- 代码改编自 wynneceles/ai-boot-animations，GPL-3.0（见 `LICENSE`）；视频素材的使用条款见下载后各目录的 `ASSETS-LICENSE.md`。
