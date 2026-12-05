using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

internal static class Program
{
    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr value);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    private static void EnableHighDpi()
    {
        try
        {
            // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = (HANDLE)-4
            if (!SetProcessDpiAwarenessContext(new IntPtr(-4)))
                SetProcessDPIAware();
        }
        catch
        {
            try { SetProcessDPIAware(); } catch { }
        }
    }

    [STAThread]
    private static void Main(string[] args)
    {
        EnableHighDpi();

        if (args.Length == 2 && args[0] == "--check")
        {
            try
            {
                using (var frames = new Animations())
                    File.WriteAllLines(args[1], frames.Describe().Concat(new[] { "Paseo: " + PaseoState.Read().Label }));
            }
            catch (Exception error)
            {
                File.WriteAllText(args[1], error.ToString());
                Environment.ExitCode = 1;
            }
            return;
        }
        if (args.Length == 2 && args[0] == "--verify-window")
        {
            Application.EnableVisualStyles();
            using (var pet = new PetWindow(args[1])) Application.Run(pet);
            return;
        }
        bool first;
        using (var mutex = new Mutex(true, "Local\\PaseoWhaleDesktopPet", out first))
        {
            if (!first) return;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var pet = new PetWindow())
                Application.Run(pet);
        }
    }
}

internal sealed class FrameData
{
    internal readonly int Width, Height;
    internal readonly byte[] Pixels; // Pre-scaled, alpha-cleaned premultiplied BGRA
    internal FrameData(int w, int h, byte[] pixels) { Width = w; Height = h; Pixels = pixels; }
}

internal sealed class Animations : IDisposable
{
    private readonly string zipPath;
    private readonly HashSet<string> available = new HashSet<string>(StringComparer.Ordinal);
    private readonly object cacheLock = new object();
    private readonly Dictionary<string, FrameData[]> loaded = new Dictionary<string, FrameData[]>();
    private readonly LinkedList<string> recent = new LinkedList<string>();
    private readonly HashSet<string> inflight = new HashSet<string>();
    private int targetSize = 200;
    private bool disposed;

    internal readonly List<string> IdlePool = new List<string>();
    internal readonly List<string> WorkPool = new List<string>();

