import SwiftUI
import WebKit

@main
struct CloudPopIslesApp: App {
    var body: some Scene {
        WindowGroup {
            GameView()
                .background(Color(red: 41.0/255, green: 27.0/255, blue: 33.0/255))
                .ignoresSafeArea(.container, edges: .all)
                .statusBarHidden()
        }
    }
}

private struct GameView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.isOpaque = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsLinkPreview = false
        context.coordinator.loadGame(in: webView)
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        private let gameURL = Bundle.main.url(forResource: "CloudPop-Isles", withExtension: "html")

        func loadGame(in webView: WKWebView) {
            guard let gameURL else {
                webView.loadHTMLString("<h2>缺少游戏资源，请重新安装口袋玩具铺。</h2>", baseURL: nil)
                return
            }
            webView.loadFileURL(gameURL, allowingReadAccessTo: gameURL)
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let url = action.request.url
            let isGame = gameURL != nil && url?.standardizedFileURL == gameURL?.standardizedFileURL
            let isErrorPage = gameURL == nil && url?.absoluteString == "about:blank"
            decisionHandler(action.targetFrame?.isMainFrame == true && (isGame || isErrorPage) ? .allow : .cancel)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            loadGame(in: webView)
        }
    }
}
