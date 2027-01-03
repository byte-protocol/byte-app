// BYTE app for iPhone: shared interface (ui/) in a WKWebView over the app's own scheme byteapp://.
// The shell serves /host/device (chip) and /host/fingerprint (Face ID / Touch ID). A BYTE node does not run on the iPhone
// yet; /core/* goes to BYTE_NODE (setting), otherwise the app shows the labeled preview.
import SwiftUI
import WebKit

@main
struct BYTEApp: App {
    var body: some Scene {
        WindowGroup {
            WebScreen().ignoresSafeArea().background(Color(red: 16/255, green: 22/255, blue: 51/255))
        }
    }
}

struct WebScreen: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        let k = WKWebViewConfiguration()
        k.setURLSchemeHandler(Schema(), forURLScheme: "byteapp")
        let w = WKWebView(frame: .zero, configuration: k)
        w.isOpaque = false
        w.backgroundColor = UIColor(red: 16/255, green: 22/255, blue: 51/255, alpha: 1)
        w.scrollView.contentInsetAdjustmentBehavior = .never
        w.load(URLRequest(url: URL(string: "byteapp://app/index.html")!))
        return w
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
