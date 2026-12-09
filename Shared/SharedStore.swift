import Foundation
import SwiftData

/// The single on-device store, shared by the app and its widget extension through an App Group.
enum SharedStore {
    /// Set per build from SPRIG_ID_PREFIX (Config/Base.xcconfig), so each developer's App Group matches
    /// their own bundle IDs. Both the app and the widget extension carry it in Info.plist.
    static let appGroup = Bundle.main.object(forInfoDictionaryKey: "SprigAppGroup") as? String
        ?? "group.dev.local.sprig"

    static let schema = Schema([Feed.self, FeedSegment.self, Diaper.self, Event.self])

    static let storeURL: URL = {
        let fm = FileManager.default
        let dir = fm.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
            ?? URL.applicationSupportDirectory
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appending(path: "Sprig.store")
    }()

    /// The app's long-lived container.
    static let container: ModelContainer = makeContainer()

    /// A fresh container. The widget extension opens one per refresh so it never reads stale rows
    /// after the app process has written.
    static func makeContainer() -> ModelContainer {
        let config = ModelConfiguration(
            "Sprig",
            schema: schema,
            url: storeURL,
            cloudKitDatabase: .none // everything stays on this device
        )
        do {
            return try ModelContainer(for: schema, configurations: config)
        } catch {
            fatalError("Could not open the Sprig store: \(error)")
        }
    }
}
