import AppKit
import WebKit

let appName = "AI 玩意儿"
let home = URL(string: "http://127.0.0.1:18787/brief")!

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKDownloadDelegate {
    private var window: NSWindow!
    private var view: WKWebView!
    private let backend = Process()
    private let token = UUID().uuidString
    private var quitting = false
    private var ready = false
    private let output = Pipe()
    private var pendingEdition: Int?
    private lazy var morning = MorningMenu(token: token) { [weak self] index in
        self?.present(edition: index)
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMenu()
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1400, height: 900)
        let rect = NSRect(x: 0, y: 0, width: min(1360, screen.width - 56), height: min(970, screen.height - 48))
        window = NSWindow(contentRect: rect, styleMask: [.titled, .resizable, .miniaturizable, .closable],
                          backing: .buffered, defer: false)
        window.title = appName
        window.minSize = NSSize(width: 740, height: 530)
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("BriefWindow")
        let configuration = WKWebViewConfiguration()
        morning.configure(configuration)
        view = WKWebView(frame: rect, configuration: configuration)
        view.navigationDelegate = self
        window.contentView = view
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        view.loadHTMLString("""
        <!doctype html><meta charset=utf-8><style>
        body{margin:0;display:grid;place-content:center;height:100vh;text-align:center;
        background:linear-gradient(128deg,#fff1bd,#ffd3de,#c3efff);font:16px -apple-system;color:#302935}
        strong{font-size:35px}p{color:#51445f}</style><strong>✳ AI 玩意儿</strong><p>正在打开你的工作台…</p>
        """, baseURL: nil)
        do { try launch() } catch { fail(error.localizedDescription) }
    }

    private func launch() throws {
        let fm = FileManager.default
        let folder = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                appropriateFor: nil, create: true).appendingPathComponent("AIWanier")
        try fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        backend.executableURL = Bundle.main.resourceURL!.appendingPathComponent("BriefService/BriefService")
        backend.currentDirectoryURL = folder
        backend.environment = ["BRIEF_LAUNCH_TOKEN": token, "HOME": NSHomeDirectory(),
                               "PATH": "/usr/bin:/bin", "LANG": "en_US.UTF-8", "TMPDIR": NSTemporaryDirectory()]
        backend.standardOutput = output
        let log = folder.appendingPathComponent("service.log")
        try Data().write(to: log)
        backend.standardError = try FileHandle(forWritingTo: log)
        backend.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, !self.quitting else { return }
                self.fail("本地服务已停止。请检查端口 18787 是否被占用，详情见 " + log.path)
            }
        }
        try backend.run()
        DispatchQueue.global().async { [weak self] in
            guard let self = self else { return }
            let handle = self.output.fileHandleForReading
            var buffer = Data()
            while true {
                let data = handle.availableData
                if data.isEmpty { break }
                buffer.append(data)
                if buffer.range(of: Data("BRIEF_READY\n".utf8)) != nil {
                    DispatchQueue.main.async { self.openHome() }
                    break
                }
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 50) { [weak self] in
            if let self = self, !self.ready { self.fail("启动超时，请退出后重新打开。") }
        }
    }

    private func openHome() {
        guard !quitting && backend.isRunning else { return }
        ready = true
        morning.start()
        var request = URLRequest(url: home)
        request.setValue(token, forHTTPHeaderField: "X-Brief-Launch")
        view.load(request)
    }

    private func fail(_ text: String) {
        if quitting { return }
        quitting = true
        let error = NSAlert()
        error.messageText = "无法打开" + appName
        error.informativeText = text
        error.runModal()
        NSApp.terminate(nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload && url.scheme == "blob" { decisionHandler(.download); return }
        if url.absoluteString == "about:blank" ||
            (url.scheme == home.scheme && url.host == home.host && url.port == home.port) {
            decisionHandler(.allow)
        } else {
            if ["https", "http"].contains(url.scheme), action.navigationType == .linkActivated {
                NSWorkspace.shared.open(url)
            }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.url : nil) }
    }

    private func setupMenu() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            let menu = NSMenu(title: title)
            bar.addItem(item)
            item.submenu = menu
            return menu
        }
        let main = menu(appName)
        main.addItem(withTitle: "隐藏" + appName, action: #selector(NSApp.hide(_:)), keyEquivalent: "h")
        main.addItem(withTitle: "退出" + appName, action: #selector(NSApp.terminate(_:)), keyEquivalent: "q")
        let edit = menu("编辑")
        for (label, action, key) in [("撤销","undo:","z"),("剪切","cut:","x"),("复制","copy:","c"),
                                      ("粘贴","paste:","v"),("全选","selectAll:","a")] {
            edit.addItem(withTitle: label, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        let nav = menu("工作台")
        for (i, label) in ["今日简报","全部资讯","稍后阅读","知识卡","搜索资讯","刷新简报"].enumerated() {
            let key = ["1","2","3","4","f","r"][i]
            let item = nav.addItem(withTitle: label, action: #selector(navigate(_:)), keyEquivalent: key)
            item.tag = i
            item.target = self
        }
        let windows = menu("窗口")
        windows.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "关闭", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
    }

    @objc private func navigate(_ sender: NSMenuItem) {
        guard ready else { return }
        if view.url?.path != "/brief" { openHome(); return }
        let selector = sender.tag < 4 ? "#nav button:nth-child(\(sender.tag + 1))" : sender.tag == 4 ? "#find" : "#refresh"
        view.evaluateJavaScript("if(!document.querySelector('dialog[open]'))document.querySelector('\(selector)')?.click()")
    }

    private func present(edition: Int? = nil) {
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        guard let index = edition, ready else { return }
        if view.url?.path == home.path {
            view.evaluateJavaScript("window.openMorning?.(\(index))")
        } else {
            pendingEdition = index
            openHome()
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if let index = pendingEdition, webView.url?.path == home.path {
            pendingEdition = nil
            webView.evaluateJavaScript("window.openMorning?.(\(index))")
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        present()
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
    func applicationWillTerminate(_ notification: Notification) {
        quitting = true
        if backend.isRunning { backend.terminate() }
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
