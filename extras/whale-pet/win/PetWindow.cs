using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal sealed class PetWindow : Form
{
    private const int EdgeZone = 24;
    private const int EdgeInset = 14;

    private sealed class PlayAction
    {
        internal readonly string MenuTitle, Anim, BubbleTitle, BubbleMsg;
        internal PlayAction(string m, string a, string bt, string bm) { MenuTitle = m; Anim = a; BubbleTitle = bt; BubbleMsg = bm; }
    }

    private static readonly PlayAction[] FeedActions =
    {
        new PlayAction("🐟 喂一条小鱼干", "feed", "小鱼干收到！", "（啊呜）小鱼干真好吃～ 心情 +1！"),
        new PlayAction("🧋 请喝一杯奶茶", "tea", "半糖去冰！", "咕咚咕咚～ 续命成功，谢谢投喂！"),
        new PlayAction("🍱 吃工作盒饭", "lunch", "开饭啦～", "干饭不积极，思想有问题！"),
        new PlayAction("🍪 投喂一点 Token", "token", "偷吃 Token！", "咔嚓咔嚓… 放心只吃一点点缓存！"),
    };

    private static readonly PlayAction[] TrickActions =
    {
        new PlayAction("🫧 吐个泡泡", "bubble", "啵啵啵～", "吹个大泡泡送给你！"),
        new PlayAction("🎀 女仆行礼", "curtsy", "为您效劳～", "今天也要顺利出结果哦！"),
        new PlayAction("🌀 转个圈圈", "spin", "看我转圈！", "裙摆飘起来了没？"),
        new PlayAction("🎲 玩魔方", "cube", "还原中…", "这步公式我想想，别催我！"),
        new PlayAction("🐟 举牌抗议", "notfish", "抗议！！", "我不是吃白饭的大肥鱼！"),
        new PlayAction("🎵 哼一首歌", "hum", "啦啦啦～", "键盘声真好听，像下雨。"),
        new PlayAction("🧹 女仆扫除", "sweep", "扫地扫地～", "把桌面的 bug 都扫干净！"),
        new PlayAction("🎮 摸鱼打游戏", "bored", "打一把！", "嘘… 就打一局，绝对不耽误干活。"),
    };

    private static readonly Tuple<string, string>[] HeadPatLines =
    {
        Tuple.Create("摸头～", "嘿嘿，再多摸两下嘛！"),
        Tuple.Create("蹭蹭～", "被夸奖的感觉真好，好感度 +1！"),
        Tuple.Create("呜哇～", "头发要被揉乱啦… 不过不讨厌。"),
        Tuple.Create("开心！", "充电完毕，随时待命！"),
    };

    private static readonly Tuple<string, string>[] PokeLines =
    {
        Tuple.Create("干嘛戳我！", "再戳我就用尾巴拍桌子啦！"),
        Tuple.Create("唔…", "别戳腰啦，很痒的！"),
        Tuple.Create("哼！", "我不是吃白饭的大肥鱼！"),
        Tuple.Create("哎呀～", "找我有事吗？右键可以投喂或逗我玩哦～"),
    };

    private static readonly Tuple<string, string, string>[] ChatterLines =
    {
        Tuple.Create("idle", "小声嘀咕", "今天也没摸鱼，真的…"),
        Tuple.Create("notfish", "举牌声明", "我不是吃白饭的大肥鱼！"),
        Tuple.Create("look", "探头张望", "让我看看你在写什么好东西…"),
        Tuple.Create("stretch", "伸个懒腰", "啊——坐麻了，你也活动一下肩膀吧！"),
        Tuple.Create("tea", "下午茶时间", "要不要来杯奶茶？半糖去冰。"),
        Tuple.Create("hum", "心情不错", "键盘声真好听，像下雨。"),
        Tuple.Create("bubble", "灵感来啦", "刚才有个灵感泡泡飞过去了！"),
        Tuple.Create("tap", "敲敲桌面", "记得喝口水哦，别盯屏幕太久啦～"),
    };

    private static readonly Tuple<string, int>[] SizePresets =
    {
        Tuple.Create("小 (160)", 160),
        Tuple.Create("中 (200)", 200),
        Tuple.Create("大 (250)", 250),
        Tuple.Create("超大 (300)", 300),
    };

    private readonly Animations animations = new Animations();
    private readonly Timer clock = new Timer { Interval = 100 };
    private readonly Timer dragClock = new Timer { Interval = 16 };
    private readonly ContextMenuStrip menu = new ContextMenuStrip();
    private readonly ToolStripMenuItem status = new ToolStripMenuItem("Paseo") { Enabled = false };
    private readonly ToolStripMenuItem affectionItem = new ToolStripMenuItem("❤️ 好感度 Lv.1") { Enabled = false };
    private readonly ToolStripMenuItem followMenu = new ToolStripMenuItem("只在 Paseo 窗口里出现");
    private readonly ToolStripMenuItem roamMenu = new ToolStripMenuItem("空闲时在窗口内漫游");
    private readonly ToolStripMenuItem quietMenu = new ToolStripMenuItem("安静模式（关闭随机碎碎念）");
    private readonly ToolStripMenuItem peekMenu = new ToolStripMenuItem("收起，在边缘探头");
    private readonly List<ToolStripMenuItem> sizeItems = new List<ToolStripMenuItem>();
    private readonly NotifyIcon tray = new NotifyIcon();
    private readonly SpeechBubbleForm bubble = new SpeechBubbleForm();
    private readonly Random random = new Random();
    private readonly string prefPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PaseoWhalePet", "layout.txt");
    private readonly string verification;
    private readonly List<DateTime> recentPokes = new List<DateTime>();

    private Surface surface;
    private FrameData[] frames;
    private PaseoState lastState = new PaseoState();
    private string animation = "idle", pendingAnimation = null, mood = "idle", lastRun = "", lastLateRun = "";
    private int frame, ticks, peek, roamOffset, roamDirection;
    private int petDipSize = 200, affection = 0;
    private float dpiScale = 1.0f;
    private bool follow = false, roam = true, quietMode = false, pressing, moved, sleeping;
    private double anchorX = 1, anchorY = 1;
    private Point? freePoint;
    private Point pressAt, dragOffset, lastClick;
    private Rectangle area;
    private DateTime lunchDay = DateTime.MinValue;
    private DateTime lastClickAt = DateTime.MinValue, lastActivity = DateTime.UtcNow, fedAt = DateTime.MinValue;
    private DateTime nextChatterAt = DateTime.UtcNow.AddSeconds(210);

    internal PetWindow(string verification = null)
    {
        this.verification = verification;
        Text = "Paseo 鲸鱼娘桌宠";
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        ShowInTaskbar = false;
        TopMost = true;
        AutoScaleMode = AutoScaleMode.None;
        LoadLayout();
        dpiScale = DetectDpiScale();
        int px = ComputePhysicalSize(petDipSize, dpiScale);
        ClientSize = new Size(px, px);
        animations.SetTargetSize(px);
        frames = animations.GetSync("idle");
        area = Screen.FromPoint(freePoint ?? Cursor.Position).WorkingArea;
        Reposition();

        BuildMenu();
        ContextMenuStrip = menu;
        tray.Icon = SystemIcons.Application;
        tray.Text = Text;
        tray.ContextMenuStrip = menu;
        tray.DoubleClick += (s, e) => HostWindow.Open();
        clock.Tick += (s, e) => Advance();
        dragClock.Tick += (s, e) => UpdateDrag();
    }

    private void BuildMenu()
    {
        menu.Items.Add(status);
        menu.Items.Add(affectionItem);
        menu.Items.Add(new ToolStripSeparator());

        var feedRoot = new ToolStripMenuItem("投喂零食");
        foreach (var act in FeedActions)
        {
            var local = act;
            feedRoot.DropDownItems.Add(local.MenuTitle, null, (s, e) => TriggerFeed(local));
        }
        menu.Items.Add(feedRoot);

        var trickRoot = new ToolStripMenuItem("逗她玩（点播动作）");
        foreach (var act in TrickActions)
        {
            var local = act;
            trickRoot.DropDownItems.Add(local.MenuTitle, null, (s, e) => TriggerTrick(local));
        }
        menu.Items.Add(trickRoot);

        menu.Items.Add("💬 聊一句", null, (s, e) => SayChatter());
        menu.Items.Add(new ToolStripSeparator());

        var sizeRoot = new ToolStripMenuItem("桌宠大小");
        foreach (var preset in SizePresets)
        {
            var local = preset;
            var item = new ToolStripMenuItem(local.Item1, null, (s, e) => ApplyDipSize(local.Item2, true)) { Tag = local.Item2 };
            sizeRoot.DropDownItems.Add(item);
            sizeItems.Add(item);
        }
        menu.Items.Add(sizeRoot);

        quietMenu.Click += (s, e) =>
        {
            quietMode = !quietMode;
            SaveLayout();
            Announce(quietMode ? "安静模式已开启" : "恢复碎碎念啦", quietMode ? "工作完成时还是会提醒你哦～" : "偶尔会冒出来陪你聊天！");
        };
        menu.Items.Add(quietMenu);
        menu.Items.Add(new ToolStripSeparator());

        menu.Items.Add("打开 / 切回 Paseo", null, (s, e) => HostWindow.Open());
        menu.Items.Add(followMenu);
        followMenu.Click += (s, e) => { follow = !follow; ChangeLayout(); };
        menu.Items.Add(roamMenu);
        roamMenu.Click += (s, e) => { roam = !roam; ChangeLayout(); };
        menu.Items.Add(peekMenu);
        peekMenu.Click += (s, e) => ChangePeek(peek == 0 ? (Left + Width / 2 < area.Left + area.Width / 2 ? -1 : 1) : 0);
        menu.Items.Add("恢复右下角", null, (s, e) => { anchorX = anchorY = 1; freePoint = null; peek = 0; ChangeLayout(); });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("退出桌宠", null, (s, e) => Close());

        menu.Opening += (s, e) =>
        {
            int level = Math.Max(1, affection / 10 + 1);
            affectionItem.Text = String.Format("❤️ 好感度 Lv.{0} · {1} 点", level, affection);
            followMenu.Checked = follow;
            roamMenu.Checked = roam;
            roamMenu.Enabled = follow;
            quietMenu.Checked = quietMode;
            peekMenu.Text = peek == 0 ? "收起，在边缘探头" : "叫出鲸鱼娘";
            foreach (var item in sizeItems)
                item.Checked = (int)item.Tag == petDipSize;
        };
    }

    private float DetectDpiScale()
    {
        try
        {
            if (IsHandleCreated)
            {
                uint dpi = GetDpiForWindow(Handle);
                if (dpi >= 72 && dpi <= 480) return dpi / 96f;
            }
        }
        catch { }
        try
        {
            using (var g = Graphics.FromHwnd(IntPtr.Zero))
            {
                if (g.DpiX >= 72f && g.DpiX <= 480f) return g.DpiX / 96f;
            }
        }
        catch { }
        return 1.0f;
    }

    private static int ComputePhysicalSize(int dipSize, float scale)
    {
        int clampedDip = Math.Max(120, Math.Min(360, dipSize));
        return Math.Max(120, Math.Min(540, (int)Math.Round(clampedDip * Math.Max(1.0f, scale))));
    }

    private void ApplyDipSize(int nextDip, bool notify)
    {
        petDipSize = Math.Max(130, Math.Min(340, nextDip));
        dpiScale = DetectDpiScale();
        int px = ComputePhysicalSize(petDipSize, dpiScale);
        var oldRight = Right;
        var oldBottom = Bottom;
        ClientSize = new Size(px, px);
        animations.SetTargetSize(px);
        frames = animations.GetSync(animation);
        frame = Math.Min(frame, frames.Length - 1);
        if (surface != null) surface.Resize(ClientSize);
        if (!follow)
        {
            freePoint = Clamp(new Point(oldRight - px, oldBottom - px));
        }
        Reposition();
        SaveLayout();
        if (Visible) Render();
        animations.PrewarmAsync("react", "shy", "grumpy", "drag", "working", "feed", "peek-left", "peek-right");
        if (notify) Announce("大小已调整", String.Format("当前尺寸 {0}（物理 {1}px，支持 Ctrl+滚轮 微调）", petDipSize, px));
    }

    protected override bool ShowWithoutActivation { get { return true; } }

    protected override CreateParams CreateParams
    {
        get { var p = base.CreateParams; p.ExStyle |= 0x00080000 | 0x00000080 | 0x08000000; return p; }
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        dpiScale = DetectDpiScale();
        int px = ComputePhysicalSize(petDipSize, dpiScale);
        if (ClientSize.Width != px || ClientSize.Height != px)
        {
            ClientSize = new Size(px, px);
            animations.SetTargetSize(px);
            frames = animations.GetSync("idle");
            Reposition();
        }
        surface = new Surface(ClientSize);
        ReadStatus();
        if (verification != null)
        {
            VerifyWindow();
            BeginInvoke(new Action(Close));
            return;
        }
        tray.Visible = true;
        UpdateHost();
        if (Visible) Render();
        clock.Start();
        animations.PrewarmAsync("react", "shy", "grumpy", "drag", "working", "feed", "peek-left", "peek-right");
    }

    private void Advance()
    {
        UpdateHost();
        if (++ticks % 15 == 0) ReadStatus();
        if (!Visible || peek != 0) return;

        // Refresh DPI scale if user moved pet to another monitor.
        if (ticks % 20 == 0)
        {
            float latestDpi = DetectDpiScale();
            if (Math.Abs(latestDpi - dpiScale) > 0.05f)
            {
                dpiScale = latestDpi;
                int px = ComputePhysicalSize(petDipSize, dpiScale);
                ClientSize = new Size(px, px);
                animations.SetTargetSize(px);
                frames = animations.GetSync(animation);
                frame = Math.Min(frame, frames.Length - 1);
                if (surface != null) surface.Resize(ClientSize);
                Reposition();
                animations.PrewarmAsync("react", "shy", "grumpy", "drag", "working", "feed", "peek-left", "peek-right");
            }
        }

        if (!quietMode && mood == "idle" && !sleeping && !pressing && DateTime.UtcNow >= nextChatterAt)
        {
            nextChatterAt = DateTime.UtcNow.AddSeconds(240 + random.Next(240));
            var pick = ChatterLines[random.Next(ChatterLines.Length)];
            if (animations.Has(pick.Item1)) Play(pick.Item1);
            Announce(pick.Item2, pick.Item3);
        }

        if (roamDirection != 0)
        {
            int step = Math.Max(3, (int)Math.Round(3.5f * dpiScale));
            int next = roamOffset + step * roamDirection;
            if (Left + step * roamDirection >= area.Left && Right + step * roamDirection <= area.Right)
            {
                if (follow) roamOffset = next;
                else freePoint = new Point(Left + step * roamDirection, Top);
            }
            else roamDirection = 0;
            Reposition();
        }
        if (++frame >= frames.Length) Play(NextAnimation());
        Render();
    }

    private string NextAnimation()
    {
        roamDirection = 0;
        if (pressing && moved) return "drag";
        if (mood == "working")
        {
            if (animation == "slacking" && random.Next(3) == 0) return "caught";
            var pool = animations.WorkPool.Where(n => n != "caught").ToArray();
            return pool[random.Next(pool.Length)];
        }
        if (mood == "waiting") return "waiting";
        if (sleeping) return "asleep";
        if (DateTime.UtcNow - lastActivity >= TimeSpan.FromMinutes(5) && HostWindow.IdleForFiveMinutes())
        {
            sleeping = true;
            return "doze";
        }
        if (animation == "idle")
        {
            var now = DateTime.Now;
            if (now.Hour == 12 && lunchDay != now.Date && animations.Has("lunch")) { lunchDay = now.Date; return "lunch"; }
            int choice = random.Next(10);
            if (choice == 0 && (now.Hour >= 8 && now.Hour < 10) && animations.Has("sleepy")) return "sleepy";
            if (choice == 0 && (now.Hour >= 23 || now.Hour < 3) && animations.Has("drowsy")) return "drowsy";
            if (choice == 1 && (!follow || roam) && area.Width > Width + 110)
            {
                roamDirection = Left - area.Left < (area.Right - Right) ? 1 : -1;
                return "walk";
            }
            if (choice >= 2 && choice <= 5 && animations.IdlePool.Count > 0)
                return animations.IdlePool[random.Next(animations.IdlePool.Count)];
        }
        return "idle";
    }

    private void ReadStatus()
    {
        var state = PaseoState.Read();
        lastState = state;
        status.Text = state.Label;
        tray.Text = state.Label.Length > 63 ? state.Label.Substring(0, 62) + "…" : state.Label;
        string previous = mood;
        mood = state.Motion == "working" || state.Motion == "waiting" ? state.Motion : "idle";
        if (state.Run.Length > 0 && state.Run != lastRun && (state.Motion == "done" || state.Motion == "error"))
        {
            lastRun = state.Run;
            Interrupt(state.Motion);
            var duration = state.Elapsed.HasValue ? (String.IsNullOrEmpty(state.Title) ? "" : "\n") + "用时 " + FormatElapsed(state.Elapsed.Value) : "";
            Announce(state.Motion == "done" ? "任务完成啦！" : "这轮任务失败了", (String.IsNullOrEmpty(state.Title) ? "" : state.Title) + duration + (state.Motion == "error" && state.Error.Length > 0 ? "\n" + (state.Error.Length > 60 ? state.Error.Substring(0, 60) + "…" : state.Error) : ""));
        }
        else if (mood != previous && mood != "idle")
        {
            Interrupt(mood == "working" && previous == "idle" ? "start" : mood);
            if (mood == "waiting") Announce("等你确认～", (String.IsNullOrEmpty(state.Title) ? "" : state.Title + "\n") + "回 Paseo 看看待处理的请求。");
        }
        else if (mood == "working" && state.Elapsed >= TimeSpan.FromMinutes(5) && lastLateRun != state.Run)
        {
            lastLateRun = state.Run;
            Interrupt("late");
        }
        else if (mood != previous && state.Motion == "idle") Interrupt("idle");
    }

    private void Interrupt(string name)
    {
        sleeping = false;
        lastActivity = DateTime.UtcNow;
        if (!pressing && peek == 0) Play(name);
    }

    private static string FormatElapsed(TimeSpan value)
    {
        return value.TotalMinutes < 1 ? Math.Max(0, (int)value.TotalSeconds) + " 秒"
            : (int)value.TotalMinutes + " 分 " + value.Seconds + " 秒";
    }

    private void Announce(string title, string message)
    {
        if (!Visible || menu.Visible)
        {
            tray.ShowBalloonTip(4500, title, message, ToolTipIcon.None);
            return;
        }
        bubble.ShowMessage(title, message, Bounds, peek, dpiScale, 4200);
    }

    private void Play(string name)
    {
        pendingAnimation = name;
        if (name != "walk") roamDirection = 0;
        var cached = animations.TryGetOrLoadAsync(name, (loadedName, loadedFrames) =>
        {
            if (IsDisposed || !IsHandleCreated) return;
            try
            {
                BeginInvoke(new Action(() =>
                {
                    if (IsDisposed || pendingAnimation != loadedName) return;
                    animation = loadedName;
                    frame = 0;
                    frames = loadedFrames;
                    Render();
                }));
            }
            catch { }
        });
        if (cached != null)
        {
            animation = name;
            frame = 0;
            frames = cached;
        }
    }

    private void Render()
    {
        if (surface == null) return;
        bool mirrored = peek == 0 && animation == "walk" && roamDirection > 0;
        FrameData current = null;
        if (peek != 0)
        {
            string peekName = peek < 0 ? "peek-left" : "peek-right";
            var peekFrames = animations.TryGetOrLoadAsync(peekName, (n, f) =>
            {
                if (IsDisposed || !IsHandleCreated) return;
                try { BeginInvoke(new Action(Render)); } catch { }
            });
            current = peekFrames != null ? peekFrames[0] : (frames != null && frames.Length > 0 ? frames[0] : null);
        }
        else if (frames != null && frames.Length > 0)
        {
            current = frames[Math.Min(frame, frames.Length - 1)];
        }
        if (current != null) surface.Show(Handle, Location, current, mirrored);
    }

    private void AddAffection(int delta)
    {
        affection += delta;
        SaveLayout();
    }

    protected override void OnMouseWheel(MouseEventArgs e)
    {
        base.OnMouseWheel(e);
        if ((ModifierKeys & Keys.Control) != 0)
        {
            ApplyDipSize(petDipSize + (e.Delta > 0 ? 15 : -15), false);
        }
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        base.OnMouseDown(e);
        if (e.Button != MouseButtons.Left) return;
        pressing = true;
        moved = false;
        pressAt = Cursor.Position;
        dragOffset = new Point(pressAt.X - Left, pressAt.Y - Top);
        roamDirection = 0;
        Capture = true;
        dragClock.Start();
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        if (pressing) DragTo(Cursor.Position);
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.Button == MouseButtons.Left && pressing) FinishPress(Cursor.Position);
    }

    private void UpdateDrag()
    {
        if (HostWindow.LeftButtonDown()) DragTo(Cursor.Position);
        else FinishPress(Cursor.Position);
    }

    private void DragTo(Point cursor)
    {
        if (!moved && Math.Abs(cursor.X - pressAt.X) + Math.Abs(cursor.Y - pressAt.Y) < 5) return;
        if (!moved)
        {
            moved = true;
            roamOffset = 0;
            peek = 0;
            lastClickAt = DateTime.MinValue;
            Play("drag");
            Announce("哇啊！", "轻点拎我嘛～ 拖到屏幕边缘可以躲猫猫哦");
        }
        if (!follow) area = Screen.FromPoint(cursor).WorkingArea;
        Location = Clamp(new Point(cursor.X - dragOffset.X, cursor.Y - dragOffset.Y));
        bubble.Follow(Bounds, peek);
        Render();
    }

    private void FinishPress(Point cursor)
    {
        pressing = false;
        dragClock.Stop();
        Capture = false;
        lastActivity = DateTime.UtcNow;
        if (moved)
        {
            freePoint = follow ? freePoint : Location;
            anchorX = Fraction(Left - area.Left, area.Width - Width - EdgeInset);
            anchorY = Fraction(Top - area.Top, area.Height - Height - EdgeInset);
            int nextPeek = cursor.X <= area.Left + EdgeZone ? -1 : cursor.X >= area.Right - EdgeZone ? 1 : 0;
            ChangePeek(nextPeek);
            if (nextPeek != 0) Announce("躲好啦～", "点我一下我就出来！");
            Play(NextAnimation());
            return;
        }
        if (peek != 0)
        {
            ChangePeek(0);
            Play(mood == "idle" ? "react" : mood);
            Announce("我回来啦！", "刚才有没有想我？");
            return;
        }
        if (sleeping)
        {
            Interrupt("wake");
            Announce("唔… 醒啦", "揉揉眼睛，刚眯了一小会儿～");
            return;
        }

        // Rapid poke Easter egg: 5 pokes within 6 seconds.
        var now = DateTime.UtcNow;
        recentPokes.RemoveAll(t => (now - t).TotalSeconds >= 6);
        recentPokes.Add(now);
        if (recentPokes.Count >= 5)
        {
            recentPokes.Clear();
            Play(animations.Has("error") ? "error" : "grumpy");
            Announce("别戳啦！！", "要转晕啦！快喂条小鱼干赔罪～");
            return;
        }

        bool doubleClick = (lastActivity - lastClickAt).TotalMilliseconds <= SystemInformation.DoubleClickTime
            && Math.Abs(cursor.X - lastClick.X) <= SystemInformation.DoubleClickSize.Width
            && Math.Abs(cursor.Y - lastClick.Y) <= SystemInformation.DoubleClickSize.Height;
        lastClickAt = doubleClick ? DateTime.MinValue : lastActivity;
        lastClick = cursor;

        if (doubleClick)
        {
            var pool = new[] { "react", "curtsy", "spin" }.Where(animations.Has).ToArray();
            Play(pool.Length > 0 ? pool[random.Next(pool.Length)] : "react");
            AddAffection(2);
            Announce("双倍摸摸～", String.Format("好感度 +2！（当前 {0} 点）", affection));
            return;
        }

        if (mood == "working")
        {
            Play("interrupted");
            string detail = String.IsNullOrEmpty(lastState.Title)
                ? "Agent 正在干活，右键可以投喂或逗我玩～"
                : "正在跑：" + lastState.Title;
            if (lastState.Elapsed.HasValue) detail += "\n已运行 " + FormatElapsed(lastState.Elapsed.Value);
            Announce("忙着呢～", detail);
            return;
        }

        if (mood == "waiting")
        {
            Play("waiting");
            Announce("等你确认哦！", String.IsNullOrEmpty(lastState.Title) ? "回 Paseo 看看待处理的确认请求～" : lastState.Title);
            return;
        }

        // Region-aware single click: top 45% = head pat, bottom 55% = poke.
        double relY = (double)(cursor.Y - Top) / Math.Max(1, Height);
        if (relY <= 0.45)
        {
            Play(random.Next(2) == 0 ? "react" : "shy");
            AddAffection(1);
            var line = HeadPatLines[random.Next(HeadPatLines.Length)];
            Announce(line.Item1, line.Item2);
        }
        else
        {
            var pool = new[] { "grumpy", "tail", "jump", "bubble", "notfish" }.Where(animations.Has).ToArray();
            Play(pool.Length > 0 ? pool[random.Next(pool.Length)] : "grumpy");
            var line = PokeLines[random.Next(PokeLines.Length)];
            Announce(line.Item1, line.Item2);
        }
    }

    private void TriggerFeed(PlayAction act)
    {
        if (DateTime.UtcNow - fedAt < TimeSpan.FromSeconds(15))
        {
            Announce("吃饱啦～", "刚吃过呢，歇十几秒再喂吧！");
            return;
        }
        fedAt = DateTime.UtcNow;
        if (peek != 0) ChangePeek(0);
        AddAffection(2);
        Interrupt(animations.Has(act.Anim) ? act.Anim : "feed");
        Announce(act.BubbleTitle, act.BubbleMsg);
    }

    private void TriggerTrick(PlayAction act)
    {
        if (peek != 0) ChangePeek(0);
        AddAffection(1);
        Interrupt(animations.Has(act.Anim) ? act.Anim : "react");
        Announce(act.BubbleTitle, act.BubbleMsg);
    }

    private void SayChatter()
    {
        if (peek != 0) ChangePeek(0);
        var pick = ChatterLines[random.Next(ChatterLines.Length)];
        Interrupt(animations.Has(pick.Item1) ? pick.Item1 : "idle");
        Announce(pick.Item2, pick.Item3);
    }

    private void ChangePeek(int side)
    {
        if (side != 0 && !follow) freePoint = Location;
        if (side != 0 && follow) anchorY = Fraction(Top - area.Top, area.Height - Height - EdgeInset);
        peek = side;
        ChangeLayout();
    }

    private void ChangeLayout()
    {
        roamOffset = 0;
        roamDirection = 0;
        UpdateHost();
        SaveLayout();
        if (Visible) Render();
    }

    private void UpdateHost()
    {
        if (pressing || menu.Visible) return;
        if (follow)
        {
            Rectangle client;
            if (!HostWindow.TryForegroundBounds(out client) || client.Width < Width || client.Height < Height)
            {
                if (Visible) { bubble.Dismiss(); Hide(); }
                return;
            }
            area = client;
        }
        else area = Screen.FromPoint(freePoint ?? Location).WorkingArea;
        Reposition();
        if (!Visible) { Render(); Show(); }
    }

    private void Reposition()
    {
        var point = follow
            ? new Point(area.Left + (int)(anchorX * Math.Max(0, area.Width - Width - EdgeInset)) + roamOffset,
                area.Top + (int)(anchorY * Math.Max(0, area.Height - Height - EdgeInset)))
            : freePoint ?? new Point(area.Right - Width - EdgeInset, area.Bottom - Height - EdgeInset);
        point = Clamp(point);
        if (peek != 0) point.X = peek < 0 ? area.Left : area.Right - Width;
        if (Location != point)
        {
            Location = point;
            bubble.Follow(Bounds, peek);
        }
    }

    private Point Clamp(Point point)
    {
        return new Point(Math.Max(area.Left, Math.Min(point.X, area.Right - Width)),
            Math.Max(area.Top, Math.Min(point.Y, area.Bottom - Height)));
    }

    private static double Fraction(int offset, int range)
    {
        return Math.Max(0, Math.Min(1, (double)offset / Math.Max(1, range)));
    }

    private void LoadLayout()
    {
        try
        {
            var oldPosition = Path.Combine(Path.GetDirectoryName(prefPath), "position.txt");
            if (File.Exists(oldPosition)) freePoint = ParsePoint(File.ReadAllText(oldPosition));
            if (!File.Exists(prefPath)) return;
            var fields = File.ReadAllLines(prefPath);
            if (fields.Length < 6) return;
            follow = fields[0] != "0";
            roam = fields[1] != "0";
            int side;
            if (Int32.TryParse(fields[2], out side) && Math.Abs((long)side) <= 1) peek = side;
            anchorX = ParseAnchor(fields[3]);
            anchorY = ParseAnchor(fields[4]);
            freePoint = ParsePoint(fields[5]);
            int savedSize;
            if (fields.Length >= 7 && Int32.TryParse(fields[6], out savedSize) && savedSize >= 120 && savedSize <= 360)
                petDipSize = savedSize;
            if (fields.Length >= 8)
                quietMode = fields[7] == "1";
            int savedAffection;
            if (fields.Length >= 9 && Int32.TryParse(fields[8], out savedAffection) && savedAffection >= 0)
                affection = savedAffection;
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private static double ParseAnchor(string text)
    {
        double value;
        return Double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out value) && value >= 0 && value <= 1 ? value : 1;
    }

    private static Point? ParsePoint(string text)
    {
        var parts = text.Split(',');
        int x, y;
        return parts.Length == 2 && Int32.TryParse(parts[0], out x) && Int32.TryParse(parts[1], out y) ? new Point(x, y) : (Point?)null;
    }

    private void SaveLayout()
    {
        if (verification != null) return;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(prefPath));
            File.WriteAllLines(prefPath, new[] {
                follow ? "1" : "0",
                roam ? "1" : "0",
                peek.ToString(),
                anchorX.ToString("R", CultureInfo.InvariantCulture),
                anchorY.ToString("R", CultureInfo.InvariantCulture),
                freePoint.HasValue ? freePoint.Value.X + "," + freePoint.Value.Y : "",
                petDipSize.ToString(CultureInfo.InvariantCulture),
                quietMode ? "1" : "0",
                affection.ToString(CultureInfo.InvariantCulture)
            });
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private void VerifyWindow()
    {
        follow = true;
        peek = 0;
        anchorX = anchorY = 1;
        area = new Rectangle(100, 100, 1000, 700);
        Reposition();
        bool anchored = Right == area.Right - EdgeInset && Bottom == area.Bottom - EdgeInset;
        area.Offset(95, 50);
        Reposition();
        bool followed = Right == area.Right - EdgeInset && Bottom == area.Bottom - EdgeInset;
        peek = -1;
        Reposition();
        bool left = Left == area.Left && surface.Show(Handle, Location, animations.GetSync("peek-left")[0]);
        peek = 1;
        Reposition();
        bool right = Right == area.Right && surface.Show(Handle, Location, animations.GetSync("peek-right")[0]);
        bool draw = surface.Show(Handle, Location, frames[0]);
        File.WriteAllText(verification, String.Format("Layered draw: {0}; size: {1}x{2}; dpi: {3:F2}; anchor: {4}; follow move: {5}; left peek: {6}; right peek: {7}; {8}",
            draw, Width, Height, dpiScale, anchored, followed, left, right, status.Text));
        if (!(draw && anchored && followed && left && right)) Environment.ExitCode = 1;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing && !IsDisposed)
        {
            clock.Dispose();
            dragClock.Dispose();
            tray.Visible = false;
            tray.Dispose();
            bubble.Dispose();
            if (surface != null) surface.Dispose();
            animations.Dispose();
            menu.Dispose();
        }
        base.Dispose(disposing);
    }

    [DllImport("user32.dll")] private static extern uint GetDpiForWindow(IntPtr hwnd);
}

