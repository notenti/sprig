import SwiftUI
import WidgetKit

// Lock Screen widget content. It lives in Shared so the app's debug gallery can draw the same views
// the widget does. Each one leads with the decision: between feeds, the side to start on; during a
// feed, the side in use and its own time.

/// Elapsed time since a date that keeps ticking on its own ("1 hr, 20 min").
struct AgoText: View {
    let date: Date?
    var body: some View {
        if let date {
            Text(.currentDate, format: .offset(to: date, allowedFields: [.day, .hour, .minute], maxFieldCount: 2, sign: .never))
        } else {
            Text("—")
        }
    }
}

/// How much of a running time to say. Outside the app a bare "4:41" sits beside the real clock and reads
/// as a time of day, so a feed's time there always carries its units, in the app's own short notation
/// ("1h 33m" in the since strip): "4m 41s". Running and paused say the same words (Fmt.feedTime).
/// (Today, in the app, keeps the stopwatch: its tile already says what the number is.)
enum FeedTimeDetail {
    /// Minutes and seconds ("4m 41s"; "1h 2m" past the hour), for a figure with room.
    case seconds
    /// Minutes only ("4m"; "1h 2m"), for a side tile, the island or a lock screen circle.
    case minutes
}

/// A feed's time that keeps counting up on its own, with its units ("4m 41s", or "4m").
struct FeedTimeText: View {
    let since: Date
    var detail: FeedTimeDetail = .seconds
    var body: some View {
        Text(.durationOffset(to: since), format: Fmt.feedTimeStyle(seconds: detail == .seconds))
            .monospacedDigit()
    }
}

/// One side's time in a feed: counts up while that side runs, fixed otherwise. With `at` (a Home Screen
/// widget's entry date) it's drawn as of then, in minutes: the live text doesn't tick on the Home Screen,
/// so there the widget's own timeline moves it on once a minute.
struct SideTimerText: View {
    let side: Side
    let state: NursingActivityAttributes.ContentState
    var detail: FeedTimeDetail = .seconds
    var at: Date? = nil
    var body: some View {
        if let start = state.timerStart(side), let at {
            Text(Fmt.feedTime(at.timeIntervalSince(start), seconds: false)).monospacedDigit()
        } else if let start = state.timerStart(side) {
            FeedTimeText(since: start, detail: detail)
        } else {
            Text(Fmt.feedTime(state.before(side), seconds: detail == .seconds && at == nil)).monospacedDigit()
        }
    }
}

/// The whole feed's time: counts up while any side runs, fixed while paused.
/// With `at`, as of that date in minutes, as SideTimerText's.
struct TotalTimerText: View {
    let state: NursingActivityAttributes.ContentState
    var detail: FeedTimeDetail = .seconds
    var at: Date? = nil
    var body: some View {
        if let start = state.totalTimerStart, let at {
            Text(Fmt.feedTime(at.timeIntervalSince(start), seconds: false)).monospacedDigit()
        } else if let start = state.totalTimerStart {
            FeedTimeText(since: start, detail: detail)
        } else {
            Text(Fmt.feedTime(state.totalBefore, seconds: detail == .seconds && at == nil)).monospacedDigit()
        }
    }
}

extension NursingActivityAttributes.ContentState {
    /// The side to talk about: the running one, or the one paused on.
    var currentSide: Side { runningSide ?? lastSide ?? .left }

    /// feedingTitle in src/data/model.ts: "Feeding · Left", or "Feeding · paused".
    var feedingLabel: String { runningSide.map { "Feeding · \($0.name)" } ?? "Feeding · paused" }

    /// nextStartSide in src/data/model.ts: the side finished on, or the other one when only one
    /// side was fed. Read after the running turn is closed.
    var nextStartSide: Side? {
        guard let lastSide else { return nil }
        return before(lastSide.other) > 0 ? lastSide : lastSide.other
    }
}

/// Circle: the side to start on, or the side in use with its own time.
struct AccessoryCircularView: View {
    let snapshot: WidgetSnapshot
    let now: Date

