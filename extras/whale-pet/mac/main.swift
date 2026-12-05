import AppKit
import ImageIO

// MARK: - Animations

final class Animations {
    let root: URL
    var idlePool: [String] = []
    var workPool: [String] = []
    private var cache: [String: [CGImage]] = [:]
    private var recent: [String] = []
    private var inflight: Set<String> = []
    private let decodeQueue = DispatchQueue(label: "sh.paseo.whale-pet.decode", qos: .userInitiated)

    init(root: URL) {
        self.root = root
        if let text = try? String(contentsOf: root.appendingPathComponent("manifest.tsv"), encoding: .utf8) {
            for line in text.split(whereSeparator: \.isNewline) {
                let f = line.split(separator: "\t").map(String.init)
                guard f.count >= 2 else { continue }
                if f[1] == "idle" && f[0] != "idle" { idlePool.append(f[0]) }
                if f[1] == "work" && !["start", "late", "caught"].contains(f[0]) { workPool.append(f[0]) }
            }
        }
        if workPool.isEmpty { workPool = ["working", "thinking", "slacking"] }
    }

    func has(_ name: String) -> Bool {
        FileManager.default.fileExists(atPath: root.appendingPathComponent(name).path)
    }

    private func decodeFrames(_ name: String) -> [CGImage] {
        let dir = root.appendingPathComponent(name)
        let files = ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? [])
            .filter { $0.hasSuffix(".png") }.sorted()
        var frames: [CGImage] = []
        frames.reserveCapacity(files.count)
        for file in files {
            guard let src = CGImageSourceCreateWithURL(dir.appendingPathComponent(file) as CFURL, nil),
                  let img = CGImageSourceCreateImageAtIndex(src, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary)
            else { continue }
            frames.append(img)
        }
        return frames
    }

    private func store(_ name: String, _ frames: [CGImage]) {
        cache[name] = frames
        recent.removeAll { $0 == name }
        recent.insert(name, at: 0)
        while recent.count > 10, let oldest = recent.last {
            if oldest == "idle" {
                recent.removeLast()
                recent.insert("idle", at: 0)
                break
            }
            recent.removeLast()
            cache[oldest] = nil
        }
    }

    func getSync(_ name: String) -> [CGImage] {
        if let frames = cache[name] {
            recent.removeAll { $0 == name }
            recent.insert(name, at: 0)
            return frames
        }
        let frames = decodeFrames(name)
        if frames.isEmpty { return name == "idle" ? [] : getSync("idle") }
        store(name, frames)
        return frames
    }

    func getOrLoadAsync(_ name: String, onReady: @escaping (String, [CGImage]) -> Void) -> [CGImage]? {
        if let frames = cache[name] {
            recent.removeAll { $0 == name }
            recent.insert(name, at: 0)
            return frames
        }
        if inflight.contains(name) { return nil }
        inflight.insert(name)
        decodeQueue.async { [weak self] in
            guard let self else { return }
            let frames = self.decodeFrames(name)
            DispatchQueue.main.async {
                self.inflight.remove(name)
                if !frames.isEmpty {
                    self.store(name, frames)
                    onReady(name, frames)
                }
            }
        }
        return nil
    }

    func prewarm(_ names: [String]) {
        decodeQueue.async { [weak self] in
            guard let self else { return }
            for name in names {
                guard self.has(name) else { continue }
                let frames = self.decodeFrames(name)
                if !frames.isEmpty {
                    DispatchQueue.main.async {
                        if self.cache[name] == nil { self.store(name, frames) }
                    }
                }
            }
        }
    }
}

// MARK: - Paseo state (written by the whale-pet-bridge Paseo plugin)

struct PaseoState {
    var motion = "idle"
    var label = "Paseo · 待机"
    var run = ""
    var title = ""
    var error = ""
    var elapsed: TimeInterval?
    var runningCount = 0

