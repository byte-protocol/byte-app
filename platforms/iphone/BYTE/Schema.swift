import Foundation
import LocalAuthentication
import WebKit

/// Serves the interface from the app bundle and the shell functions.
final class Schema: NSObject, WKURLSchemeHandler {
    private let ui = Bundle.main.url(forResource: "ui", withExtension: nil)!

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let path = url.path
        switch path {
        case "/shell.js":
            reply(task, url, Data("window.BYTE_SHELL={platform:\"iPhone\"};".utf8), "text/javascript")
        case "/host/device":
            let ctx = LAContext()
            let fingerprint = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
            let info: [String: Any] = [
                "platform": "iPhone",
                "fingerprint": fingerprint,
                "chip": ["kind": "Secure Enclave", "one_shot": false, "attested": false,
                         "text": "The Secure Enclave protects keys but has no one-shot key. Sent money arrives as a cheque."],
            ]
            reply(task, url, try! JSONSerialization.data(withJSONObject: info), "application/json")
        case "/host/fingerprint":
            let ctx = LAContext()
            ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Confirm sending") { ok, _ in
                DispatchQueue.main.async {
                    self.reply(task, url, Data("{\"ok\":\(ok)}".utf8), "application/json")
                }
            }
        default:
            if path.hasPrefix("/core/") || path.hasPrefix("/mesh/") || path.hasPrefix("/host/") {
                let r = HTTPURLResponse(url: url, statusCode: 502, httpVersion: nil, headerFields: ["Content-Type": "application/json"])!
                task.didReceive(r); task.didReceive(Data("{\"text\":\"no node\"}".utf8)); task.didFinish()
                return
            }
            let file = ui.appendingPathComponent(path == "/" ? "index.html" : String(path.dropFirst()))
            if let d = try? Data(contentsOf: file) {
                reply(task, url, d, mime(file.pathExtension))
            } else {
                let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: nil, headerFields: nil)!
                task.didReceive(r); task.didFinish()
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    private func reply(_ t: WKURLSchemeTask, _ url: URL, _ d: Data, _ mime: String) {
        let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: ["Content-Type": mime])!
        t.didReceive(r); t.didReceive(d); t.didFinish()
    }

    private func mime(_ e: String) -> String {
        switch e {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "ttf": return "font/ttf"
        default: return "application/octet-stream"
        }
    }
}
