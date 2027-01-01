import AppKit
import WebKit

// A separate, short-lived page uses the same WebKit session and ranking code.
// The foreground page can be a chat or an unsaved knowledge card during a run.
final class MorningMenu: NSObject, WKScriptMessageHandler {
    private let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    private let token: String
    private let show: (Int?) -> Void
    private var generated: Date?
    private var titles: [String] = []
    private var hot: [String] = []
    private var failedSources = 0
    private var worker: WKWebView?
    private var alarm: Timer?
    private var timeout: Timer?
    private var retryAfter: Date?
    private var running = false

    init(token: String, show: @escaping (Int?) -> Void) {
        self.token = token
        self.show = show
        super.init()
        status.button?.title = " AI 玩意儿"
        status.button?.image = NSImage(systemSymbolName: "sun.max.fill", accessibilityDescription: "晨报")
        status.button?.imagePosition = .imageLeading
        status.button?.toolTip = "AI 玩意儿 · 每天 09:00 生成晨报"
        rebuild()
    }

    func configure(_ configuration: WKWebViewConfiguration) {
        configuration.userContentController.add(self, name: "wanier")
    }

    func start() {
        guard !running else { return }
        running = true
        NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(recheck),
            name: NSWorkspace.didWakeNotification, object: nil)
        for name in [NSNotification.Name.NSSystemTimeZoneDidChange, .NSSystemClockDidChange] {
            NotificationCenter.default.addObserver(self, selector: #selector(recheck), name: name, object: nil)
        }
        // Give the initial visible page a chance to create or restore today's edition.
        let now = Date()
        arm(MorningSchedule.due(now, last: nil) ? now.addingTimeInterval(100) : MorningSchedule.next(now))
        rebuild()
    }

    private func arm(_ when: Date) {
        alarm?.invalidate()
        let timer = Timer(fire: when, interval: 0, repeats: false) { [weak self] _ in self?.check() }
        RunLoop.main.add(timer, forMode: .common)
        alarm = timer
    }

    @objc private func recheck() {
        retryAfter = nil
        check()
    }

    private func check() {
        guard running, worker == nil else { return }
        let now = Date()
        if MorningSchedule.due(now, last: generated) {
            if let retryAfter = retryAfter, retryAfter > now { arm(retryAfter) }
            else { generate(force: false) }
        } else {
            arm(MorningSchedule.next(now))
        }
    }

    private func generate(force: Bool) {
        guard running, worker == nil else { return }
        alarm?.invalidate()
        let configuration = WKWebViewConfiguration()
        configure(configuration)
        if #available(macOS 14.0, *) { configuration.preferences.inactiveSchedulingPolicy = .none }
        let page = WKWebView(frame: .zero, configuration: configuration)
        worker = page
        retryAfter = nil
        var request = URLRequest(url: home.appending(queryItems: [
            URLQueryItem(name: "morning", value: force ? "force" : "due")
        ]))
        request.setValue(token, forHTTPHeaderField: "X-Brief-Launch")
        page.load(request)
        timeout = Timer.scheduledTimer(withTimeInterval: 100, repeats: false) { [weak self] _ in
            self?.failed()
        }
        rebuild()
    }

    private func finishWorker() {
        timeout?.invalidate()
        timeout = nil
        worker?.configuration.userContentController.removeScriptMessageHandler(forName: "wanier")
        worker?.stopLoading()
        worker = nil
    }

    private func failed() {
        finishWorker()
        let now = Date()
        if MorningSchedule.due(now, last: generated) {
            retryAfter = now.addingTimeInterval(600)
            arm(min(retryAfter!, MorningSchedule.next(now)))
        } else {
            retryAfter = nil
            arm(MorningSchedule.next(now))
        }
        rebuild(error: true)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.host == home.host, origin.port == home.port,
              message.frameInfo.request.url?.path == home.path,
              let info = message.body as? [String: Any] else { return }
        let fromWorker = worker != nil && message.webView === worker
        if info["type"] as? String == "failed" {
            if fromWorker || worker == nil { failed() }
            return
        }
        guard info["type"] as? String == "edition", let ms = info["created"] as? Double,
              let articles = info["headlines"] as? [String], let topics = info["hot"] as? [String] else { return }
        generated = Date(timeIntervalSince1970: ms / 1000)
        titles = Array(articles.prefix(5))
        hot = Array(topics.prefix(3))
        failedSources = info["failed"] as? Int ?? 0
        if fromWorker { finishWorker() }
        if !MorningSchedule.due(Date(), last: generated) {
            retryAfter = nil
            arm(MorningSchedule.next(Date()))
        }
        rebuild()
    }

    private func rebuild(error: Bool = false) {
        let menu = NSMenu()
        menu.autoenablesItems = false
        @discardableResult
        func item(_ title: String, _ selector: Selector? = nil) -> NSMenuItem {
            let entry = menu.addItem(withTitle: title, action: selector, keyEquivalent: "")
            entry.target = self
            entry.isEnabled = selector != nil
            return entry
        }
        item("打开 AI 玩意儿", #selector(openWindow))
        item("每天 09:00 · 本机时间")
        if worker != nil { item("正在生成晨报…") }
        else if error { item(retryAfter == nil ? "本次生成失败" : "暂时无法生成，10 分钟后重试") }
        if let time = generated {
            menu.addItem(.separator())
            let label = Calendar.current.isDateInToday(time) ? "今日晨报" : "上期晨报"
            let formatter = DateFormatter()
            formatter.dateFormat = "M月d日 HH:mm"
            item(label + " · " + formatter.string(from: time), #selector(openEdition))
            if failedSources > 0 { item("\(failedSources) 个来源未读取") }
            for (index, headline) in titles.enumerated() {
                let clean = headline.components(separatedBy: .newlines).joined(separator: " ")
                let title = String(clean.prefix(34)) + (clean.count > 34 ? "…" : "")
                let article = item("  \(index + 1)   " + title, #selector(readArticle(_:)))
                article.tag = index
                article.toolTip = clean
            }
            if !hot.isEmpty {
                item("热点 · 近 7 天提及渠道")
                item(hot.joined(separator: "   ·   "), #selector(openEdition))
            }
        } else if worker == nil && !error {
            item(running ? "等待今日晨报" : "正在启动…")
        }
        menu.addItem(.separator())
        item("立即生成晨报", #selector(manual)).isEnabled = running && worker == nil
        item("退出 AI 玩意儿", #selector(quit))
        status.menu = menu
    }

    @objc private func openWindow() { show(nil) }
    @objc private func openEdition() { show(-1) }
    @objc private func readArticle(_ sender: NSMenuItem) { show(sender.tag) }
    @objc private func manual() { generate(force: true) }
    @objc private func quit() { NSApp.terminate(nil) }
}
