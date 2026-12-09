import AppIntents
import Foundation

// These intents back widget buttons, Control Center controls, Live Activity buttons, Siri and
// Shortcuts. As `LiveActivityIntent`s they run inside the app's process, so there is one writer
// to the store and the app can start or update the Live Activity.

extension Side: AppEnum {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Side"
    static let caseDisplayRepresentations: [Side: DisplayRepresentation] = [
        .left: "Left",
        .right: "Right",
    ]
}

extension DiaperKind: AppEnum {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Diaper"
    static let caseDisplayRepresentations: [DiaperKind: DisplayRepresentation] = [
        .pee: "Pee",
        .poop: "Poop",
        .both: "Pee and Poop",
    ]
}

struct LogDiaperIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Log Diaper"
    static let description = IntentDescription("Logs a pee, a poop, or both, right now.")

    @Parameter(title: "Type")
    var kind: DiaperKind

    init() {}
    init(kind: DiaperKind) { self.kind = kind }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        Tracker.shared.logDiaper(kind)
        return .result(dialog: "Logged \(kind.title.lowercased()).")
    }
}

/// The diaper buttons on widgets and in Control Center. Depending on the "Ask for amount" setting,
/// logs right away or opens Sprig to the diaper sheet to pick the time and amount.
struct QuickLogDiaperIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Quick Log Diaper"
    static let isDiscoverable = false
    static let supportedModes: IntentModes = [.background, .foreground(.dynamic)]

    @Parameter(title: "Type")
    var kind: DiaperKind

    init() {}
    init(kind: DiaperKind) { self.kind = kind }

    @MainActor
    func perform() async throws -> some IntentResult {
        if SprigSettings.widgetAsksAmount {
            try await continueInForeground(alwaysConfirm: false)
            AppRouter.shared.pendingDiaper = kind
        } else {
            let now = Date.now
            SprigSettings.lastQuickLog = QuickLog(kind: kind, date: now)
            Tracker.shared.logDiaper(kind, at: now)
        }
        return .result()
    }
}

/// Same as tapping a side in the app: start, switch sides, or pause the running side.
struct NursingTapIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Tap Nursing Side"
    static let isDiscoverable = false

    @Parameter(title: "Side")
    var side: Side

    init() {}
    init(side: Side) { self.side = side }

    @MainActor
    func perform() async throws -> some IntentResult {
        Tracker.shared.tap(side)
        return .result()
    }
}

/// A widget's button for the side that isn't up next. Starting off-turn is asked about, so this
/// opens Sprig to the same question as Today's button. Mid-feed it acts like a side tap.
struct StartOtherSideIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Start Other Side"
    static let isDiscoverable = false
    static let supportedModes: IntentModes = [.background, .foreground(.dynamic)]

    @Parameter(title: "Side")
    var side: Side

    init() {}
    init(side: Side) { self.side = side }

    @MainActor
    func perform() async throws -> some IntentResult {
        let tracker = Tracker.shared
        if tracker.activeFeed() != nil || tracker.lastFinishedFeed() == nil || side == tracker.suggestedSide {
            tracker.tap(side)
        } else {
            try await continueInForeground(alwaysConfirm: false)
            AppRouter.shared.pendingOtherSide = side
        }
        return .result()
    }
}

struct StartNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Start Nursing"
    static let description = IntentDescription("Starts the nursing timer on a side, or switches to it.")

    @Parameter(title: "Side")
    var side: Side

    init() {}
    init(side: Side) { self.side = side }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        Tracker.shared.start(side)
        return .result(dialog: "Nursing on the \(side.name.lowercased()).")
    }
}

struct StartSuggestedNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Start Nursing on Next Side"
    static let description = IntentDescription("Starts the timer on the side the last feed finished on.")

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let tracker = Tracker.shared
        if let feed = tracker.activeFeed(), let side = feed.runningSide {
            return .result(dialog: "Already nursing on the \(side.name.lowercased()).")
        }
        let side = tracker.activeFeed()?.lastSide ?? tracker.suggestedSide
        tracker.start(side)
        return .result(dialog: "Nursing on the \(side.name.lowercased()).")
    }
}

struct PauseResumeNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Pause or Resume Nursing"

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult {
        Tracker.shared.pauseOrResume()
        return .result()
    }
}

struct FinishNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Finish Nursing"
    static let description = IntentDescription("Stops the timer and saves the feed.")

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let feed = Tracker.shared.activeFeed() else {
            return .result(dialog: "No feed is running.")
        }
        let total = feed.totalSeconds()
        Tracker.shared.finish()
        return .result(dialog: "Saved a \(Fmt.duration(total)) feed.")
    }
}
