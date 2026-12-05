# 鲸鱼桌宠

一只住在桌面上的小鲸鱼。它读 [`whale-pet-bridge`](../../plugins/whale-pet-bridge) 插件写的 `~/.paseo/whale-pet/state.json`：智能体开工、等你确认、跑了很久、完成、失败时，换不同的动画并弹提示。单击有回应，拖到屏幕左右边缘松手会收起成探头。

角色和动画来自 [yanzwzz/dsh-whale-girl-pet](https://github.com/yanzwzz/dsh-whale-girl-pet)（MIT）。仓库里不放图片，构建时从它的素材里抽帧。

## 1. 抽帧

```bash
git clone https://github.com/yanzwzz/dsh-whale-girl-pet.git
frames/extract.sh dsh-whale-girl-pet            # macOS / Linux，需要带 libvpx 的 ffmpeg
```

```powershell
powershell -ExecutionPolicy Bypass -File frames\extract.ps1 -Src dsh-whale-girl-pet   # Windows，ffmpeg 在 PATH 里或用 -FFmpeg 指定
```

`frames/clips.tsv` 是要用的动画片段和分类。结果在 `frames/build/Animations.zip`。

## 2. 编译

- **macOS**：`mac/build.sh`，生成 `Paseo Whale Pet.app` 并装到 `~/Applications`。需要 Xcode 命令行工具。
- **Windows**：`powershell -ExecutionPolicy Bypass -File win\build.ps1 -DshPet dsh-whale-girl-pet`，用系统自带的 .NET Framework 编译，装到 `%LOCALAPPDATA%\Programs\PaseoWhalePet`。
