import CryptoKit
import Foundation

/// What a request of the page can fail with. `rawValue` is the code js/auth.js knows.
enum CloudFailure: String, Error {
    case off = "icloud-off"
    case accountChanged = "icloud-changed"
    case waiting = "icloud-waiting"
    case changed
    case other = "icloud-error"
}

/// The progress file in the app's own iCloud container. It only moves text: what to merge and when is js/auth.js's job
/// (the page's side is ios/native.js). It exists only in builds made with LUDUS_ICLOUD=YES (docs/IOS_APP.md).
final class ICloudFile: NSObject {
    static var isBuiltIn: Bool { Bundle.main.object(forInfoDictionaryKey: "LudusICloud") as? String == "YES" }

    private static let container = "iCloud.io.github.jpripamonti.ludusscaccorum"
    private static let baseName = "ludus-progress-v1"
    private static let accountKey = "ludus.icloud.account"
    private static let gatherLimit: TimeInterval = 8

    /// An older version or a duplicate that the page was given and has not told us to drop yet.
    private enum Extra {
        case version(NSFileVersion)
        case file(URL, hash: String)
    }

    private let onEvent: ([String: Any]) -> Void
    private let files = DispatchQueue(label: "ludus.icloud") // everything below runs here, except the query (main)
    private let gathered = DispatchGroup()
    private let query = NSMetadataQuery()
    private var isGathering = true
    private var found: [URL] = []
    private var upload = "done"
    private var knownDate: Date?
    private var extras: [String: Extra] = [:]

