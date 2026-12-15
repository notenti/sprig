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
/// as a time of day, so a feed's time there always carries its units: "4 min, 41 sec", or in a tight
/// spot just "4 min". (Today, in the app, keeps the stopwatch: its tile already says what the number is.)
enum FeedTimeDetail {
    /// Minutes and seconds ("4 min, 41 sec"; "1 hr, 2 min" past the hour), for a figure with room.
    case seconds
    /// Minutes only ("4 min"; "1 hr, 2 min"), for a small tile, the island or a lock screen circle.
    case minutes

    var fields: Set<Date.ComponentsFormatStyle.Field> {
        switch self {
        case .seconds: [.hour, .minute, .second]
        case .minutes: [.hour, .minute]
        }
    }
}

/// A feed's time that keeps counting up on its own, with its units ("4 min, 41 sec").
struct FeedTimeText: View {
    let since: Date
    var detail: FeedTimeDetail = .seconds
    var body: some View {
        Text(.currentDate, format: .offset(to: since, allowedFields: detail.fields, maxFieldCount: 2, sign: .never))
            .monospacedDigit()
    }
}

/// One side's time in a feed: counts up while that side runs, fixed otherwise.
struct SideTimerText: View {
    let side: Side
    let state: NursingActivityAttributes.ContentState
    var detail: FeedTimeDetail = .seconds
    var body: some View {
        if let start = state.timerStart(side) {
            FeedTimeText(since: start, detail: detail)
        } else {
            Text(Fmt.feedTime(state.before(side), seconds: detail == .seconds)).monospacedDigit()
        }
    }
}

/// The whole feed's time: counts up while any side runs, fixed while paused.
struct TotalTimerText: View {
    let state: NursingActivityAttributes.ContentState
    var detail: FeedTimeDetail = .seconds
    var body: some View {
        if let start = state.totalTimerStart {
            FeedTimeText(since: start, detail: detail)
        } else {
            Text(Fmt.feedTime(state.totalBefore, seconds: detail == .seconds)).monospacedDigit()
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

    var body: some View {
        if let n = snapshot.nursing {
            VStack(spacing: 0) {
                HStack(spacing: 2) {
                    Glyph(n.isPaused ? "pause" : "nursing", size: 10)
                    Text(n.currentSide.name).font(.allo(size: 10, .semibold))
                }
                SideTimerText(side: n.currentSide, state: n, detail: .minutes)
                    .font(.allo(size: 11, .semibold))
                    .minimumScaleFactor(0.7)
                    .multilineTextAlignment(.center)
            }
            .padding(6)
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
        VStack(alignment: .leading, spacing: 1) {
            if let n = snapshot.nursing {
                HStack(spacing: 4) {
                    Glyph(n.isPaused ? "pause" : "nursing", size: 14)
                    Text(n.feedingLabel)
                    SideTimerText(side: n.currentSide, state: n, detail: .minutes)
                }
                .font(.allo(.headline))
                HStack(spacing: 3) {
                    Text(n.currentSide.other.name)
                    SideTimerText(side: n.currentSide.other, state: n, detail: .minutes)
                    Text("· total")
                    // A live timer takes all the width it is offered, so it goes last.
                    TotalTimerText(state: n, detail: .minutes)
                }
                .font(.allo(.caption))
            } else {
                Text("Start \(snapshot.nextSide.name)")
                    .font(.allo(.headline))
                Text(lastFeedLine)
                    .font(.allo(.caption))
            }
            HStack(spacing: 8) {
                HStack(spacing: 2) {
                    Glyph("pee", size: 14)
                    Text(Fmt.since(snapshot.lastPee, now: now))
                }
                HStack(spacing: 2) {
                    Glyph("poop", size: 14)
                    Text(Fmt.since(snapshot.lastPoop, now: now))
                }
                // Only for a parent who pumps: the last session, while it's from the last day.
                if let pump = snapshot.lastPump, now.timeIntervalSince(pump) < 24 * 3600 {
                    HStack(spacing: 2) {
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
                Text("\(n.feedingLabel) · \(Text(.currentDate, format: .offset(to: start, allowedFields: FeedTimeDetail.minutes.fields, maxFieldCount: 2, sign: .never)))")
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