    static let file: URL = {
        let home = ProcessInfo.processInfo.environment["PASEO_HOME"].map { URL(fileURLWithPath: $0) }
            ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".paseo")
        return home.appendingPathComponent("whale-pet/state.json")
    }()

    private static let iso: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    private static func date(_ any: Any?) -> Date? {
        guard let s = any as? String else { return nil }
        return iso.date(from: s) ?? ISO8601DateFormatter().date(from: s)
    }

    private static func suffix(_ t: String) -> String {
        t.isEmpty ? "" : " · " + (t.count > 24 ? String(t.prefix(24)) + "…" : t)
    }

    static func read() -> PaseoState {
        var s = PaseoState()
        guard let data = try? Data(contentsOf: file) else {
            s.label = "Paseo 未连接（未装 whale-pet-bridge）"
            return s
        }
        guard let root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            s.label = "Paseo · 状态暂不可读"
            return s
        }
        guard let beat = date(root["heartbeat"]), Date().timeIntervalSince(beat) < 30 else {
            s.label = "Paseo 后台未运行"
            return s
        }
        let agents = (root["agents"] as? [[String: Any]]) ?? []
        s.runningCount = agents.count
        if let w = agents.first(where: { ($0["waiting"] as? Int ?? 0) > 0 }) {
            s.motion = "waiting"
            s.title = w["title"] as? String ?? ""
            s.label = "Paseo · 等待确认" + suffix(s.title)
            return s
        }
        if !agents.isEmpty {
            let first = agents.min { (date($0["startedAt"]) ?? .distantFuture) < (date($1["startedAt"]) ?? .distantFuture) }!
            s.motion = "working"
            s.title = first["title"] as? String ?? ""
            s.run = "\(first["id"] ?? "")@\(first["startedAt"] ?? "")"
            if let st = date(first["startedAt"]) { s.elapsed = Date().timeIntervalSince(st) }
            s.label = "Paseo · 工作中" + (agents.count > 1 ? "（\(agents.count) 个）" : "") + suffix(s.title)
            return s
        }
        if let last = root["last"] as? [String: Any], let fin = date(last["finishedAt"]), Date().timeIntervalSince(fin) < 15 {
            let failed = (last["outcome"] as? String) == "failed"
            s.run = "\(last["id"] ?? "")@\(last["finishedAt"] ?? "")"
            s.title = last["title"] as? String ?? ""
            s.error = last["error"] as? String ?? ""
            if let st = date(last["startedAt"]), fin >= st { s.elapsed = fin.timeIntervalSince(st) }
            s.motion = failed ? "error" : "done"
            s.label = (failed ? "Paseo · 任务失败" : "Paseo · 任务完成") + suffix(s.title)
        }
        return s
    }
}

// MARK: - Views

final class PetView: NSView {
    var image: CGImage? { didSet { needsDisplay = true } }
    var mirrored = false
    var onMouseEvent: ((NSEvent) -> Void)?

    override var isFlipped: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        guard let image, let ctx = NSGraphicsContext.current?.cgContext else { return }
        ctx.clear(bounds)
        ctx.saveGState()
        ctx.translateBy(x: mirrored ? bounds.width : 0, y: bounds.height)
        ctx.scaleBy(x: mirrored ? -1 : 1, y: -1)
        ctx.setAllowsAntialiasing(true)
        ctx.setShouldAntialias(true)
        ctx.interpolationQuality = .high
        ctx.draw(image, in: bounds)
        ctx.restoreGState()
    }

    override func mouseDown(with event: NSEvent) { onMouseEvent?(event) }
    override func mouseDragged(with event: NSEvent) { onMouseEvent?(event) }
    override func mouseUp(with event: NSEvent) { onMouseEvent?(event) }
    override func rightMouseDown(with event: NSEvent) { onMouseEvent?(event) }
    override func scrollWheel(with event: NSEvent) { onMouseEvent?(event) }

    func alpha(at p: NSPoint) -> UInt8 {
        guard let image, bounds.width > 0, bounds.height > 0 else { return 0 }
        let x = Int(p.x / bounds.width * CGFloat(image.width))
        let y = Int((1 - p.y / bounds.height) * CGFloat(image.height))
        let px = mirrored ? image.width - 1 - x : x
        guard px >= 0, y >= 0, px < image.width, y < image.height else { return 0 }
        var a: UInt8 = 0
        guard let ctx = CGContext(data: &a, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 1,
                                  space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.alphaOnly.rawValue) else { return 0 }
        ctx.draw(image, in: CGRect(x: -px, y: -(image.height - 1 - y), width: image.width, height: image.height))
        return a
    }
}

final class Bubble: NSPanel {
    private let label = NSTextField(wrappingLabelWithString: "")
    private let titleLabel = NSTextField(labelWithString: "")
    private var hideWork: DispatchWorkItem?