    internal Animations()
    {
        zipPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "Animations.zip");
        using (var stream = File.OpenRead(zipPath))
        using (var archive = new ZipArchive(stream, ZipArchiveMode.Read))
        {
            foreach (var entry in archive.Entries)
            {
                var norm = entry.FullName.Replace('\\', '/');
                int slash = norm.IndexOf('/');
                if (slash > 0 && norm.EndsWith(".png", StringComparison.Ordinal))
                    available.Add(norm.Substring(0, slash));
            }
            var manifest = archive.GetEntry("manifest.tsv");
            if (manifest != null)
                using (var reader = new StreamReader(manifest.Open(), Encoding.UTF8))
                {
                    string line;
                    while ((line = reader.ReadLine()) != null)
                    {
                        var f = line.Split('\t');
                        if (f.Length < 2) continue;
                        if (f[1] == "idle" && f[0] != "idle") IdlePool.Add(f[0]);
                        if (f[1] == "work" && f[0] != "start" && f[0] != "late" && f[0] != "caught") WorkPool.Add(f[0]);
                    }
                }
        }
        if (WorkPool.Count == 0) WorkPool.AddRange(new[] { "working", "thinking", "slacking" });
    }

    internal void SetTargetSize(int size)
    {
        int clamped = Math.Max(64, size);
        lock (cacheLock)
        {
            if (targetSize == clamped) return;
            targetSize = clamped;
            loaded.Clear();
            recent.Clear();
        }
    }

    internal bool Has(string animation) { return available.Contains(animation); }

    /// <summary>Synchronous load (used only for startup idle / --check / --verify-window).</summary>
    internal FrameData[] GetSync(string animation)
    {
        int size;
        lock (cacheLock)
        {
            size = targetSize;
            FrameData[] cached;
            if (loaded.TryGetValue(animation, out cached))
            {
                TouchLocked(animation);
                return cached;
            }
        }
        var frames = DecodeClip(animation, size);
        if (frames.Length == 0)
        {
            if (animation != "idle") return GetSync("idle");
            throw new InvalidDataException("Missing animation " + animation);
        }
        Store(animation, size, frames);
        return frames;
    }

    /// <summary>Non-blocking cache lookup. If not cached yet, decodes on a background thread and invokes onReady.</summary>
    internal FrameData[] TryGetOrLoadAsync(string animation, Action<string, FrameData[]> onReady)
    {
        int size;
        string key;
        lock (cacheLock)
        {
            size = targetSize;
            FrameData[] cached;
            if (loaded.TryGetValue(animation, out cached))
            {
                TouchLocked(animation);
                return cached;
            }
            key = animation + "@" + size;
            if (inflight.Contains(key)) return null;
            inflight.Add(key);
        }

        ThreadPool.QueueUserWorkItem(_ =>
        {
            try
            {
                if (disposed) return;
                var frames = DecodeClip(animation, size);
                if (frames.Length > 0 && !disposed)
                {
                    Store(animation, size, frames);
                    if (onReady != null) onReady(animation, frames);
                }
            }
            catch { }
            finally
            {
                lock (cacheLock) { inflight.Remove(key); }
            }
        });
        return null;
    }

    internal void PrewarmAsync(params string[] names)
    {
        int size;
        lock (cacheLock) { size = targetSize; }
        ThreadPool.QueueUserWorkItem(_ =>
        {
            foreach (var name in names)
            {
                if (disposed) return;
                if (!Has(name)) continue;
                bool skip;
                lock (cacheLock) { skip = targetSize != size || loaded.ContainsKey(name); }
                if (skip) continue;
                try
                {
                    var frames = DecodeClip(name, size);
                    if (frames.Length > 0 && !disposed) Store(name, size, frames);
                }
                catch { }
            }
        });
    }

    private void TouchLocked(string animation)
    {
        recent.Remove(animation);
        recent.AddFirst(animation);
    }

    private void Store(string animation, int size, FrameData[] frames)
    {
        lock (cacheLock)
        {
            if (disposed || targetSize != size) return;
            loaded[animation] = frames;
            TouchLocked(animation);
            while (recent.Count > 10)
            {
                var oldest = recent.Last.Value;
                if (oldest == "idle")
                {
                    recent.RemoveLast();
                    recent.AddFirst(oldest);
                    break;
                }
                loaded.Remove(oldest);
                recent.RemoveLast();
            }
        }
    }

    private FrameData[] DecodeClip(string animation, int size)
    {
        var prefix = animation + "/";
        var result = new List<FrameData>();
        using (var stream = new FileStream(zipPath, FileMode.Open, FileAccess.Read, FileShare.Read))
        using (var archive = new ZipArchive(stream, ZipArchiveMode.Read))
        {
            var entries = archive.Entries
                .Where(e => e.FullName.Replace('\\', '/').StartsWith(prefix, StringComparison.Ordinal)
                    && e.FullName.EndsWith(".png", StringComparison.Ordinal))
                .OrderBy(e => e.FullName, StringComparer.Ordinal)
                .ToList();

            if (entries.Count == 0) return new FrameData[0];

            using (var canvas = new Bitmap(size, size, PixelFormat.Format32bppPArgb))
            using (var g = Graphics.FromImage(canvas))
            using (var attrs = new ImageAttributes())
            {
                g.CompositingMode = CompositingMode.SourceCopy;
                g.CompositingQuality = CompositingQuality.HighQuality;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.SmoothingMode = SmoothingMode.HighQuality;
                attrs.SetWrapMode(WrapMode.TileFlipXY);

                var destRect = new Rectangle(0, 0, size, size);
                var byteLen = size * size * 4;

                foreach (var entry in entries)
                {
                    using (var data = entry.Open())
                    using (var buffer = new MemoryStream())
                    {
                        data.CopyTo(buffer);
                        buffer.Position = 0;
                        using (var source = new Bitmap(buffer))
                        {
                            g.DrawImage(source, destRect, 0, 0, source.Width, source.Height, GraphicsUnit.Pixel, attrs);
                            var pixels = new byte[byteLen];
                            var bits = canvas.LockBits(destRect, ImageLockMode.ReadOnly, PixelFormat.Format32bppPArgb);
                            try { Marshal.Copy(bits.Scan0, pixels, 0, byteLen); }
                            finally { canvas.UnlockBits(bits); }

                            // Clean faint VP9 alpha dust once during decode so render loop does zero pixel work.
                            for (int i = 3; i < byteLen; i += 4)
                                if (pixels[i] <= 4) pixels[i - 3] = pixels[i - 2] = pixels[i - 1] = pixels[i] = 0;

                            result.Add(new FrameData(size, size, pixels));
                        }
                    }
                }
            }
        }
        return result.ToArray();
    }

    internal IEnumerable<string> Describe()
    {
        foreach (var name in available.OrderBy(x => x, StringComparer.Ordinal))
        {
            var frames = DecodeClip(name, 360);
            var f = frames[0];
            int topCenterAlpha = f.Pixels[(f.Width / 2) * 4 + 3];
            int botCenterAlpha = f.Pixels[((f.Height - 1) * f.Width + f.Width / 2) * 4 + 3];
            if (topCenterAlpha > 4 && botCenterAlpha > 4)
                throw new InvalidDataException("Alpha channel missing for " + name);
            yield return String.Format("{0}: {1} frames, {2}×{3}, alpha verified", name, frames.Length, f.Width, f.Height);
        }
    }

    public void Dispose()
    {
        disposed = true;
        lock (cacheLock)
        {
            loaded.Clear();
            recent.Clear();
        }
    }
}

