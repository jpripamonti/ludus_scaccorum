import Capacitor
import UIKit
import WebKit

/// Keeps the web view clear of the status bar, the notch and the rounded corners, so the page needs no layout of its
/// own for them. The web view still reaches the bottom edge (the page's CSS handles the home indicator) until the
/// keyboard opens: then it ends where the keyboard starts, so a dialog's text field is never hidden behind it.
final class SafeAreaContainerViewController: UIViewController {
    private let content: UIViewController
    private var bottom: NSLayoutConstraint?

    init(_ content: UIViewController) {
        self.content = content
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("not used") }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent } // white on the blue bar
    override var childForStatusBarHidden: UIViewController? { content }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 29 / 255, green: 63 / 255, blue: 208 / 255, alpha: 1) // --color-accent, the blue of the header
        overrideUserInterfaceStyle = .light // the page is always light: keyboard and share sheet match it
        addChild(content)
        content.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(content.view)
        let bottom = content.view.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        self.bottom = bottom
        NSLayoutConstraint.activate([
            content.view.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            content.view.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            content.view.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            bottom
        ])
        content.didMove(toParent: self)
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardWillChangeFrame),
                                               name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
    }

    @objc private func keyboardWillChangeFrame(_ note: Notification) {
        guard let end = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        let frame = view.convert(end, from: nil)
        bottom?.constant = -max(0, view.bounds.maxY - frame.minY)
        let duration = note.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0.25
        UIView.animate(withDuration: duration) { self.view.layoutIfNeeded() }
    }
}

/// The trainer's web view plus the two things the page cannot do alone on iOS (its side is ios/native.js):
/// a copy of the progress outside web storage, which iOS may clear, and haptic feedback.
final class TrainerViewController: CAPBridgeViewController, WKScriptMessageHandler {
    override func capacitorDidLoad() {
        guard let controller = webView?.configuration.userContentController else { return }
        controller.add(self, name: "ludus")
        if let script = ProgressBackup.restoreScript() {
            controller.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any] else { return }
        switch body["type"] as? String {
        case "backup":
            if let text = body["text"] as? String { ProgressBackup.save(text) }
        case "haptic":
            if let pattern = body["pattern"] as? [Double] { Haptics.play(pattern) }
        default:
            break
        }
    }
}

enum ProgressBackup {
    private static let maxBytes = 20 * 1024 * 1024

    private static func fileURL() throws -> URL {
        try FileManager.default
            .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("progress-backup.json")
    }

    /// `text` is a JSON object: every localStorage key of the page with its string value.
    static func save(_ text: String) {
        let data = Data(text.utf8)
        guard data.count <= maxBytes, isValid(data) else { return }
        do {
            try data.write(to: fileURL(), options: .atomic)
        } catch {
            NSLog("Ludus: the progress backup could not be written: %@", error.localizedDescription)
        }
    }

    /// Runs before the page's own scripts. Web storage wins whenever it still has the marker native.js leaves; the
    /// session flag stops a reload after "delete all data" from bringing back what was just deleted.
    static func restoreScript() -> String? {
        guard let url = try? fileURL(), let data = try? Data(contentsOf: url), isValid(data),
              let json = String(data: data, encoding: .utf8) else { return nil }
        return """
        (function (saved) {
          try {
            if (localStorage.getItem("ludus.native.v1") || sessionStorage.getItem("ludus.native.checked")) return;
            Object.keys(saved).forEach(function (key) {
              if (localStorage.getItem(key) === null) localStorage.setItem(key, saved[key]);
            });
          } catch (error) { console.error("[Ludus] progress could not be restored", error); }
        })(\(json));
        """
    }

    private static func isValid(_ data: Data) -> Bool {
        (try? JSONSerialization.jsonObject(with: data)) is [String: String]
    }
}

enum Haptics {
    /// The page speaks navigator.vibrate patterns (js/audio.js): one short pulse is a tap, a long one a mistake,
    /// several a success.
    static func play(_ pattern: [Double]) {
        guard let first = pattern.first else { return }
        if pattern.count > 1 {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        } else if first >= 40 {
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        } else {
            UIImpactFeedbackGenerator(style: first >= 15 ? .medium : .light).impactOccurred()
        }
    }
}
