import ActivityKit
import Foundation

// The Live Activity's attributes. ActivityKit matches them to the widget extension's copy
// (targets/widget/NursingActivity.swift) by type name and JSON, so the name, the fields and the
// side's raw values must stay the same in both.

public enum NursingSide: String, Codable, Hashable, Sendable {
    case left, right
    public var other: NursingSide { self == .left ? .right : .left }
}

public struct NursingActivityAttributes: ActivityAttributes, Sendable {
    public struct ContentState: Codable, Hashable, Sendable {
        /// Side currently timing, or nil when paused.
        public var runningSide: NursingSide?
        public var runningSince: Date?
        /// Seconds already logged on each side, not counting the running segment.
        public var leftBefore: TimeInterval
        public var rightBefore: TimeInterval
        public var lastSide: NursingSide?

        public init(runningSide: NursingSide?, runningSince: Date?, leftBefore: TimeInterval, rightBefore: TimeInterval, lastSide: NursingSide?) {
            self.runningSide = runningSide
            self.runningSince = runningSince
            self.leftBefore = leftBefore
            self.rightBefore = rightBefore
            self.lastSide = lastSide
        }

        /// Ends the running turn, adding its time to that side.
        mutating func close(at now: Date) {
            guard let side = runningSide, let since = runningSince else { return }
            let seconds = max(0, now.timeIntervalSince(since))
            if side == .left { leftBefore += seconds } else { rightBefore += seconds }
            runningSide = nil
            runningSince = nil
        }

        /// The app's Tracker rules (src/data/tracker.ts): start or switch to a side, or pause it
        /// when it's running and `pausing`.
        func after(_ side: NursingSide, pausing: Bool, at now: Date) -> ContentState {
            var n = self
            let wasRunning = runningSide
            if wasRunning == side && !pausing { return n }
            n.close(at: now)
            if wasRunning != side {
                n.runningSide = side
                n.runningSince = now
                n.lastSide = side
            }
            return n
        }

        static func starting(_ side: NursingSide, at now: Date) -> ContentState {
            ContentState(runningSide: side, runningSince: now, leftBefore: 0, rightBefore: 0, lastSide: side)
        }
    }

    public var startedAt: Date

    public init(startedAt: Date) { self.startedAt = startedAt }
}

/// The pumping session's Live Activity: a count-up from its start, and Done opens the session's sheet in the app
/// to log how much. The widget extension's copy (targets/widget/NursingActivity.swift) must stay the same.
public struct PumpingActivityAttributes: ActivityAttributes, Sendable, Equatable {
    public struct ContentState: Codable, Hashable, Sendable {
        public init() {}
    }

    public var startedAt: Date
    /// The pump entry's id, for Done's link (sprig://event?id=…).
    public var entryId: String

    public init(startedAt: Date, entryId: String) {
        self.startedAt = startedAt
        self.entryId = entryId
    }
}