    init() {
        super.init(contentRect: NSRect(x: 0, y: 0, width: 220, height: 60), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
        isOpaque = false
        backgroundColor = .clear
        level = .floating
        hasShadow = true
        ignoresMouseEvents = true
        collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary]
        let box = NSVisualEffectView()
        box.material = .popover
        box.state = .active
        box.wantsLayer = true
        box.layer?.cornerRadius = 12
        box.layer?.masksToBounds = true
        box.layer?.borderWidth = 0.75
        box.layer?.borderColor = NSColor.separatorColor.cgColor
        titleLabel.font = .boldSystemFont(ofSize: 13)
        label.font = .systemFont(ofSize: 12)
        label.preferredMaxLayoutWidth = 210
        let stack = NSStackView(views: [titleLabel, label])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 3
        stack.edgeInsets = NSEdgeInsets(top: 9, left: 12, bottom: 9, right: 12)
        stack.translatesAutoresizingMaskIntoConstraints = false
        box.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: box.leadingAnchor), stack.trailingAnchor.constraint(equalTo: box.trailingAnchor),
            stack.topAnchor.constraint(equalTo: box.topAnchor), stack.bottomAnchor.constraint(equalTo: box.bottomAnchor),
            stack.widthAnchor.constraint(lessThanOrEqualToConstant: 248),
        ])
        contentView = box
    }

    private func computeOrigin(size: NSSize, above pet: NSRect, peek: Int) -> NSPoint {
        let headCenterX: CGFloat = peek < 0 ? (pet.minX + pet.width * 0.18)
            : peek > 0 ? (pet.minX + pet.width * 0.82)
            : pet.midX
        // Character's visible head top sits ~16.5% below the top edge of the 360x360 sprite canvas.
        let visibleHeadTop = pet.maxY - pet.height * 0.165
        var origin = NSPoint(x: headCenterX - size.width / 2, y: visibleHeadTop + 4)
        if let screen = NSScreen.screens.first(where: { $0.frame.intersects(pet) }) ?? NSScreen.main {
            let v = screen.visibleFrame
            origin.x = max(v.minX + 6, min(origin.x, v.maxX - size.width - 6))
            if origin.y + size.height > v.maxY - 4 {
                let visibleFeetBottom = pet.maxY - pet.height * 0.92
                origin.y = max(v.minY + 6, visibleFeetBottom - size.height - 4)
            }
        }
        return origin
    }

    func show(title: String, message: String, above pet: NSRect, peek: Int = 0, duration: TimeInterval = 4.2) {
        titleLabel.stringValue = title
        label.stringValue = message
        label.isHidden = message.isEmpty
        contentView?.layoutSubtreeIfNeeded()
        let size = contentView?.fittingSize ?? NSSize(width: 200, height: 50)
        let origin = computeOrigin(size: size, above: pet, peek: peek)
        setFrame(NSRect(origin: origin, size: size), display: true)
        orderFrontRegardless()
        hideWork?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.orderOut(nil) }
        hideWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + duration, execute: work)
    }

    func follow(above pet: NSRect, peek: Int) {
        guard isVisible else { return }
        let origin = computeOrigin(size: frame.size, above: pet, peek: peek)
        if origin != frame.origin {
            setFrameOrigin(origin)
        }
    }
}

final class PetPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

// MARK: - Dialogue & Actions

private struct PlayAction {
    let menuTitle: String
    let anim: String
    let bubbleTitle: String
    let bubbleMsg: String
}

private let feedActions: [PlayAction] = [
    PlayAction(menuTitle: "🐟 喂一条小鱼干", anim: "feed", bubbleTitle: "小鱼干收到！", bubbleMsg: "（啊呜）小鱼干真好吃～ 心情 +1！"),
    PlayAction(menuTitle: "🧋 请喝一杯奶茶", anim: "tea", bubbleTitle: "半糖去冰！", bubbleMsg: "咕咚咕咚～ 续命成功，谢谢投喂！"),
    PlayAction(menuTitle: "🍱 吃工作盒饭", anim: "lunch", bubbleTitle: "开饭啦～", bubbleMsg: "干饭不积极，思想有问题！"),
    PlayAction(menuTitle: "🍪 投喂一点 Token", anim: "token", bubbleTitle: "偷吃 Token！", bubbleMsg: "咔嚓咔嚓… 放心只吃一点点缓存！"),
]

private let trickActions: [PlayAction] = [
    PlayAction(menuTitle: "🫧 吐个泡泡", anim: "bubble", bubbleTitle: "啵啵啵～", bubbleMsg: "吹个大泡泡送给你！"),
    PlayAction(menuTitle: "🎀 女仆行礼", anim: "curtsy", bubbleTitle: "为您效劳～", bubbleMsg: "今天也要顺利出结果哦！"),
    PlayAction(menuTitle: "🌀 转个圈圈", anim: "spin", bubbleTitle: "看我转圈！", bubbleMsg: "裙摆飘起来了没？"),
    PlayAction(menuTitle: "🎲 玩魔方", anim: "cube", bubbleTitle: "还原中…", bubbleMsg: "这步公式我想想，别催我！"),
    PlayAction(menuTitle: "🐟 举牌抗议", anim: "notfish", bubbleTitle: "抗议！！", bubbleMsg: "我不是吃白饭的大肥鱼！"),
    PlayAction(menuTitle: "🎵 哼一首歌", anim: "hum", bubbleTitle: "啦啦啦～", bubbleMsg: "键盘声真好听，像下雨。"),
    PlayAction(menuTitle: "🧹 女仆扫除", anim: "sweep", bubbleTitle: "扫地扫地～", bubbleMsg: "把桌面的 bug 都扫干净！"),
    PlayAction(menuTitle: "🎮 摸鱼打游戏", anim: "bored", bubbleTitle: "打一把！", bubbleMsg: "嘘… 就打一局，绝对不耽误干活。"),
]

