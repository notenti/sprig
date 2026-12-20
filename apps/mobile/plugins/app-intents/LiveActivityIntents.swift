import AppIntents
internal import SprigLiveActivity

// The app's App Intents: the Live Activity's and widgets' nursing buttons, and Siri and Shortcuts.
// Compiled into the app target (by plugins/withAppIntents.js), so iOS runs them in the app's
// process, where the Live Activity can be started and updated. Each queues its change for the
// app's Tracker (modules/live-activity). The widget extension has copies of the button intents
// (targets/widget/WidgetSupport.swift): their type names, titles and parameters must match.

enum Side: String, AppEnum {
    case left, right

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Side"
    static let caseDisplayRepresentations: [Side: DisplayRepresentation] = [.left: "Left", .right: "Right"]

    var nursing: NursingSide { self == .left ? .left : .right }
    init(_ side: NursingSide) { self = side == .left ? .left : .right }
    var name: String { self == .left ? "left" : "right" }
}

enum DiaperKind: String, AppEnum {
    case pee, poop, both

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Diaper"
    static let caseDisplayRepresentations: [DiaperKind: DisplayRepresentation] = [
        .pee: "Pee",
        .poop: "Poop",
        .both: "Pee and Poop",
    ]

    var spoken: String {
        switch self {
        case .pee: "pee"
        case .poop: "poop"
        case .both: "pee and poop"
        }
    }
}

/// "12 minutes", "45 seconds", "1 hour 5 minutes".
private func spokenDuration(_ seconds: TimeInterval) -> String {
    let s = Int(seconds.rounded())
    if s < 60 { return "\(s) second\(s == 1 ? "" : "s")" }
    let m = s / 60
    if m < 60 { return "\(m) minute\(m == 1 ? "" : "s")" }
    let rest = m % 60
    return "\(m / 60) hour\(m / 60 == 1 ? "" : "s")" + (rest > 0 ? " \(rest) minute\(rest == 1 ? "" : "s")" : "")
}

struct LogDiaperIntent: AppIntent {
    static let title: LocalizedStringResource = "Log Diaper"
    static let description = IntentDescription("Logs a pee, a poop, or both, right now.")
    @Parameter(title: "Type") var kind: DiaperKind
    init() {}
    init(kind: DiaperKind) { self.kind = kind }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await LiveActivities.logDiaper(kind.rawValue)
        return .result(dialog: "Logged \(kind.spoken).")
    }
}

struct FellAsleepIntent: AppIntent {
    static let title: LocalizedStringResource = "Baby Fell Asleep"
    static let description = IntentDescription("Starts the sleep timer now.")
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await LiveActivities.sleep(true)
        return .result(dialog: "Sleep started.")
    }
}

struct WokeUpIntent: AppIntent {
    static let title: LocalizedStringResource = "Baby Woke Up"
    static let description = IntentDescription("Stops the sleep timer and saves the sleep.")
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await LiveActivities.sleep(false)
        return .result(dialog: "Sleep saved.")
    }
}

struct StartNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Start Nursing"
    static let description = IntentDescription("Starts the nursing timer on a side, or switches to it.")
    @Parameter(title: "Side") var side: Side
    init() {}
    init(side: Side) { self.side = side }
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await LiveActivities.start(side.nursing)
        return .result(dialog: "Nursing on the \(side.name).")
    }
}

/// Same as tapping a side in the app: start, switch sides, or pause the running side.
struct NursingTapIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Tap Nursing Side"
    static let isDiscoverable = false
    @Parameter(title: "Side") var side: Side
    init() {}
    init(side: Side) { self.side = side }
    func perform() async throws -> some IntentResult {
        await LiveActivities.tap(side.nursing)
        return .result()
    }
}

struct StartSuggestedNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Start Nursing on Next Side"
    static let description = IntentDescription("Starts the timer on the side the last feed finished on.")
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let (side, started) = await LiveActivities.startSuggested()
        let name = Side(side).name
        return .result(dialog: started ? "Nursing on the \(name)." : "Already nursing on the \(name).")
    }
}

struct PauseResumeNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Pause or Resume Nursing"
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let changed = await LiveActivities.pauseOrResume()
        return .result(dialog: changed ? "Done." : "No feed is running.")
    }
}

struct FinishNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Finish Nursing"
    static let description = IntentDescription("Stops the timer and saves the feed.")
    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let seconds = await LiveActivities.finish() else {
            return .result(dialog: "No feed is running.")
        }
        // The app drops a feed under a second, as a mistap.
        return .result(dialog: seconds < 1 ? "Feed discarded." : "Saved a \(spokenDuration(seconds)) feed.")
    }
}

/// Siri phrases, kept from the original Swift app so people's habits still work. Settings › Siri lists them
/// (src/app/settings/siri.tsx): change both together.
struct SprigShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: LogDiaperIntent(),
            phrases: [
                "Log a diaper in \(.applicationName)",
                "Log \(\.$kind) in \(.applicationName)",
            ],
            shortTitle: "Log Diaper",
            systemImageName: "drop.fill"
        )
        AppShortcut(
            intent: StartNursingIntent(),
            phrases: [
                "Start nursing on the \(\.$side) in \(.applicationName)",
                "Switch to \(\.$side) in \(.applicationName)",
            ],
            shortTitle: "Start Nursing",
            systemImageName: "timer"
        )
        AppShortcut(
            intent: StartSuggestedNursingIntent(),
            phrases: ["Start nursing in \(.applicationName)"],
            shortTitle: "Start Next Side",
            systemImageName: "play.fill"
        )
        AppShortcut(
            intent: FinishNursingIntent(),
            phrases: [
                "Stop nursing in \(.applicationName)",
                "Finish nursing in \(.applicationName)",
            ],
            shortTitle: "Finish Nursing",
            systemImageName: "checkmark.circle"
        )
        AppShortcut(
            intent: FellAsleepIntent(),
            phrases: [
                "Baby fell asleep in \(.applicationName)",
                "Start sleep in \(.applicationName)",
            ],
            shortTitle: "Fell Asleep",
            systemImageName: "moon.zzz"
        )
        AppShortcut(
            intent: WokeUpIntent(),
            phrases: [
                "Baby woke up in \(.applicationName)",
                "Stop sleep in \(.applicationName)",
            ],
            shortTitle: "Woke Up",
            systemImageName: "sun.max"
        )
    }
}

/// The Lock Screen timer's button: Woke up on a sleep, Done on tummy time. The widget has a copy (WidgetSupport.swift).
struct StopTimerIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Stop Timer"
    static let isDiscoverable = false
    @Parameter(title: "Kind") var kind: String
    init() {}
    init(kind: String) { self.kind = kind }
    func perform() async throws -> some IntentResult {
        await LiveActivities.stopTimer(kind)
        return .result()
    }
}
