import AuthenticationServices
import CryptoKit
import UIKit

/// Google sign-in for the app: the system's sign-in sheet (Google refuses web views) with OAuth and PKCE, no secret.
/// The page gets short-lived access tokens; the refresh token never leaves the Keychain. Setup: docs/GOOGLE_SIGNIN.md.
@MainActor
final class GoogleSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    private enum Failure: String, Error {
        case cancelled, network, server
        case failed = "auth-failed"
        case expired = "reconnect-required"
    }

    private static let scope = "openid email profile https://www.googleapis.com/auth/drive.appdata"
    private weak var view: UIView?
    private var sheet: ASWebAuthenticationSession?

    init(view: UIView?) {
        self.view = view
        super.init()
        // The Keychain outlives a deleted app: a new install starts without the old session.
        if !UserDefaults.standard.bool(forKey: "ludus.google.ready") {
            RefreshToken.delete()
            UserDefaults.standard.set(true, forKey: "ludus.google.ready")
        }
    }

    /// Answers with Google's own token fields (access_token, expires_in, scope), or { error: code }.
    func handle(_ body: [String: Any]) async -> [String: Any] {
        let client = body["clientId"] as? String ?? ""
        do {
            switch body["method"] as? String {
            case "signIn": return try await signIn(client, hint: body["hint"] as? String ?? "")
            case "refresh": return try await refresh(client)
            case "signOut": return ["ok": await signOut(revoke: body["revoke"] as? Bool == true)]
            default: throw Failure.failed
            }
        } catch {
            return ["error": (error as? Failure ?? .failed).rawValue]
        }
    }

    private func signIn(_ client: String, hint: String) async throws -> [String: Any] {
        let suffix = ".apps.googleusercontent.com"
        guard client.hasSuffix(suffix) else { throw Failure.failed }
        let scheme = "com.googleusercontent.apps." + client.dropLast(suffix.count)
        let redirect = scheme + ":/oauth2redirect"
        let verifier = Self.random()
        let state = Self.random()
        var page = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        page.queryItems = [
            "client_id": client, "redirect_uri": redirect, "response_type": "code", "scope": Self.scope, "state": state,
            "code_challenge": Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8)))), "code_challenge_method": "S256"
        ].map { URLQueryItem(name: $0.key, value: $0.value) }
        if !hint.isEmpty { page.queryItems?.append(URLQueryItem(name: "login_hint", value: hint)) }

        let back = try await open(page.url!, scheme: scheme)
        let items = URLComponents(url: back, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let value = { (name: String) in items.first { $0.name == name }?.value }
        guard value("state") == state else { throw Failure.failed }
        if value("error") == "access_denied" { throw Failure.cancelled }
        guard let code = value("code") else { throw Failure.failed }

        let answer = try await askForToken([
            "client_id": client, "code": code, "code_verifier": verifier, "redirect_uri": redirect, "grant_type": "authorization_code"
        ])
        if let token = answer["refresh_token"] as? String { RefreshToken.save(token) }
        return Self.forPage(answer)
    }

    private func refresh(_ client: String) async throws -> [String: Any] {
        guard let token = RefreshToken.load() else { throw Failure.expired }
        return Self.forPage(try await askForToken(["client_id": client, "refresh_token": token, "grant_type": "refresh_token"]))
    }

    private func signOut(revoke: Bool) async -> Bool {
        let token = RefreshToken.load()
        RefreshToken.delete()
        guard revoke, let token else { return !revoke }
        return (try? await post("https://oauth2.googleapis.com/revoke", ["token": token]))?.status == 200
    }

    private func open(_ url: URL, scheme: String) async throws -> URL {
        defer { sheet = nil }
        return try await withCheckedThrowingContinuation { continuation in
            var waiting: CheckedContinuation<URL, Error>? = continuation // answered once, also when the sheet cannot open
            let finish = { (result: Result<URL, Error>) in
                waiting?.resume(with: result)
                waiting = nil
            }
            let sheet = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { back, error in
                let closed = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                DispatchQueue.main.async { finish(back.map { .success($0) } ?? .failure(closed ? Failure.cancelled : Failure.failed)) }
            }
            sheet.presentationContextProvider = self
            self.sheet = sheet
            if !sheet.start() { finish(.failure(Failure.failed)) }
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        view?.window ?? ASPresentationAnchor()
    }

    // MARK: Google's token service

    private func askForToken(_ fields: [String: String]) async throws -> [String: Any] {
        let answer = try await post("https://oauth2.googleapis.com/token", fields)
        if answer.status >= 500 || answer.status == 429 { throw Failure.server }
        let json = (try? JSONSerialization.jsonObject(with: answer.data)) as? [String: Any] ?? [:]
        if json["error"] as? String == "invalid_grant" { throw Failure.expired }
        guard answer.status == 200 else { throw Failure.failed }
        return json
    }

    private func post(_ address: String, _ fields: [String: String]) async throws -> (data: Data, status: Int) {
        var request = URLRequest(url: URL(string: address)!, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let plain = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        request.httpBody = Data(fields.map { "\($0.key)=\($0.value.addingPercentEncoding(withAllowedCharacters: plain) ?? "")" }.joined(separator: "&").utf8)
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
        } catch {
            throw Failure.network
        }
    }

    private static func forPage(_ answer: [String: Any]) -> [String: Any] {
        answer.filter { ["access_token", "expires_in", "scope"].contains($0.key) }
    }

    private static func random() -> String {
        base64URL(SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) })
    }

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

private enum RefreshToken {
    private static let item: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "ludus.google",
        kSecAttrAccount as String: "refresh-token"
    ]

    static func save(_ token: String) {
        delete()
        var new = item
        new[kSecValueData as String] = Data(token.utf8)
        new[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(new as CFDictionary, nil)
        if status != errSecSuccess { NSLog("Ludus: the Google session could not be saved: %d", status) }
    }

    static func load() -> String? {
        var query = item
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func delete() { SecItemDelete(item as CFDictionary) }
}
