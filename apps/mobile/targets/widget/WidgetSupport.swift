import AppIntents
import Foundation

// What the widgets need besides drawing: the entry enums (raw values must match @sprig/shared and
// the snapshot JSON), the App Group, settings, and the button intents. The diaper intents queue
// their tap (PendingActions.swift) for the app to write through its Tracker; the nursing ones match
// the app's own intents in plugins/app-intents by type name, title and parameters, so iOS runs
// those in the app's process.

enum Side: String, Codable, CaseIterable, Identifiable, Sendable {
    case left, right

    var id: String { rawValue }
    var other: Side { self == .left ? .right : .left }
    var letter: String { self == .left ? "L" : "R" }
    var name: String { self == .left ? "Left" : "Right" }
}

enum DiaperKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case pee, poop, both

    var id: String { rawValue }
    var hasPee: Bool { self != .poop }
    var hasPoop: Bool { self != .pee }

    var title: String {
        switch self {
        case .pee: "Pee"
        case .poop: "Poop"
        case .both: "Pee + Poop"
        }
    }
}

struct SideRun: Codable, Hashable, Sendable {
    var side: Side
    var seconds: TimeInterval
}

enum EventKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case bottle, pump, medicine, temperature, growth, tummyTime, bath

    var id: String { rawValue }

    /// Its glyph's name, as in the app: the raw value.
    var glyph: String { rawValue }
}

/// A diaper logged with one tap from outside the app.
struct QuickLog: Codable, Sendable, Equatable {
    var kind: DiaperKind
    var date: Date

    static let confirmation: TimeInterval = 4

    func isShowing(at now: Date) -> Bool {
        now >= date && now < date.addingTimeInterval(Self.confirmation)
    }
}

enum SharedStore {
    /// "group." + the app's bundle id (app.config.js). This extension's id is the app's + ".widgets".
    static let appGroup: String = {
        let id = Bundle.main.bundleIdentifier ?? ""
        return "group." + (id.hasSuffix(".widgets") ? String(id.dropLast(".widgets".count)) : id)
    }()
}

enum SprigSettings {
    nonisolated(unsafe) static let defaults = UserDefaults(suiteName: SharedStore.appGroup) ?? .standard
}

extension Side: AppEnum {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Side"
    static let caseDisplayRepresentations: [Side: DisplayRepresentation] = [.left: "Left", .right: "Right"]
}

extension DiaperKind: AppEnum {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Diaper"
    static let caseDisplayRepresentations: [DiaperKind: DisplayRepresentation] = [
        .pee: "Pee", .poop: "Poop", .both: "Pee and Poop",
    ]
}

struct QuickLogDiaperIntent: AppIntent {
    static let title: LocalizedStringResource = "Quick Log Diaper"
    @Parameter(title: "Type") var kind: DiaperKind
    init() {}
    init(kind: DiaperKind) { self.kind = kind }
    func perform() async throws -> some IntentResult {
        PendingActions.logDiaper(kind)
        return .result()
    }
}

/// While potty training, the widgets' pee and poop buttons: in the potty. Not offered to Shortcuts.
struct QuickLogPottyIntent: AppIntent {
    static let title: LocalizedStringResource = "Quick Log Potty"
    static let isDiscoverable = false
    @Parameter(title: "Type") var kind: DiaperKind
    init() {}
    init(kind: DiaperKind) { self.kind = kind }
    func perform() async throws -> some IntentResult {
        PendingActions.logPotty(kind)
        return .result()
    }
}

/// Same as tapping a side in the app: start, switch sides, or pause the running side. A
/// LiveActivityIntent, so iOS runs the app's copy (plugins/app-intents), which also updates the
/// Live Activity; this one queues the tap if the app's can't run.
struct NursingTapIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Tap Nursing Side"
    static let isDiscoverable = false
    @Parameter(title: "Side") var side: Side
    init() {}
    init(side: Side) { self.side = side }
    func perform() async throws -> some IntentResult {
        PendingActions.tap(side)
        return .result()
    }
}

/// The widget's button for the side that isn't up next. Starting off-turn is asked about, as on
/// Today, so this opens the app, which asks (src/widgets/pending.ts). With no feed before, there
/// is nothing to ask and it just starts.
struct StartOtherSideIntent: AppIntent {
    static let title: LocalizedStringResource = "Start Other Side"
    static let isDiscoverable = false
    static let openAppWhenRun = true
    @Parameter(title: "Side") var side: Side
    init() {}
    init(side: Side) { self.side = side }
    func perform() async throws -> some IntentResult {
        PendingActions.startOtherSide(side)
        return .result()
    }
}

struct StartSuggestedNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Start Nursing on Next Side"
    static let description = IntentDescription("Starts the timer on the side the last feed finished on.")
    func perform() async throws -> some IntentResult {
        let s = WidgetSnapshot.read()
        if s.nursing?.runningSide == nil {
            PendingActions.start(s.nursing?.lastSide ?? s.nextSide)
        }
        return .result()
    }
}

/// The Lock Screen timer's button: Woke up on a sleep, Done on tummy time. iOS runs the app's copy
/// (plugins/app-intents); this one queues the tap if the app's can't run.
struct StopTimerIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Stop Timer"
    static let isDiscoverable = false
    @Parameter(title: "Kind") var kind: String
    init() {}
    init(kind: String) { self.kind = kind }
    func perform() async throws -> some IntentResult {
        PendingActions.stopTimer(kind)
        return .result()
    }
}

struct FinishNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Finish Nursing"
    static let description = IntentDescription("Stops the timer and saves the feed.")
    func perform() async throws -> some IntentResult {
        PendingActions.finish()
        return .result()
    }
}