internal static class HostWindow
{
    private static int hostPid;

    internal static bool TryForegroundBounds(out Rectangle bounds)
    {
        bounds = Rectangle.Empty;
        IntPtr hwnd = GetForegroundWindow();
        NativeRect rect;
        var origin = Point.Empty;
        if (!IsPaseo(hwnd) || IsIconic(hwnd) || !GetClientRect(hwnd, out rect) || !ClientToScreen(hwnd, ref origin)) return false;
        var client = new Rectangle(origin, new Size(rect.Right, rect.Bottom));
        bounds = Rectangle.Intersect(client, Screen.FromRectangle(client).WorkingArea);
        return !bounds.IsEmpty;
    }

    private static bool IsPaseo(IntPtr hwnd)
    {
        if (hwnd == IntPtr.Zero) return false;
        int pid;
        GetWindowThreadProcessId(hwnd, out pid);
        if (pid == hostPid && hostPid != 0) return true;
        try
        {
            using (var process = Process.GetProcessById(pid))
            {
                if (!process.ProcessName.Equals("Paseo", StringComparison.OrdinalIgnoreCase)) return false;
                hostPid = pid;
                return true;
            }
        }
        catch (ArgumentException) { return false; }
        catch (InvalidOperationException) { return false; }
    }

    internal static void Open()
    {
        foreach (var process in Process.GetProcessesByName("Paseo"))
        {
            using (process)
            {
                var hwnd = process.MainWindowHandle;
                if (hwnd == IntPtr.Zero) continue;
                if (IsIconic(hwnd)) ShowWindowAsync(hwnd, 9);
                if (SetForegroundWindow(hwnd)) return;
            }
        }
        var app = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Paseo", "Paseo.exe");
        if (File.Exists(app)) Process.Start(app);
    }

    internal static bool LeftButtonDown() { return (GetAsyncKeyState(SystemInformation.MouseButtonsSwapped ? 2 : 1) & 0x8000) != 0; }

    internal static bool IdleForFiveMinutes()
    {
        var input = new LastInput { Size = (uint)Marshal.SizeOf(typeof(LastInput)) };
        return GetLastInputInfo(ref input) && unchecked((uint)Environment.TickCount - input.Ticks) >= 300000;
    }

    [StructLayout(LayoutKind.Sequential)] private struct NativeRect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] private struct LastInput { public uint Size, Ticks; }
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool GetClientRect(IntPtr window, out NativeRect rect);
    [DllImport("user32.dll")] private static extern bool ClientToScreen(IntPtr window, ref Point point);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] private static extern bool GetLastInputInfo(ref LastInput input);
}