private let headPatLines: [(String, String)] = [
    ("摸头～", "嘿嘿，再多摸两下嘛！"),
    ("蹭蹭～", "被夸奖的感觉真好，好感度 +1！"),
    ("呜哇～", "头发要被揉乱啦… 不过不讨厌。"),
    ("开心！", "充电完毕，随时待命！"),
]

private let pokeLines: [(String, String)] = [
    ("干嘛戳我！", "再戳我就用尾巴拍桌子啦！"),
    ("唔…", "别戳腰啦，很痒的！"),
    ("哼！", "我不是吃白饭的大肥鱼！"),
    ("哎呀～", "找我有事吗？右键可以给我点菜哦～"),
]

private let chatterLines: [(String, String, String)] = [
    ("idle", "小声嘀咕", "今天也没摸鱼，真的…"),
    ("notfish", "举牌声明", "我不是吃白饭的大肥鱼！"),
    ("look", "探头张望", "让我看看你在写什么好东西…"),
    ("stretch", "伸个懒腰", "啊——坐麻了，你也活动一下肩膀吧！"),
    ("tea", "下午茶时间", "要不要来杯奶茶？半糖去冰。"),
    ("hum", "心情不错", "键盘声真好听，像下雨。"),
    ("bubble", "灵感来啦", "刚才有个灵感泡泡飞过去了！"),
    ("tap", "敲敲桌面", "记得喝口水哦，别盯屏幕太久啦～"),
]

private let sizePresets: [(String, CGFloat)] = [
    ("小 (160)", 160),
    ("中 (200)", 200),
    ("大 (250)", 250),
    ("超大 (300)", 300),
]

// MARK: - Controller

