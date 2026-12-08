import ActivityKit
import Foundation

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

extension NursingActivityAttributes.ContentState {
    init(feed: Feed) {
        let running = feed.runningSegment
        var left = 0.0, right = 0.0
        for segment in feed.segments where segment.end != nil {
            if segment.side == .left { left += segment.seconds() } else { right += segment.seconds() }
        }
        self.init(
            runningSide: running?.side,
            runningSince: running?.start,
            leftBefore: left,
            rightBefore: right,
            lastSide: feed.lastSide
        )
    }
}