internal sealed class PaseoState
{
    private static readonly string Home = Environment.GetEnvironmentVariable("PASEO_HOME")
        ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".paseo");
    private static readonly string StateFile = Path.Combine(Home, "whale-pet", "state.json");
    private static readonly System.Web.Script.Serialization.JavaScriptSerializer Json = new System.Web.Script.Serialization.JavaScriptSerializer();
    internal string Motion = "idle", Label = "Paseo · 待机", Run = "", Title = "", Error = "";
    internal TimeSpan? Elapsed;
    internal int Running;

    internal static PaseoState Read()
    {
        var state = new PaseoState();
        try
        {
            if (!File.Exists(StateFile)) { state.Label = "Paseo 未连接（未装 whale-pet-bridge）"; return state; }
            string text;
            using (var fs = new FileStream(StateFile, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (var reader = new StreamReader(fs, Encoding.UTF8)) text = reader.ReadToEnd();
            var root = Json.DeserializeObject(text) as Dictionary<string, object>;
            if (root == null) throw new IOException();
            DateTimeOffset beat;
            if (!DateTimeOffset.TryParse(Str(root, "heartbeat"), CultureInfo.InvariantCulture, DateTimeStyles.None, out beat)
                || DateTimeOffset.UtcNow - beat > TimeSpan.FromSeconds(30))
            {
                state.Label = "Paseo 后台未运行";
                return state;
            }
            var agents = (root.ContainsKey("agents") ? root["agents"] as object[] : null) ?? new object[0];
            state.Running = agents.Length;
            Dictionary<string, object> first = null;
            DateTimeOffset earliest = DateTimeOffset.MaxValue;
            bool waiting = false;
            foreach (var item in agents)
            {
                var a = item as Dictionary<string, object>;
                if (a == null) continue;
                if (Num(a, "waiting") > 0) { waiting = true; if (first == null || Num(first, "waiting") == 0) first = a; }
                DateTimeOffset started;
                if (DateTimeOffset.TryParse(Str(a, "startedAt"), CultureInfo.InvariantCulture, DateTimeStyles.None, out started) && started < earliest)
                {
                    earliest = started;
                    if (!waiting) first = a;
                }
            }
            if (waiting)
            {
                state.Motion = "waiting";
                state.Title = Str(first, "title");
                state.Label = "Paseo · 等待确认" + Suffix(state.Title);
                return state;
            }
            if (agents.Length > 0)
            {
                state.Motion = "working";
                state.Run = Str(first, "id") + "@" + Str(first, "startedAt");
                state.Title = Str(first, "title");
                if (earliest != DateTimeOffset.MaxValue) state.Elapsed = DateTimeOffset.UtcNow - earliest;
                state.Label = "Paseo · 工作中" + (agents.Length > 1 ? "（" + agents.Length + " 个）" : "") + Suffix(state.Title);
                return state;
            }
            var last = root.ContainsKey("last") ? root["last"] as Dictionary<string, object> : null;
            DateTimeOffset finished;
            if (last != null && DateTimeOffset.TryParse(Str(last, "finishedAt"), CultureInfo.InvariantCulture, DateTimeStyles.None, out finished)
                && DateTimeOffset.UtcNow - finished < TimeSpan.FromSeconds(15))
            {
                DateTimeOffset started;
                state.Run = Str(last, "id") + "@" + Str(last, "finishedAt");
                state.Title = Str(last, "title");
                state.Error = Str(last, "error");
                if (DateTimeOffset.TryParse(Str(last, "startedAt"), CultureInfo.InvariantCulture, DateTimeStyles.None, out started) && finished >= started)
                    state.Elapsed = finished - started;
                bool failed = Str(last, "outcome") == "failed";
                state.Motion = failed ? "error" : "done";
                state.Label = (failed ? "Paseo · 任务失败" : "Paseo · 任务完成") + Suffix(state.Title);
            }
        }
        catch (Exception) { state.Label = "Paseo · 状态暂不可读"; }
        return state;
    }

    private static string Suffix(string title) { return String.IsNullOrEmpty(title) ? "" : " · " + (title.Length > 24 ? title.Substring(0, 24) + "…" : title); }
    private static string Str(Dictionary<string, object> d, string key) { object v; return d != null && d.TryGetValue(key, out v) && v != null ? Convert.ToString(v, CultureInfo.InvariantCulture) : ""; }
    private static int Num(Dictionary<string, object> d, string key) { object v; int n; return d != null && d.TryGetValue(key, out v) && v != null && Int32.TryParse(Convert.ToString(v, CultureInfo.InvariantCulture), out n) ? n : 0; }
}

/// <summary>
/// Ultra-fast layered surface: receives pre-scaled premultiplied BGRA byte[] frames,
/// doing a single Marshal.Copy + UpdateLayeredWindow (~0.15ms per frame, zero GDI scaling on UI thread).
/// </summary>
internal sealed class Surface : IDisposable
{
    private IntPtr dc, dib, pixelsPtr, previous;
    private Size size;
    private byte[] flipScratch;
    private FrameData lastFrame;
    private bool lastMirrored;

    internal Surface(Size size) { Allocate(size); }

    internal void Resize(Size newSize)
    {
        if (newSize == size) return;
        ReleaseGdi();
        Allocate(newSize);
    }

    private void Allocate(Size targetSize)
    {
        size = new Size(Math.Max(64, targetSize.Width), Math.Max(64, targetSize.Height));
        flipScratch = new byte[size.Width * size.Height * 4];
        dc = CreateCompatibleDC(IntPtr.Zero);
        var info = new BitmapInfo { HeaderSize = 40, Width = size.Width, Height = -size.Height, Planes = 1, Bits = 32 };
        dib = CreateDIBSection(dc, ref info, 0, out pixelsPtr, IntPtr.Zero, 0);
        previous = SelectObject(dc, dib);
        lastFrame = null;
    }

    internal bool Show(IntPtr window, Point position, FrameData frame, bool mirrored = false)
    {
        if (frame == null) return false;
        if (frame.Width != size.Width || frame.Height != size.Height)
        {
            Resize(new Size(frame.Width, frame.Height));
        }

        if (lastFrame != frame || lastMirrored != mirrored)
        {
            if (!mirrored)
            {
                Marshal.Copy(frame.Pixels, 0, pixelsPtr, frame.Pixels.Length);
            }
            else
            {
                int w = size.Width;
                int h = size.Height;
                int stride = w * 4;
                var src = frame.Pixels;
                var dst = flipScratch;
                for (int y = 0; y < h; y++)
                {
                    int row = y * stride;
                    for (int x = 0; x < w; x++)
                    {
                        int si = row + x * 4;
                        int di = row + (w - 1 - x) * 4;
                        dst[di] = src[si];
                        dst[di + 1] = src[si + 1];
                        dst[di + 2] = src[si + 2];
                        dst[di + 3] = src[si + 3];
                    }
                }
                Marshal.Copy(dst, 0, pixelsPtr, dst.Length);
            }
            lastFrame = frame;
            lastMirrored = mirrored;
        }
        var source = Point.Empty;
        var dimensions = size;
        var blend = new Blend { Alpha = 255, Format = 1 };
        return UpdateLayeredWindow(window, IntPtr.Zero, ref position, ref dimensions, dc, ref source, 0, ref blend, 2);
    }

    private void ReleaseGdi()
    {
        if (dc != IntPtr.Zero)
        {
            SelectObject(dc, previous);
            DeleteObject(dib);
            DeleteDC(dc);
            dc = IntPtr.Zero;
            dib = IntPtr.Zero;
        }
    }

    public void Dispose() { ReleaseGdi(); }

    [StructLayout(LayoutKind.Sequential)] private struct BitmapInfo
    {
        internal int HeaderSize, Width, Height;
        internal short Planes, Bits;
        internal int Compression, ImageSize, XResolution, YResolution, ColorCount, ImportantColors;
    }
    [StructLayout(LayoutKind.Sequential, Pack = 1)] private struct Blend { internal byte Operation, Flags, Alpha, Format; }
    [DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleDC(IntPtr source);
    [DllImport("gdi32.dll")] private static extern IntPtr CreateDIBSection(IntPtr dc, ref BitmapInfo info, uint usage, out IntPtr bits, IntPtr section, uint offset);
    [DllImport("gdi32.dll")] private static extern IntPtr SelectObject(IntPtr dc, IntPtr obj);
    [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr obj);
    [DllImport("gdi32.dll")] private static extern bool DeleteDC(IntPtr dc);
    [DllImport("user32.dll")] private static extern bool UpdateLayeredWindow(IntPtr window, IntPtr target, ref Point position, ref Size size, IntPtr source, ref Point sourcePoint, int colorKey, ref Blend blend, int flags);
}

/// <summary>
/// Custom per-pixel-alpha rounded speech bubble anchored tightly to the whale-girl's visible head
/// (accounting for the ~16.5% transparent top margin of the 360x360 sprite canvas) with a pointer tail
/// and smooth real-time follow during drag/walk.
/// </summary>
internal sealed class SpeechBubbleForm : Form
{
    private const double HeadTopRatio = 0.165;
    private readonly System.Windows.Forms.Timer hideTimer = new System.Windows.Forms.Timer();
    private Size currentSize;
    private float lastScale = 1.0f;

    internal SpeechBubbleForm()
    {
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        ShowInTaskbar = false;
        TopMost = true;
        AutoScaleMode = AutoScaleMode.None;
        hideTimer.Tick += (s, e) => { hideTimer.Stop(); Hide(); };
    }

    protected override bool ShowWithoutActivation { get { return true; } }

    protected override CreateParams CreateParams
    {
        get
        {
            var p = base.CreateParams;
            // WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT
            p.ExStyle |= 0x00080000 | 0x00000080 | 0x08000000 | 0x00000020;
            return p;
        }
    }

    internal void ShowMessage(string title, string message, Rectangle petBounds, int peek, float dpiScale, int durationMs = 4200)
    {
        float scale = Math.Max(1.0f, dpiScale);
        lastScale = scale;
        int padX = (int)Math.Round(12 * scale);
        int padY = (int)Math.Round(8 * scale);
        int maxTextWidth = (int)Math.Round(225 * scale);
        int radius = (int)Math.Round(11 * scale);
        int shadowPad = (int)Math.Round(5 * scale);
        int tailH = (int)Math.Round(7 * scale);
        int tailHalfW = (int)Math.Round(6 * scale);
        int gapY = (int)Math.Round(3 * scale);

        using (var titleFont = new Font("Microsoft YaHei UI", 12.5f * scale, FontStyle.Bold, GraphicsUnit.Pixel))
        using (var bodyFont = new Font("Microsoft YaHei UI", 11.5f * scale, FontStyle.Regular, GraphicsUnit.Pixel))
        using (var probe = new Bitmap(1, 1, PixelFormat.Format32bppPArgb))
        using (var pg = Graphics.FromImage(probe))
        {
            pg.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
            var sf = StringFormat.GenericTypographic;
            sf.FormatFlags = StringFormatFlags.MeasureTrailingSpaces;

            SizeF titleSz = String.IsNullOrEmpty(title)
                ? SizeF.Empty
                : pg.MeasureString(title, titleFont, maxTextWidth, sf);
            SizeF bodySz = String.IsNullOrEmpty(message)
                ? SizeF.Empty
                : pg.MeasureString(message, bodyFont, maxTextWidth, sf);

            int contentW = (int)Math.Ceiling(Math.Max(titleSz.Width, bodySz.Width));
            int contentH = (int)Math.Ceiling(titleSz.Height + (bodySz.Height > 0 && titleSz.Height > 0 ? gapY : 0) + bodySz.Height);
            int cardW = Math.Max((int)(88 * scale), contentW + padX * 2);
            int cardH = Math.Max((int)(32 * scale), contentH + padY * 2);
            int bmpW = cardW + shadowPad * 2;
            int bmpH = cardH + shadowPad * 2 + tailH;

            var pos = ComputePosition(new Size(bmpW, bmpH), petBounds, peek, scale);
            bool belowPet = pos.Y > petBounds.Top + (int)(petBounds.Height * 0.5);

            // Compute pointer horizontal tip aligned with her visible center.
            int headCenterX = ComputeHeadCenterX(petBounds, peek);
            int tipX = Math.Max(shadowPad + radius + tailHalfW, Math.Min(bmpW - shadowPad - radius - tailHalfW, headCenterX - pos.X));

            using (var bmp = new Bitmap(bmpW, bmpH, PixelFormat.Format32bppPArgb))
            {
                using (var g = Graphics.FromImage(bmp))
                {
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
                    g.Clear(Color.Transparent);

                    var cardRect = new Rectangle(shadowPad, belowPet ? shadowPad + tailH : shadowPad, cardW, cardH);

                    using (var path = BubblePath(cardRect, radius, tipX, tailHalfW, tailH, belowPet))
                    {
                        // Soft ambient shadow
                        for (int s = 3; s >= 1; s--)
                        {
                            using (var sm = new Matrix())
                            {
                                sm.Translate(0, Math.Max(1, s * 0.6f));
                                using (var sp = (GraphicsPath)path.Clone())
                                {
                                    sp.Transform(sm);
                                    using (var pen = new Pen(Color.FromArgb(20 - s * 4, 0, 0, 0), s * 2f))
                                    {
                                        pen.LineJoin = LineJoin.Round;
                                        g.DrawPath(pen, sp);
                                    }
                                }
                            }
                        }

                        using (var fill = new SolidBrush(Color.FromArgb(240, 28, 30, 38)))
                        using (var border = new Pen(Color.FromArgb(95, 255, 255, 255), Math.Max(1f, 0.9f * scale)))
                        {
                            border.LineJoin = LineJoin.Round;
                            g.FillPath(fill, path);
                            g.DrawPath(border, path);
                        }
                    }

                    float ty = cardRect.Top + padY;
                    if (!String.IsNullOrEmpty(title))
                    {
                        using (var tb = new SolidBrush(Color.FromArgb(255, 248, 250, 252)))
                            g.DrawString(title, titleFont, tb, new RectangleF(cardRect.Left + padX, ty, maxTextWidth, titleSz.Height + 4), sf);
                        ty += titleSz.Height + gapY;
                    }
                    if (!String.IsNullOrEmpty(message))
                    {
                        using (var bb = new SolidBrush(Color.FromArgb(235, 212, 220, 232)))
                            g.DrawString(message, bodyFont, bb, new RectangleF(cardRect.Left + padX, ty, maxTextWidth, bodySz.Height + 6), sf);
                    }
                }

                currentSize = new Size(bmpW, bmpH);
                Size = currentSize;
                Location = pos;
                if (!Visible) Show();
                PushLayered(bmp, pos);
            }
        }

        hideTimer.Stop();
        hideTimer.Interval = durationMs;
        hideTimer.Start();
    }

    internal void Follow(Rectangle petBounds, int peek)
    {
        if (!Visible || currentSize.IsEmpty) return;
        var pos = ComputePosition(currentSize, petBounds, peek, lastScale);
        if (Location != pos)
        {
            Location = pos;
            SetWindowPos(Handle, IntPtr.Zero, pos.X, pos.Y, 0, 0, 0x0001 | 0x0004 | 0x0010); // NOSIZE | NOZORDER | NOACTIVATE
        }
    }

    private static int ComputeHeadCenterX(Rectangle petBounds, int peek)
    {
        if (peek < 0) return petBounds.Left + (int)Math.Round(petBounds.Width * 0.18);
        if (peek > 0) return petBounds.Left + (int)Math.Round(petBounds.Width * 0.82);
        return petBounds.Left + petBounds.Width / 2;
    }

    private static Point ComputePosition(Size bubbleSize, Rectangle petBounds, int peek, float scale)
    {
        var work = Screen.FromRectangle(petBounds).WorkingArea;
        int headCenterX = ComputeHeadCenterX(petBounds, peek);
        int visibleHeadTop = petBounds.Top + (int)Math.Round(petBounds.Height * HeadTopRatio);
        int x = headCenterX - bubbleSize.Width / 2;
        // Sit the bubble pointer tip snugly right above her actual visible hair/head!
        int y = visibleHeadTop - bubbleSize.Height + (int)Math.Round(4 * scale);

        x = Math.Max(work.Left + 4, Math.Min(x, work.Right - bubbleSize.Width - 4));
        if (y < work.Top + 4)
        {
            int visibleFeetBottom = petBounds.Top + (int)Math.Round(petBounds.Height * 0.92);
            y = Math.Min(work.Bottom - bubbleSize.Height - 4, visibleFeetBottom - (int)Math.Round(2 * scale));
        }
        return new Point(x, y);
    }

    internal void Dismiss()
    {
        hideTimer.Stop();
        if (Visible) Hide();
    }

    private void PushLayered(Bitmap bmp, Point pos)
    {
        IntPtr screenDc = GetDC(IntPtr.Zero);
        IntPtr memDc = CreateCompatibleDC(screenDc);
        IntPtr hBitmap = IntPtr.Zero;
        IntPtr oldBitmap = IntPtr.Zero;
        try
        {
            hBitmap = bmp.GetHbitmap(Color.FromArgb(0));
            oldBitmap = SelectObject(memDc, hBitmap);
            var sz = bmp.Size;
            var src = Point.Empty;
            var blend = new Blend { Operation = 0, Flags = 0, Alpha = 255, Format = 1 };
            UpdateLayeredWindow(Handle, screenDc, ref pos, ref sz, memDc, ref src, 0, ref blend, 2);
        }
        finally
        {
            ReleaseDC(IntPtr.Zero, screenDc);
            if (hBitmap != IntPtr.Zero)
            {
                SelectObject(memDc, oldBitmap);
                DeleteObject(hBitmap);
            }
            DeleteDC(memDc);
        }
    }

    private static GraphicsPath BubblePath(Rectangle r, int radius, int tipX, int tailHalfW, int tailH, bool pointerTop)
    {
        int d = Math.Min(radius * 2, Math.Min(r.Width, r.Height));
        var path = new GraphicsPath();
        // Top-left corner
        path.AddArc(r.X, r.Y, d, d, 180, 90);
        if (pointerTop)
        {
            path.AddLine(tipX - tailHalfW, r.Y, tipX, r.Y - tailH);
            path.AddLine(tipX, r.Y - tailH, tipX + tailHalfW, r.Y);
        }
        // Top-right corner
        path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        // Bottom-right corner
        path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        if (!pointerTop)
        {
            path.AddLine(tipX + tailHalfW, r.Bottom, tipX, r.Bottom + tailH);
            path.AddLine(tipX, r.Bottom + tailH, tipX - tailHalfW, r.Bottom);
        }
        // Bottom-left corner
        path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        path.CloseFigure();
        return path;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) hideTimer.Dispose();
        base.Dispose(disposing);
    }

    [StructLayout(LayoutKind.Sequential, Pack = 1)] private struct Blend { internal byte Operation, Flags, Alpha, Format; }
    [DllImport("user32.dll")] private static extern IntPtr GetDC(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
    [DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleDC(IntPtr source);
    [DllImport("gdi32.dll")] private static extern IntPtr SelectObject(IntPtr dc, IntPtr obj);
    [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr obj);
    [DllImport("gdi32.dll")] private static extern bool DeleteDC(IntPtr dc);
    [DllImport("user32.dll")] private static extern bool UpdateLayeredWindow(IntPtr window, IntPtr target, ref Point position, ref Size size, IntPtr source, ref Point sourcePoint, int colorKey, ref Blend blend, int flags);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint flags);
}
