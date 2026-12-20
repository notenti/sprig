import ActivityKit
import Foundation

// The app's copy (modules/live-activity/ios/NursingActivityAttributes.swift) starts and updates
// the activity; ActivityKit matches the two by type name and JSON, so keep them the same.

/// Live Activity for a running nursing session (Lock Screen + Dynamic Island).
struct NursingActivityAttributes: ActivityAttributes, Sendable {
    struct ContentState: Codable, Hashable, Sendable {
        /// Side currently timing, or nil when paused.
        var runningSide: Side?
        var runningSince: Date?
        /// Seconds already logged on each side, not counting the running segment.
        var leftBefore: TimeInterval
        var rightBefore: TimeInterval
        var lastSide: Side?

        func before(_ side: Side) -> TimeInterval { side == .left ? leftBefore : rightBefore }

        /// A start date such that a count-up timer from it shows this side's total time.
        func timerStart(_ side: Side) -> Date? {
            guard runningSide == side, let runningSince else { return nil }
            return runningSince.addingTimeInterval(-before(side))
        }

        /// A start date such that a count-up timer shows the whole session's time.
        var totalTimerStart: Date? {
            runningSince?.addingTimeInterval(-(leftBefore + rightBefore))
        }

        var isPaused: Bool { runningSide == nil }

        func seconds(_ side: Side, now: Date = .now) -> TimeInterval {
            if let start = timerStart(side) { return now.timeIntervalSince(start) }
            return before(side)
        }

        var totalBefore: TimeInterval { leftBefore + rightBefore }
    }

    var startedAt: Date
}

/// The app's copy (modules/live-activity/ios/NursingActivityAttributes.swift) starts and ends the pumping
/// session's activity; keep the two the same.
struct PumpingActivityAttributes: ActivityAttributes, Sendable, Equatable {
    struct ContentState: Codable, Hashable, Sendable {}

    var startedAt: Date
    var entryId: String
}

/// A sleep, tummy time, timed bottle or the Next feed card (modules/live-activity's TimerActivityAttributes).
struct TimerActivityAttributes: ActivityAttributes, Sendable, Equatable {
    struct ContentState: Codable, Hashable, Sendable {}

    /// "sleep", "tummyTime", "bottle" or "nextFeed".
    var kind: String
    var startedAt: Date
    var entryId: String?
    var until: Date?
    var side: Side?
}
