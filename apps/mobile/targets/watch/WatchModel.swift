import Foundation
import Observation
import WatchConnectivity
import WatchKit

/// The watch's end of the link to the phone (modules/live-activity WatchLink.swift on the phone). It keeps the
/// phone's last snapshot and the taps made here, shows the taps at once, and sends them: as a message when the
/// phone is in reach (the phone answers with the snapshot after writing them), otherwise as user info, which
/// watchOS delivers when it can. The phone keeps each tap's id, so one that arrives twice is written once.
@MainActor @Observable
final class WatchModel: NSObject {
    static let shared = WatchModel()

    private(set) var state = WatchState.read()

    var snapshot: WatchSnapshot { state.shown }
    var usesMetric: Bool { Units.usesMillilitres(state.unitSystem, state.volumeUnit) }
    func time(_ date: Date) -> String { Fmt.time(date, format: state.timeFormat) }

    /// Called at launch (WatchAppDelegate), so a snapshot sent while the app was closed is delivered.
    func start() {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        guard session.delegate == nil else { return }
        session.delegate = self
        session.activate()
    }

    /// Does a tap: shows it here, then sends it to the phone.
    func perform(_ action: WatchAction) {
        state.pending.append(action)
        state.save()
        WKInterfaceDevice.current().play(.success)
        send([action])
    }

    private func send(_ actions: [WatchAction]) {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        let message: [String: Any] = ["actions": actions.map(\.message)]
        guard session.activationState == .activated, session.isReachable else {
            session.transferUserInfo(message)
            return
        }
        session.sendMessage(message, replyHandler: { reply in
            Task { @MainActor in self.receive(reply) }
        }, errorHandler: { _ in
            session.transferUserInfo(message)
        })
    }

    /// A snapshot from the phone. Taps the phone has written (its `seen` ids) come off the pending list; the rest
    /// stay drawn on top until it has. A tap older than a day that the phone never confirmed is dropped.
    private func receive(_ context: [String: Any]) {
        guard let json = context["widgetSnapshot"] as? String,
              let base = try? JSONDecoder().decode(WatchSnapshot.self, from: Data(json.utf8)) else { return }
        let seen = Set(context["seen"] as? [String] ?? [])
        let dayAgo = (Date.now.timeIntervalSince1970 - 86_400) * 1000
        state.base = base
        state.pending.removeAll { seen.contains($0.id) || $0.at < dayAgo }
        state.unitSystem = context["unitSystem"] as? String
        state.volumeUnit = context["volumeUnit"] as? String
        state.timeFormat = context["timeFormat"] as? String
        state.save()
    }

    /// Sends again the taps the phone hasn't confirmed, once it's back in reach.
    private func resend() {
        if !state.pending.isEmpty { send(state.pending) }
    }
}

extension WatchModel: WCSessionDelegate {
    nonisolated func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        let context = session.receivedApplicationContext
        Task { @MainActor in
            if !context.isEmpty { self.receive(context) }
        }
    }

    nonisolated func session(_ session: WCSession, didReceiveApplicationContext context: [String: Any]) {
        Task { @MainActor in self.receive(context) }
    }

    /// The phone's complication updates (transferCurrentComplicationUserInfo) carry the same context.
    nonisolated func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        Task { @MainActor in self.receive(userInfo) }
    }

    nonisolated func sessionReachabilityDidChange(_ session: WCSession) {
        guard session.isReachable else { return }
        Task { @MainActor in self.resend() }
    }
}

/// Starts the link as the app launches, including a background launch for the phone's complication update.
final class WatchAppDelegate: NSObject, WKApplicationDelegate {
    func applicationDidFinishLaunching() {
        MainActor.assumeIsolated { WatchModel.shared.start() }
    }

    /// watchOS wakes the app for what the phone sent while it was closed. The task is finished once the session
    /// has handed it all over, or after a few seconds.
    func handle(_ backgroundTasks: Set<WKRefreshBackgroundTask>) {
        for task in backgroundTasks {
            guard let link = task as? WKWatchConnectivityRefreshBackgroundTask else {
                task.setTaskCompletedWithSnapshot(false)
                continue
            }
            MainActor.assumeIsolated { WatchModel.shared.start() }
            Task { @MainActor in
                for _ in 0..<10 where WCSession.default.hasContentPending {
                    try? await Task.sleep(for: .milliseconds(500))
                }
                link.setTaskCompletedWithSnapshot(false)
            }
        }
    }
}