final class Pet: NSObject, NSApplicationDelegate, NSMenuDelegate {
    var petLength: CGFloat = 200
    var size: NSSize { NSSize(width: petLength, height: petLength) }
    var panel: PetPanel!
    let view = PetView()
    let bubble = Bubble()
    var animations: Animations!
    var statusItem: NSStatusItem!
    let statusLine = NSMenuItem(title: "Paseo", action: nil, keyEquivalent: "")
    let affectionLine = NSMenuItem(title: "❤️ 好感度 Lv.1", action: nil, keyEquivalent: "")
    let peekItem = NSMenuItem(title: "收起，在边缘探头", action: #selector(togglePeek), keyEquivalent: "")
    let quietItem = NSMenuItem(title: "安静模式（关闭随机碎碎念）", action: #selector(toggleQuiet), keyEquivalent: "")
    let loginItem = NSMenuItem(title: "登录时自动启动", action: #selector(toggleLogin), keyEquivalent: "")
    var sizeItems: [NSMenuItem] = []

    var frames: [CGImage] = []
    var animation = "idle", pendingAnimation: String? = nil, mood = "idle", lastRun = "", lastLateRun = ""
    var lastState = PaseoState()
    var frame = 0, ticks = 0, peek = 0, walkDir: CGFloat = 0
    var sleeping = false, pressing = false, moved = false, quietMode = false
    var affection = 0
    var pressAt = NSPoint.zero, dragOffset = NSPoint.zero, lastHitMouse = NSPoint(x: -99999, y: -99999)
    var lastHitFrameIndex = -1
    var lastActivity = Date(), fedAt = Date.distantPast, lunchDay = ""
    var nextChatterAt = Date().addingTimeInterval(Double.random(in: 180...360))
    var recentPokes: [Date] = []

    func applicationDidFinishLaunching(_ n: Notification) {
        loadPrefs()
        let res = Bundle.main.resourceURL!.appendingPathComponent("frames")
        animations = Animations(root: res)
        frames = animations.getSync("idle")
        animations.prewarm(["react", "shy", "grumpy", "drag", "working", "feed", "peek-left", "peek-right"])

        panel = PetPanel(contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.level = .floating
        panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]
        panel.isMovable = false
        view.wantsLayer = true
        view.frame = NSRect(origin: .zero, size: size)
        view.onMouseEvent = { [weak self] e in self?.handle(e) }
        panel.contentView = view
        restorePosition()
        render()
        panel.orderFrontRegardless()

        buildMenu()
        readStatus()

        // 10 fps animation loop matching the 360x360 10fps HD sprite sheets.
        Timer.scheduledTimer(withTimeInterval: 0.10, repeats: true) { [weak self] _ in self?.advance() }.tolerance = 0.01
        // Fast ~33 Hz hit-test loop so clicks on opaque pixels never fall through.
        Timer.scheduledTimer(withTimeInterval: 0.03, repeats: true) { [weak self] _ in self?.updateHitTest() }.tolerance = 0.008
    }

    func updateHitTest() {
        if pressing { panel.ignoresMouseEvents = false; return }
        let m = NSEvent.mouseLocation
        let f = panel.frame
        guard f.contains(m) else {
            if !panel.ignoresMouseEvents { panel.ignoresMouseEvents = true }
            lastHitMouse = NSPoint(x: -99999, y: -99999)
            return
        }
        if m == lastHitMouse && lastHitFrameIndex == frame { return }
        lastHitMouse = m
        lastHitFrameIndex = frame
        let local = NSPoint(x: m.x - f.minX, y: m.y - f.minY)
        panel.ignoresMouseEvents = view.alpha(at: local) <= 6
    }

    func buildMenu() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.button?.title = "🐋"
        let menu = NSMenu()
        menu.delegate = self

        statusLine.isEnabled = false
        affectionLine.isEnabled = false
        menu.addItem(statusLine)
        menu.addItem(affectionLine)
        menu.addItem(.separator())

        let feedRoot = NSMenuItem(title: "投喂零食", action: nil, keyEquivalent: "")
        let feedSub = NSMenu()
        for (idx, act) in feedActions.enumerated() {
            let item = NSMenuItem(title: act.menuTitle, action: #selector(triggerFeed(_:)), keyEquivalent: "")
            item.tag = idx
            item.target = self
            feedSub.addItem(item)
        }
        feedRoot.submenu = feedSub
        menu.addItem(feedRoot)

        let trickRoot = NSMenuItem(title: "逗她玩（点播动作）", action: nil, keyEquivalent: "")
        let trickSub = NSMenu()
        for (idx, act) in trickActions.enumerated() {
            let item = NSMenuItem(title: act.menuTitle, action: #selector(triggerTrick(_:)), keyEquivalent: "")
            item.tag = idx
            item.target = self
            trickSub.addItem(item)
        }
        trickRoot.submenu = trickSub
        menu.addItem(trickRoot)

        let chatItem = NSMenuItem(title: "💬 聊一句", action: #selector(sayChatter), keyEquivalent: "")
        chatItem.target = self
        menu.addItem(chatItem)

        menu.addItem(.separator())

        let sizeRoot = NSMenuItem(title: "桌宠大小", action: nil, keyEquivalent: "")
        let sizeSub = NSMenu()
        sizeItems = []
        for (idx, preset) in sizePresets.enumerated() {
            let item = NSMenuItem(title: preset.0, action: #selector(selectSize(_:)), keyEquivalent: "")
            item.tag = idx
            item.target = self
            sizeSub.addItem(item)
            sizeItems.append(item)
        }
        sizeRoot.submenu = sizeSub
        menu.addItem(sizeRoot)

        quietItem.target = self
        menu.addItem(quietItem)

        menu.addItem(.separator())
        let openItem = NSMenuItem(title: "打开 / 切回 Paseo", action: #selector(openPaseo), keyEquivalent: "")
        openItem.target = self
        menu.addItem(openItem)

        peekItem.target = self
        menu.addItem(peekItem)

        let summonItem = NSMenuItem(title: "显示 / 叫出鲸鱼娘", action: #selector(summon), keyEquivalent: "")
        summonItem.target = self
        menu.addItem(summonItem)

        let resetItem = NSMenuItem(title: "恢复右下角", action: #selector(resetPosition), keyEquivalent: "")
        resetItem.target = self
        menu.addItem(resetItem)

        loginItem.target = self
        menu.addItem(loginItem)
        menu.addItem(.separator())
        menu.addItem(withTitle: "退出桌宠", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        statusItem.menu = menu
    }

    func menuWillOpen(_ menu: NSMenu) {
        let level = max(1, affection / 10 + 1)
        affectionLine.title = "❤️ 好感度 Lv.\(level) · \(affection) 点"
        peekItem.title = peek == 0 ? "收起，在边缘探头" : "叫出鲸鱼娘"
        quietItem.state = quietMode ? .on : .off
        loginItem.state = FileManager.default.fileExists(atPath: Pet.agentPlist.path) ? .on : .off
        for (idx, item) in sizeItems.enumerated() {
            item.state = abs(petLength - sizePresets[idx].1) < 1 ? .on : .off
        }
    }

    // MARK: loop

    func advance() {
        ticks += 1
        if ticks % 15 == 0 { readStatus() }
        if !quietMode && mood == "idle" && !sleeping && peek == 0 && !pressing && Date() >= nextChatterAt {
            nextChatterAt = Date().addingTimeInterval(Double.random(in: 240...480))
            if let pick = chatterLines.randomElement() {
                if animations.has(pick.0) { play(pick.0) }
                announce(pick.1, pick.2)
            }
        }
        guard peek == 0, !pressing || moved else { render(); return }
        if walkDir != 0 {
            var f = panel.frame
            let v = screenFrame(for: f)
            let nx = f.minX + 3.5 * walkDir
            if nx >= v.minX && nx + f.width <= v.maxX {
                f.origin.x = nx
                panel.setFrameOrigin(f.origin)
                bubble.follow(above: panel.frame, peek: peek)
            } else { walkDir = 0 }
        }
        frame += 1
        if frame >= frames.count { play(next()) }
        render()
    }

    func next() -> String {
        walkDir = 0
        if pressing && moved { return "drag" }
        if mood == "working" {
            if animation == "slacking" && Int.random(in: 0..<3) == 0 { return "caught" }
            return animations.workPool.randomElement()!
        }
        if mood == "waiting" { return "waiting" }
        if sleeping { return "asleep" }
        let idleSecs = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!)
        if Date().timeIntervalSince(lastActivity) > 300 && idleSecs > 300 { sleeping = true; return "doze" }
        if animation == "idle" {
            let cal = Calendar.current, now = Date(), hour = cal.component(.hour, from: now)
            let day = "\(cal.component(.year, from: now))-\(cal.ordinality(of: .day, in: .year, for: now) ?? 0)"
            if hour == 12 && lunchDay != day && animations.has("lunch") { lunchDay = day; return "lunch" }
            let c = Int.random(in: 0..<10)
            if c == 0 && (8..<10).contains(hour) && animations.has("sleepy") { return "sleepy" }
            if c == 0 && (hour >= 23 || hour < 3) && animations.has("drowsy") { return "drowsy" }
            if c == 1 {
                let f = panel.frame, v = screenFrame(for: f)
                walkDir = (f.minX - v.minX) < (v.maxX - f.maxX) ? 1 : -1
                return "walk"
            }
            if (2...5).contains(c), let pick = animations.idlePool.randomElement() { return pick }
        }
        return "idle"
    }

    func play(_ name: String) {
        pendingAnimation = name
        if name != "walk" { walkDir = 0 }
        if let cached = animations.getOrLoadAsync(name, onReady: { [weak self] loadedName, loadedFrames in
            guard let self, self.pendingAnimation == loadedName else { return }
            self.animation = loadedName
            self.frame = 0
            self.frames = loadedFrames
            self.render()
        }) {
            animation = name
            frame = 0
            frames = cached
        }
    }

    func render() {
        if peek != 0 {
            view.mirrored = false
            let peekName = peek < 0 ? "peek-left" : "peek-right"
            if let peekFrames = animations.getOrLoadAsync(peekName, onReady: { [weak self] _, _ in self?.render() }) {
                view.image = peekFrames.first
            }
            return
        }
        view.mirrored = animation == "walk" && walkDir > 0
        guard !frames.isEmpty else { return }
        view.image = frames[min(frame, frames.count - 1)]
    }

    func interrupt(_ name: String) {
        sleeping = false
        lastActivity = Date()
        if !pressing && peek == 0 { play(name) }
    }

    func addAffection(_ delta: Int) {
        affection += delta
        savePrefs()
    }

    func readStatus() {
        let s = PaseoState.read()
        lastState = s
        statusLine.title = s.label
        statusItem?.button?.toolTip = s.label
        let previous = mood
        mood = (s.motion == "working" || s.motion == "waiting") ? s.motion : "idle"
        if !s.run.isEmpty && s.run != lastRun && (s.motion == "done" || s.motion == "error") {
            lastRun = s.run
            interrupt(s.motion)
            var msg = s.title
            if let e = s.elapsed { msg += (msg.isEmpty ? "" : "\n") + "用时 " + Pet.format(e) }
            if s.motion == "error" && !s.error.isEmpty { msg += "\n" + String(s.error.prefix(60)) }
            announce(s.motion == "done" ? "任务完成啦！" : "这轮任务失败了", msg)
        } else if mood != previous && mood != "idle" {
            interrupt(mood == "working" && previous == "idle" ? "start" : mood)
            if mood == "waiting" { announce("等你确认～", (s.title.isEmpty ? "" : s.title + "\n") + "回 Paseo 看看待处理的请求。") }
        } else if mood == "working", let e = s.elapsed, e >= 300, lastLateRun != s.run {
            lastLateRun = s.run
            interrupt("late")
        } else if mood != previous && s.motion == "idle" {
            interrupt("idle")
        }
    }

    static func format(_ t: TimeInterval) -> String {
        t < 60 ? "\(max(0, Int(t))) 秒" : "\(Int(t) / 60) 分 \(Int(t) % 60) 秒"
    }

    func announce(_ title: String, _ message: String) {
        bubble.show(title: title, message: message, above: panel.frame, peek: peek)
    }

    // MARK: mouse

    func handle(_ e: NSEvent) {
        let cursor = NSEvent.mouseLocation
        switch e.type {
        case .rightMouseDown:
            if let menu = statusItem.menu {
                menuWillOpen(menu)
                NSMenu.popUpContextMenu(menu, with: e, for: view)
            }
        case .scrollWheel:
            if e.modifierFlags.contains(.command) || e.modifierFlags.contains(.control) {
                let delta: CGFloat = e.scrollingDeltaY > 0 ? 12 : -12
                applySize(max(130, min(340, petLength + delta)), notify: false)
            }
        case .leftMouseDown:
            pressing = true
            moved = false
            pressAt = cursor
            dragOffset = NSPoint(x: cursor.x - panel.frame.minX, y: cursor.y - panel.frame.minY)
            walkDir = 0
        case .leftMouseDragged:
            guard pressing else { return }
            if !moved && abs(cursor.x - pressAt.x) + abs(cursor.y - pressAt.y) < 5 { return }
            if !moved {
                moved = true
                peek = 0
                play("drag")
                announce("哇啊！", "轻点拎我嘛～ 拖到屏幕边缘可以躲猫猫哦")
            }
            panel.setFrameOrigin(clamp(NSPoint(x: cursor.x - dragOffset.x, y: cursor.y - dragOffset.y)))
            bubble.follow(above: panel.frame, peek: peek)
            render()
        case .leftMouseUp:
            if pressing { finishPress(cursor, clicks: e.clickCount) }
        default: break
        }
    }

    func finishPress(_ cursor: NSPoint, clicks: Int) {
        pressing = false
        lastActivity = Date()
        if moved {
            moved = false
            let v = screenFrame(for: panel.frame)
            if cursor.x <= v.minX + 24 {
                setPeek(-1)
                announce("躲好啦～", "点我一下我就出来！")
            } else if cursor.x >= v.maxX - 24 {
                setPeek(1)
                announce("躲好啦～", "点我一下我就出来！")
            }
            savePrefs()
            play(next())
            return
        }
        if peek != 0 {
            setPeek(0)
            play(mood == "idle" ? "react" : mood)
            announce("我回来啦！", "刚才有没有想我？")
            return
        }
        if sleeping {
            interrupt("wake")
            announce("唔… 醒啦", "揉揉眼睛，刚眯了一小会儿～")
            return
        }

        // Rapid poke Easter egg: 5 pokes within 6 seconds.
        let now = Date()
        recentPokes = recentPokes.filter { now.timeIntervalSince($0) < 6 }
        recentPokes.append(now)
        if recentPokes.count >= 5 {
            recentPokes.removeAll()
            play(animations.has("error") ? "error" : "grumpy")
            announce("别戳啦！！", "要转晕啦！快喂条小鱼干赔罪～")
            return
        }

        if clicks >= 2 {
            let pick = ["react", "curtsy", "spin"].filter { animations.has($0) }.randomElement() ?? "react"
            play(pick)
            addAffection(2)
            announce("双倍摸摸～", "好感度 +2！（当前 \(affection) 点）")
            return
        }

        if mood == "working" {
            play("interrupted")
            var detail = lastState.title.isEmpty ? "Agent 正在干活，右键可以投喂或逗我玩～" : "正在跑：\(lastState.title)"
            if let elapsed = lastState.elapsed { detail += "\n已运行 \(Pet.format(elapsed))" }
            announce("忙着呢～", detail)
            return
        }

        if mood == "waiting" {
            play("waiting")
            announce("等你确认哦！", lastState.title.isEmpty ? "回 Paseo 看看待处理的确认请求～" : lastState.title)
            return
        }

        // Region-aware single click: top 45% = head pat, bottom 55% = poke.
        let relY = (cursor.y - panel.frame.minY) / max(1, panel.frame.height)
        if relY >= 0.55 {
            play(["react", "shy"].randomElement()!)
            addAffection(1)
            let line = headPatLines.randomElement()!
            announce(line.0, line.1)
        } else {
            let pool = ["grumpy", "tail", "jump", "bubble", "notfish"].filter { animations.has($0) }
            play(pool.randomElement() ?? "grumpy")
            let line = pokeLines.randomElement()!
            announce(line.0, line.1)
        }
    }

    // MARK: position & prefs

    func screenFrame(for f: NSRect) -> NSRect {
        (NSScreen.screens.first { $0.frame.contains(NSPoint(x: f.midX, y: f.midY)) } ?? NSScreen.main!).visibleFrame
    }

    func clamp(_ p: NSPoint) -> NSPoint {
        let v = screenFrame(for: NSRect(origin: p, size: size))
        return NSPoint(x: max(v.minX, min(p.x, v.maxX - size.width)), y: max(v.minY, min(p.y, v.maxY - size.height)))
    }

    func applySize(_ nextLength: CGFloat, notify: Bool) {
        let old = panel.frame
        petLength = nextLength
        let newOrigin = clamp(NSPoint(x: old.maxX - size.width, y: old.minY))
        panel.setFrame(NSRect(origin: newOrigin, size: size), display: true)
        view.frame = NSRect(origin: .zero, size: size)
        savePrefs()
        render()
        if notify { announce("大小已调整", "当前尺寸 \(Int(petLength))px（也支持 ⌘+滚轮 微调）") }
    }

    func setPeek(_ side: Int) {
        peek = side
        var f = panel.frame
        let v = screenFrame(for: f)
        if side < 0 { f.origin.x = v.minX } else if side > 0 { f.origin.x = v.maxX - f.width }
        panel.setFrameOrigin(f.origin)
        savePrefs()
        render()
    }

    func loadPrefs() {
        let d = UserDefaults.standard
        let savedSize = d.double(forKey: "petSize")
        if savedSize >= 120 && savedSize <= 360 { petLength = CGFloat(savedSize) }
        quietMode = d.bool(forKey: "quietMode")
        affection = d.integer(forKey: "affection")
    }

    func savePrefs() {
        let d = UserDefaults.standard
        if panel != nil {
            d.set(panel.frame.minX, forKey: "x")
            d.set(panel.frame.minY, forKey: "y")
        }
        d.set(peek, forKey: "peek")
        d.set(Double(petLength), forKey: "petSize")
        d.set(quietMode, forKey: "quietMode")
        d.set(affection, forKey: "affection")
    }

    func restorePosition() {
        let d = UserDefaults.standard
        if d.object(forKey: "x") != nil {
            panel.setFrameOrigin(clamp(NSPoint(x: d.double(forKey: "x"), y: d.double(forKey: "y"))))
            peek = d.integer(forKey: "peek")
        } else {
            resetPosition()
        }
    }

    // MARK: menu actions

    @objc func triggerFeed(_ sender: NSMenuItem) {
        guard sender.tag >= 0 && sender.tag < feedActions.count else { return }
        let act = feedActions[sender.tag]
        if Date().timeIntervalSince(fedAt) < 15 {
            announce("吃饱啦～", "刚吃过呢，歇十几秒再喂吧！")
            return
        }
        fedAt = Date()
        if peek != 0 { setPeek(0) }
        addAffection(2)
        interrupt(animations.has(act.anim) ? act.anim : "feed")
        announce(act.bubbleTitle, act.bubbleMsg)
    }

    @objc func triggerTrick(_ sender: NSMenuItem) {
        guard sender.tag >= 0 && sender.tag < trickActions.count else { return }
        let act = trickActions[sender.tag]
        if peek != 0 { setPeek(0) }
        addAffection(1)
        interrupt(animations.has(act.anim) ? act.anim : "react")
        announce(act.bubbleTitle, act.bubbleMsg)
    }

    @objc func sayChatter() {
        if peek != 0 { setPeek(0) }
        guard let pick = chatterLines.randomElement() else { return }
        interrupt(animations.has(pick.0) ? pick.0 : "idle")
        announce(pick.1, pick.2)
    }

    @objc func selectSize(_ sender: NSMenuItem) {
        guard sender.tag >= 0 && sender.tag < sizePresets.count else { return }
        applySize(sizePresets[sender.tag].1, notify: true)
    }

    @objc func toggleQuiet() {
        quietMode.toggle()
        savePrefs()
        announce(quietMode ? "安静模式已开启" : "恢复碎碎念啦", quietMode ? "工作完成时还是会提醒你哦～" : "偶尔会冒出来陪你聊天！")
    }

    @objc func resetPosition() {
        let v = (NSScreen.main ?? NSScreen.screens[0]).visibleFrame
        peek = 0
        panel?.setFrameOrigin(NSPoint(x: v.maxX - size.width - 14, y: v.minY + 14))
        savePrefs()
        render()
    }

    @objc func togglePeek() {
        if peek != 0 { setPeek(0); return }
        let f = panel.frame, v = screenFrame(for: f)
        setPeek(f.midX < v.midX ? -1 : 1)
    }

    @objc func summon() {
        if peek != 0 { setPeek(0) }
        panel.orderFrontRegardless()
        interrupt("react")
        announce("到！", "鲸鱼娘随时待命～")
    }

    @objc func openPaseo() {
        let candidates = [
            NSWorkspace.shared.urlForApplication(withBundleIdentifier: "sh.paseo.desktop"),
            FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Applications/Paseo.app"),
            URL(fileURLWithPath: "/Applications/Paseo.app"),
        ].compactMap { $0 }
        if let url = candidates.first(where: { FileManager.default.fileExists(atPath: $0.path) }) {
            NSWorkspace.shared.openApplication(at: url, configuration: NSWorkspace.OpenConfiguration())
        }
    }

    static let agentPlist = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/LaunchAgents/sh.paseo.whale-pet.plist")

    @objc func toggleLogin() {
        let fm = FileManager.default
        if fm.fileExists(atPath: Pet.agentPlist.path) {
            try? fm.removeItem(at: Pet.agentPlist)
            return
        }
        let plist: [String: Any] = [
            "Label": "sh.paseo.whale-pet",
            "ProgramArguments": ["/usr/bin/open", "-g", Bundle.main.bundlePath],
            "RunAtLoad": true,
        ]
        try? fm.createDirectory(at: Pet.agentPlist.deletingLastPathComponent(), withIntermediateDirectories: true)
        (plist as NSDictionary).write(to: Pet.agentPlist, atomically: true)
    }
}

let app = NSApplication.shared
let delegate = Pet()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