    init(onEvent: @escaping ([String: Any]) -> Void) {
        self.onEvent = onEvent
        super.init()
        gathered.enter()
        query.searchScopes = [NSMetadataQueryUbiquitousDocumentsScope]
        query.predicate = NSPredicate(format: "%K BEGINSWITH %@", NSMetadataItemFSNameKey, Self.baseName)
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(queryChanged), name: .NSMetadataQueryDidFinishGathering, object: query)
        center.addObserver(self, selector: #selector(queryChanged), name: .NSMetadataQueryDidUpdate, object: query)
        center.addObserver(self, selector: #selector(accountChanged), name: .NSUbiquityIdentityDidChange, object: nil)
        startQuery()
    }

    private func startQuery() {
        guard FileManager.default.ubiquityIdentityToken != nil else { return }
        files.async { // the first call sets the container up and may take a while
            _ = FileManager.default.url(forUbiquityContainerIdentifier: Self.container)
            DispatchQueue.main.async { if !self.query.isStarted { self.query.start() } }
        }
    }

    // MARK: Requests of the page

    func handle(_ body: [String: Any], reply: @escaping ([String: Any]) -> Void) {
        let method = body["method"] as? String
        files.async {
            var answer: [String: Any]
            do {
                switch method {
                case "status": answer = try self.status()
                case "connect": answer = try self.connect()
                case "read": answer = try self.read()
                case "write": answer = try self.write(body["text"] as? String ?? "", over: body["id"] as? String ?? "")
                case "resolve": answer = try self.resolve(body["id"] as? String ?? "")
                case "remove": answer = try self.remove()
                default: throw CloudFailure.other
                }
                answer["ok"] = true
            } catch {
                let failure = error as? CloudFailure
                if failure == nil { NSLog("Ludus: iCloud failed: %@", error.localizedDescription) }
                answer = ["ok": false, "error": (failure ?? .other).rawValue]
            }
            DispatchQueue.main.async { reply(answer) }
        }
    }

    private func status() throws -> [String: Any] {
        let folder = try self.folder()
        waitForQuery()
        return ["exists": !names(in: folder).isEmpty]
    }

    /// The person chose this iPhone's iCloud account: remember which one it is.
    private func connect() throws -> [String: Any] {
        _ = try folder()
        guard let token = FileManager.default.ubiquityIdentityToken else { throw CloudFailure.off }
        UserDefaults.standard.set(try NSKeyedArchiver.archivedData(withRootObject: token, requiringSecureCoding: false), forKey: Self.accountKey)
        return [:]
    }

    private func read() throws -> [String: Any] {
        let folder = try self.folder()
        try checkAccount()
        let sawEverything = waitForQuery()
        var answer: [String: Any] = ["upload": upload]
        var others: [[String: Any]] = []
        extras = [:]
        let main = mainFile(in: folder)
        let all = names(in: folder)
        // Not seeing a file is not proof that there is none while iCloud is still answering.
        if all.isEmpty && !sawEverything { throw CloudFailure.waiting }

        if all.contains(main.lastPathComponent) {
            try requireLocalCopy(of: main)
            knownDate = modificationDate(of: main) // before reading: a change in between is still news
            let data = try contents(of: main)
            answer["primary"] = ["id": hash(data), "text": String(decoding: data, as: UTF8.self)]
            // The id names the content, so a later read can never make "resolve" drop something the page has not merged.
            for version in NSFileVersion.unresolvedConflictVersionsOfItem(at: main) ?? [] {
                guard version.hasLocalContents, let data = try? Data(contentsOf: version.url) else { continue }
                let id = "version-" + hash(data)
                extras[id] = .version(version)
                others.append(["id": id, "text": String(decoding: data, as: UTF8.self)])
            }
        }
        for name in all where name != main.lastPathComponent {
            let url = folder.appendingPathComponent(name)
            guard (try? requireLocalCopy(of: url)) != nil, let data = try? contents(of: url) else { continue }
            let id = name + "-" + hash(data)
            extras[id] = .file(url, hash: hash(data))
            others.append(["id": id, "text": String(decoding: data, as: UTF8.self)])
        }
        answer["extras"] = others
        return answer
    }

    /// `id` names the content the page merged ("" for none). Another device may have written since: then nothing is touched.
    private func write(_ text: String, over id: String) throws -> [String: Any] {
        let folder = try self.folder()
        try checkAccount()
        guard !text.isEmpty else { throw CloudFailure.other }
        let main = mainFile(in: folder)
        if names(in: folder).contains(main.lastPathComponent) { try requireLocalCopy(of: main) }
        try coordinate(writing: main, options: .forReplacing) { url in
            let current = FileManager.default.fileExists(atPath: url.path) ? self.hash(try Data(contentsOf: url)) : ""
            guard current == id else { throw CloudFailure.changed }
            try Data(text.utf8).write(to: url, options: .atomic)
            self.knownDate = self.modificationDate(of: url)
        }
        upload = "pending"
        return [:]
    }

    /// The page already has what this extra held, inside the main file.
    private func resolve(_ id: String) throws -> [String: Any] {
        guard let extra = extras.removeValue(forKey: id) else { return [:] }
        switch extra {
        case .version(let version):
            version.isResolved = true
            try version.remove()
        case .file(let url, let expected):
            try coordinate(writing: url, options: .forDeleting) { url in
                guard self.hash(try Data(contentsOf: url)) == expected else { return }
                try FileManager.default.removeItem(at: url)
            }
        }
        return [:]
    }

    private func remove() throws -> [String: Any] {
        let folder = try self.folder()
        try checkAccount()
        if !waitForQuery() { throw CloudFailure.waiting }
        for name in names(in: folder) {
            try coordinate(writing: folder.appendingPathComponent(name), options: .forDeleting) { url in
                try FileManager.default.removeItem(at: url)
            }
        }
        extras = [:]
        knownDate = nil
        upload = "done"
        return [:]
    }

    // MARK: What iOS tells us

    /// What was listed belongs to the previous account: list again before answering that there is no copy.
    @objc private func accountChanged() {
        DispatchQueue.main.async { // iOS does not promise the main thread here
            self.query.stop()
            if !self.isGathering {
                self.isGathering = true
                self.gathered.enter()
            }
            self.files.async { self.found = [] }
            self.startQuery()
            self.onEvent(["type": "account"])
        }
    }

    @objc private func queryChanged(_ note: Notification) {
        query.disableUpdates()
        let items = query.results.compactMap { $0 as? NSMetadataItem }
        query.enableUpdates()
        let urls = items.compactMap { $0.value(forAttribute: NSMetadataItemURLKey) as? URL }
        let main = items.first { ($0.value(forAttribute: NSMetadataItemFSNameKey) as? String) == Self.baseName + ".json" }
        let state = main.map(uploadState) ?? "done"
        if isGathering {
            isGathering = false
            gathered.leave()
        }
        files.async {
            self.found = urls
            if state != self.upload {
                self.upload = state
                self.send(["type": "upload", "state": state])
            }
            if self.hasNews() { self.send(["type": "changed"]) }
        }
    }

    private func uploadState(_ item: NSMetadataItem) -> String {
        if let error = item.value(forAttribute: NSMetadataUbiquitousItemUploadingErrorKey) as? NSError,
           error.domain == NSCocoaErrorDomain, error.code == NSUbiquitousFileNotUploadedDueToQuotaError { return "quota" }
        return item.value(forAttribute: NSMetadataUbiquitousItemIsUploadedKey) as? Bool == false ? "pending" : "done"
    }

    /// True when the folder holds something the page has not read: another device's change, a conflict or a duplicate.
    private func hasNews() -> Bool {
        guard let folder = try? self.folder() else { return false }
        let main = mainFile(in: folder)
        let all = names(in: folder)
        for name in all where (try? requireLocalCopy(of: folder.appendingPathComponent(name))) == nil { return false } // still coming down
        if all.contains(where: { $0 != main.lastPathComponent }) { return true }
        guard all.contains(main.lastPathComponent) else { return false }
        return modificationDate(of: main) != knownDate || !(NSFileVersion.unresolvedConflictVersionsOfItem(at: main) ?? []).isEmpty
    }

    private func send(_ event: [String: Any]) {
        DispatchQueue.main.async { self.onEvent(event) }
    }

    // MARK: Files

    private func folder() throws -> URL {
        guard FileManager.default.ubiquityIdentityToken != nil,
              let root = FileManager.default.url(forUbiquityContainerIdentifier: Self.container) else { throw CloudFailure.off }
        let folder = root.appendingPathComponent("Documents", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }

    private func mainFile(in folder: URL) -> URL { folder.appendingPathComponent(Self.baseName + ".json") }

    /// The main file and iCloud's duplicates of it ("ludus-progress-v1 2.json"), downloaded or not.
    private func names(in folder: URL) -> [String] {
        let local = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
        let remote = found.filter { (try? $0.checkPromisedItemIsReachable()) == true }.map(\.lastPathComponent)
        return Set(local + remote).filter { $0.hasPrefix(Self.baseName) && $0.hasSuffix(".json") }.sorted()
    }

    /// False when iCloud did not finish listing in time.
    @discardableResult
    private func waitForQuery() -> Bool {
        gathered.wait(timeout: .now() + Self.gatherLimit) == .success
    }

    private func requireLocalCopy(of url: URL) throws {
        var fresh = url
        fresh.removeAllCachedResourceValues()
        let values = try? fresh.resourceValues(forKeys: [.ubiquitousItemDownloadingStatusKey])
        guard let status = values?.ubiquitousItemDownloadingStatus, status != .current else { return }
        try? FileManager.default.startDownloadingUbiquitousItem(at: url)
        if status == .notDownloaded { throw CloudFailure.waiting }
    }

    private func checkAccount() throws {
        guard let saved = UserDefaults.standard.data(forKey: Self.accountKey) else { return }
        let reader = try NSKeyedUnarchiver(forReadingFrom: saved)
        reader.requiresSecureCoding = false
        let account = reader.decodeObject(forKey: NSKeyedArchiveRootObjectKey) as? NSObject
        if account?.isEqual(FileManager.default.ubiquityIdentityToken) != true { throw CloudFailure.accountChanged }
    }

    private func contents(of url: URL) throws -> Data {
        var result: Result<Data, Error> = .failure(CloudFailure.other)
        var refused: NSError?
        NSFileCoordinator().coordinate(readingItemAt: url, options: .withoutChanges, error: &refused) { url in
            result = Result { try Data(contentsOf: url) }
        }
        if let refused { throw refused }
        return try result.get()
    }

    private func coordinate(writing url: URL, options: NSFileCoordinator.WritingOptions, _ work: (URL) throws -> Void) throws {
        var result: Result<Void, Error> = .failure(CloudFailure.other)
        var refused: NSError?
        NSFileCoordinator().coordinate(writingItemAt: url, options: options, error: &refused) { url in
            result = Result { try work(url) }
        }
        if let refused { throw refused }
        try result.get()
    }

    private func modificationDate(of url: URL) -> Date? {
        (try? FileManager.default.attributesOfItem(atPath: url.path))?[.modificationDate] as? Date
    }

    private func hash(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }
}
