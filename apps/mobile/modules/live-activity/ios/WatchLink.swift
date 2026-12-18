import ExpoModulesCore
import Foundation
import WatchConnectivity

/// The phone's end of the Apple Watch app (targets/watch). The watch never reaches the household or the log: the
/// phone sends it the widget snapshot the app writes (src/widgets/ios.ts), and the watch sends back its taps, which
/// are queued and written like a Live Activity's (LiveActivities.fromWatch). So the watch works with no account.
///
/// The watch sends a tap as a message when the phone is in reach (iOS wakes this app for it) and as user info when
/// it isn't (delivered the next time this app runs). Either can arrive more than once, so each tap's id is kept.
public final class WatchLink: NSObject, WCSessionDelegate, @unchecked Sendable {
    public static let shared = WatchLink()

    /// The ids of the watch taps already queued, newest last, so one sent twice is queued once.
    private static let seenKey = "watchActionIds"
    private let lock = NSLock()

    /// Called at launch (WatchLinkAppDelegate), so a watch tap that woke the app finds its delegate.
    func start() {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        guard session.delegate == nil else { return }
        session.delegate = self
        session.activate()
    }

    /// Sends the snapshot the app last wrote. The watch keeps only the latest, so a stale one is simply replaced.
    /// While a Sprig complication is on the watch face, it goes as a complication update too, which wakes the watch
    /// app to redraw it (watchOS allows a limited number a day; past that the face catches up when the app opens).
    func send() {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled else { return }
        let context = context()
        try? session.updateApplicationContext(context)
        if session.isComplicationEnabled, session.remainingComplicationUserInfoTransfers > 0 {
            for old in session.outstandingUserInfoTransfers where old.isCurrentComplicationInfo { old.cancel() }
            session.transferCurrentComplicationUserInfo(context)
        }
    }

    /// What the watch draws from: the snapshot JSON (Swift dates), the settings it needs for words and units, and
    /// the ids of the watch taps already written, so the watch stops drawing its own copy of them.
    private func context() -> [String: Any] {
        let defaults = UserDefaults(suiteName: LiveActivities.appGroup)
        var context: [String: Any] = ["sentAt": Date.now.timeIntervalSinceReferenceDate]
        for key in [LiveActivities.snapshotKey, "unitSystem", "volumeUnit", "timeFormat"] {
            if let value = defaults?.string(forKey: key) { context[key] = value }
        }
        context["seen"] = Array((defaults?.stringArray(forKey: Self.seenKey) ?? []).suffix(50))
        return context
    }

    /// The actions in a message from the watch that haven't been queued before.
    private func fresh(_ message: [String: Any]) -> [[String: Any]] {
        guard let actions = message["actions"] as? [[String: Any]], let defaults = UserDefaults(suiteName: LiveActivities.appGroup) else { return [] }
        lock.lock()
        defer { lock.unlock() }
        var seen = defaults.stringArray(forKey: Self.seenKey) ?? []
        let new = actions.filter { a in
            guard let id = a["id"] as? String, !seen.contains(id) else { return false }
            seen.append(id)
            return true
        }
        defaults.set(Array(seen.suffix(200)), forKey: Self.seenKey)
        return new
    }

    private func receive(_ message: [String: Any]) async {
        let actions = fresh(message)
        if !actions.isEmpty { await LiveActivities.fromWatch(actions) }
    }

    // MARK: WCSessionDelegate

    public func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        if state == .activated { send() }
    }

    public func sessionDidBecomeInactive(_ session: WCSession) {}

    /// The watch was swapped for another: start again with the new one.
    public func sessionDidDeactivate(_ session: WCSession) {
        session.activate()
    }

    public func sessionWatchStateDidChange(_ session: WCSession) {
        send()
    }

    /// A tap, while the watch can reach the phone. The reply is the snapshot after the JS wrote it, so the watch
    /// shows what the phone saved.
    public func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
        Task {
            await receive(message)
            replyHandler(context())
        }
    }

    public func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        Task { await receive(message) }
    }

    /// Taps the watch made while the phone was out of reach.
    public func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        Task { await receive(userInfo) }
    }
}

/// Starts WatchLink as the app launches, before the JS: iOS may have launched the app in the background for a
/// message from the watch.
public class WatchLinkAppDelegate: ExpoAppDelegateSubscriber {
    public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        WatchLink.shared.start()
        return true
    }
}
