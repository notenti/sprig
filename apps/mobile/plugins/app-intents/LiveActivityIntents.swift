import AppIntents
internal import SprigLiveActivity

// The Live Activity's and widgets' nursing buttons, compiled into the app target (by
// plugins/withAppIntents.js) so iOS runs them in the app's process, where a Live Activity can be
// started and updated. The widget extension has the same intents (targets/widget/SpikeStubs.swift):
// type names, titles and parameters must match.

enum Side: String, AppEnum {
    case left, right

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Side"
    static let caseDisplayRepresentations: [Side: DisplayRepresentation] = [.left: "Left", .right: "Right"]

    var nursing: NursingSide { self == .left ? .left : .right }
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
    func perform() async throws -> some IntentResult {
        await LiveActivities.startSuggested()
        return .result()
    }
}

struct FinishNursingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Finish Nursing"
    static let description = IntentDescription("Stops the timer and saves the feed.")
    func perform() async throws -> some IntentResult {
        await LiveActivities.finish()
        return .result()
    }
}