    var body: some View {
        if let n = snapshot.nursing {
            VStack(spacing: 0) {
                HStack(spacing: Space.part) {
                    Glyph(n.isPaused ? "pause" : "nursing", size: 10)
                    Text(n.currentSide.name).font(.allo(size: 10, .semibold))
                }
                SideTimerText(side: n.currentSide, state: n, detail: .minutes, at: now)
                    .font(.allo(size: 11, .semibold))
                    .minimumScaleFactor(0.7)
                    .multilineTextAlignment(.center)
            }
            .padding(Space.part)
        } else {
            VStack(spacing: 0) {
                Text("Start").font(.allo(size: 10))
                Text(snapshot.nextSide.name).font(.allo(size: 13, .semibold))
            }
        }
    }
}

/// The curved label under the circle: time since the last feed.
struct AccessoryCircularLabel: View {
    let snapshot: WidgetSnapshot
    var body: some View {
        if let nursing = snapshot.nursing {
            Text(nursing.runningSide == nil ? "Paused" : "Feeding")
        } else {
            AgoText(date: snapshot.lastFedAt)
        }
    }
}

/// Three lines: the decision, the detail behind it, then pee and poop.
struct AccessoryRectangularView: View {
    let snapshot: WidgetSnapshot
    let now: Date

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let n = snapshot.nursing {
                HStack(spacing: Space.part) {
                    Glyph(n.isPaused ? "pause" : "nursing", size: 14)
                    Text(n.feedingLabel)
                    SideTimerText(side: n.currentSide, state: n, detail: .minutes, at: now)
                }
                .font(.allo(.headline))
                HStack(spacing: Space.part) {
                    Text(n.currentSide.other.name)
                    SideTimerText(side: n.currentSide.other, state: n, detail: .minutes, at: now)
                    Text("· total")
                    TotalTimerText(state: n, detail: .minutes, at: now)
                }
                .font(.allo(.caption))
            } else {
                Text("Start \(snapshot.nextSide.name)")
                    .font(.allo(.headline))
                Text(lastFeedLine)
                    .font(.allo(.caption))
            }
            HStack(spacing: Space.near) {
                HStack(spacing: Space.part) {
                    Glyph("pee", size: 14)
                    Text(Fmt.since(snapshot.lastPee, now: now))
                }
                HStack(spacing: Space.part) {
                    Glyph("poop", size: 14)
                    Text(Fmt.since(snapshot.lastPoop, now: now))
                }
                // Only for a parent who pumps: the last session, while it's from the last day.
                if let pump = snapshot.lastPump, now.timeIntervalSince(pump) < 24 * 3600 {
                    HStack(spacing: Space.part) {
                        Glyph("pump", size: 14)
                        Text(Fmt.since(pump, now: now))
                    }
                }
            }
            .font(.allo(.caption))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }

    /// "Fed 3h 50m ago · ended left" — why this side is next — or "Bottle 3 oz · 20m ago" when a
    /// bottle came after it.
    private var lastFeedLine: String {
        if snapshot.bottleIsLatest {
            return "\(snapshot.lastBottleTitle) · \(Fmt.ago(snapshot.lastBottle, now: now))"
        }
        guard let start = snapshot.lastFeedStart else { return "No feeds yet" }
        let ended = snapshot.lastFeedSide.map { " · ended \($0.name.lowercased())" } ?? ""
        return "Fed \(Fmt.ago(start, now: now))\(ended)"
    }
}

/// One line above the clock.
struct AccessoryInlineView: View {
    let snapshot: WidgetSnapshot
    let now: Date

    var body: some View {
        if let n = snapshot.nursing {
            if n.isPaused {
                Text("\(n.feedingLabel) · \(Fmt.feedTime(n.before(n.currentSide), seconds: false))")
            } else if let start = n.timerStart(n.currentSide) {
                Text("\(n.feedingLabel) · \(Fmt.feedTime(now.timeIntervalSince(start), seconds: false))")
            } else {
                Text(n.feedingLabel)
            }
        } else if snapshot.lastFedAt != nil {
            Text("Start \(snapshot.nextSide.name) · fed \(Fmt.ago(snapshot.lastFedAt, now: now))")
        } else {
            Text("Sprig · no feeds yet")
        }
    }
}
