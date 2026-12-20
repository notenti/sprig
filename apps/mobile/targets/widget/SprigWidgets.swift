import WidgetKit
import SwiftUI
import AppIntents

// The iPhone widgets, controls and Live Activity. Buttons and controls queue their tap for the app
// (PendingActions.swift); the nursing ones run in the app, which also updates the Live Activity.
@main
struct SprigWidgetBundle: WidgetBundle {
    var body: some Widget {
        StatusWidget()
        QuickLogWidget()
        LogPeeControl()
        LogPoopControl()
        LogPeeAndPoopControl()
        StartNursingControl()
        NursingLiveActivity()
        PumpingLiveActivity()
        TimerLiveActivity()
    }
}

// MARK: - Timeline

struct SprigEntry: TimelineEntry {
    var date: Date
    var snapshot: WidgetSnapshot
    /// Each minute's entry checks Midnight's hours, so the widget switches within a minute of them.
    var midnight: Bool { Midnight.isOn(at: date) }
}

struct SprigProvider: TimelineProvider {
    func placeholder(in context: Context) -> SprigEntry {
        SprigEntry(date: .now, snapshot: .preview)
    }

    func getSnapshot(in context: Context, completion: @escaping (SprigEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : SprigEntry(date: .now, snapshot: .read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SprigEntry>) -> Void) {
        let now = Date.now
        let snapshot = WidgetSnapshot.read(now: now)
        // The app reloads widgets on every change. Between changes, one entry a minute keeps the
        // short "9m" times current; the snapshot is re-read each hour so "today" rolls over at midnight.
        let start = Calendar.current.dateInterval(of: .minute, for: now)?.start ?? now
        var entries = (0..<60).map { i in
            let date = start.addingTimeInterval(Double(i) * 60)
            return SprigEntry(date: max(date, now), snapshot: i == 0 ? snapshot : .read(now: date))
        }
        // A running feed's "3m" turns over on the feed's own minutes, not the clock's, so it says what
        // the Live Activity says: an entry at each whole minute of this side's and the whole feed's time.
        if let n = snapshot.nursing {
            for feedStart in [n.runningSide.flatMap { n.timerStart($0) }, n.totalTimerStart].compactMap({ $0 }) {
                let done = (now.timeIntervalSince(feedStart) / 60).rounded(.down)
                for k in 1...60 {
                    let date = feedStart.addingTimeInterval((done + Double(k)) * 60)
                    entries.append(SprigEntry(date: date, snapshot: .read(now: date)))
                }
            }
        }
        // A diaper just logged from a widget shows "Logged" until this entry puts the tile back.
        if let q = snapshot.quickLog {
            let back = q.date.addingTimeInterval(QuickLog.confirmation)
            if back > now { entries.append(SprigEntry(date: back, snapshot: snapshot)) }
        }
        entries.sort { $0.date < $1.date }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// MARK: - Shared pieces

struct SideDot: View {
    let side: Side
    var size: CGFloat = 20
    var body: some View {
        Glyph("nursing", size: size * 0.9)
            .foregroundStyle(Theme.color(side))
            .widgetAccentable()
            .accessibilityLabel(side.name)
    }
}

/// A side button: what tapping does as a symbol on top, then the side's name and a caption.
struct SideTile<Caption: View>: View {
    let side: Side
    let symbol: String
    var filled = false
    @ViewBuilder let caption: Caption
    @Environment(\.midnight) private var midnight

    var body: some View {
        let look = Theme.tile(Theme.color(side), filled: filled, midnight: midnight, outlined: true)
        VStack(spacing: Space.part) {
            Glyph(symbol, size: Theme.tileGlyph)
            HStack(spacing: Space.part) {
                Text(side.name).fontWeight(.semibold)
                caption
            }
            .font(.allo(.caption))
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
        .foregroundStyle(look.ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .tileBackground(RoundedRectangle(cornerRadius: Theme.corner, style: .continuous), look)
    }
}

/// A side button during a feed, shared by the widget and the Live Activity.
/// The running side pauses; the other side starts (play, as on Today), which switches to it.
struct NursingSideButton: View {
    let side: Side
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        let running = state.runningSide == side
        let symbol = running ? "pause" : "play"
        Button(intent: NursingTapIntent(side: side)) {
            SideTile(side: side, symbol: symbol, filled: running) {
                // A live timer takes all the width it can, so pin it to stay beside its heart.
                SideTimerText(side: side, state: state, detail: .minutes)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .frame(width: 48, alignment: .leading)
            }
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Status widget (home + lock screen)

struct StatusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigStatus", provider: SprigProvider()) { entry in
            StatusWidgetView(entry: entry)
                .font(.allo(.body))
                .midnight(entry.midnight)
                // iOS draws the background outside the view's traits, so Midnight's black is named.
                .containerBackground(entry.midnight ? Theme.midnightPaper : Theme.paper, for: .widget)
        }
        .configurationDisplayName("Since last feed")
        .description("Which side to start on, how the last feed went, and time since the last pee and poop.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct StatusWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SprigEntry

    private var s: WidgetSnapshot { entry.snapshot }

    var body: some View {
        switch family {
        case .accessoryCircular: circular
        case .accessoryRectangular: rectangular
        case .accessoryInline: inline
        case .systemMedium: medium
        default: small
        }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: Space.near) {
            if let n = s.nursing {
                nursingNow(n)
            } else {
                startNext
            }
            Spacer(minLength: 0)
            diaperRow
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Idle: which side to start on, how the last feed went, and how long ago it ended.
    private var startNext: some View {
        VStack(alignment: .leading, spacing: Space.near) {
            HStack(spacing: Space.part) {
                Text("Start").foregroundStyle(.secondary)
                Text(s.nextSide.name).fontWeight(.semibold).foregroundStyle(Theme.color(s.nextSide))
            }
            .font(.allo(.headline))
            if let runs = s.lastFeedRuns, !runs.isEmpty {
                SideRunsText(runs: runs)
                    .font(.allo(.caption, .medium))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            HStack(spacing: Space.part) {
                if s.bottleIsLatest {
                    // A bottle since the last nursing: it's the last feed, but the next breast is unchanged.
                    Glyph(EventKind.bottle.glyph, size: 14).foregroundStyle(Theme.bottle)
                    Text("\(s.lastBottleTitle), \(Fmt.ago(s.lastBottle, now: entry.date))")
                } else {
                    Text("Fed")
                    Text(Fmt.ago(s.lastFeedStart, now: entry.date))
                }
            }
            .font(.allo(.caption))
            .foregroundStyle(.secondary)
            .lineLimit(1)
        }
    }

    /// Feeding: the side in use and its own time first, then the other side and the total.
    private func nursingNow(_ n: NursingActivityAttributes.ContentState) -> some View {
        let side = n.runningSide ?? n.lastSide ?? .left
        return VStack(alignment: .leading, spacing: Space.part) {
            FeedingHeading(state: n)
            SideTimerText(side: side, state: n, at: entry.date)
                .font(Theme.figure(28))
                .foregroundStyle(Theme.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
            // The small widget has room for one more figure: the whole feed's time (the other side's
            // is on the medium widget and the Live Activity).
            HStack(spacing: Space.part) {
                Text("Total")
                TotalTimerText(state: n, detail: .minutes, at: entry.date)
            }
            .font(.allo(.caption))
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
    }

    /// Time since the last pee and poop, short enough to share one line.
    private var diaperRow: some View {
        HStack(spacing: Space.near) {
            HStack(spacing: Space.part) {
                Glyph("pee", size: 14).foregroundStyle(Theme.pee)
                Text(Fmt.since(s.lastPee, now: entry.date))
            }
            HStack(spacing: Space.part) {
                Glyph("poop", size: 14).foregroundStyle(Theme.poop)
                Text(Fmt.since(s.lastPoop, now: entry.date))
            }
        }
        .font(.allo(.caption))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }

    /// The same layout as Android's Since last widget: Today's since strip, "3h 26m / since feed" and
    /// "2h 42m / since diaper", over a row of its tiles. Idle: start the side up next, pee, poop. During a
    /// feed: pause or resume, Done, pee, poop.
    private var medium: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: 0) {
                Group {
                    if let n = s.nursing {
                        SinceSentence(note: s.nursingStart.map { "Started \(Fmt.time($0))" }) {
                            TotalTimerText(state: n, at: entry.date)
                        } line: {
                            FeedingHeading(state: n)
                        }
                    } else {
                        SinceSentence(note: s.lastFedAt.map { "\(s.bottleIsLatest ? "Bottle at" : "At") \(Fmt.time($0))" } ?? "No feed yet") {
                            Text(s.lastFedAt.map { Fmt.sinceFigure($0, now: entry.date) } ?? "—")
                        } line: {
                            HStack(spacing: Space.part) {
                                Glyph(s.bottleIsLatest ? EventKind.bottle.glyph : "nursing", size: 13)
                                    .foregroundStyle(s.bottleIsLatest ? Theme.bottle : Theme.ink)
                                Text("since feed")
                            }
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                StripRule()
                if s.isPotty {
                    SinceSentence(note: s.peeNote) {
                        Text(s.lastPee.map { Fmt.sinceFigure($0, now: entry.date) } ?? "—")
                    } line: {
                        HStack(spacing: Space.part) {
                            Glyph("pee", size: 13).foregroundStyle(Theme.pee)
                            Text("since pee")
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    SinceSentence(note: diaperNote) {
                        Text(s.lastDiaper.map { Fmt.sinceFigure($0.at, now: entry.date) } ?? "—")
                    } line: {
                        HStack(spacing: Space.part) {
                            DiaperGlyph(kind: s.lastDiaper?.kind ?? .both, size: 13)
                            Text("since diaper")
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            Spacer(minLength: Space.near)
            HStack(spacing: Space.near) {
                if let n = s.nursing {
                    SideActionTile(snapshot: s, state: n)
                    DoneTileButton()
                } else {
                    SideActionTile(snapshot: s, state: nil)
                }
                DiaperTileButton(kind: .pee, title: "Pee", tint: Theme.pee, snapshot: s, now: entry.date)
                DiaperTileButton(kind: .poop, title: "Poop", tint: Theme.poop, snapshot: s, now: entry.date)
            }
            .frame(height: 58)
        }
    }

    /// "At 3:10 PM", or when the other kind was longer ago, "Poop 1d ago".
    private var diaperNote: String {
        guard let d = s.lastDiaper else { return "No diaper yet" }
        guard let other = d.other else { return "At \(Fmt.time(d.at))" }
        return "\(d.kind == .pee ? "Poop" : "Pee") \(Fmt.since(other, now: entry.date)) ago"
    }

    private var circular: some View {
        ZStack {
            AccessoryWidgetBackground()
            AccessoryCircularView(snapshot: s, now: entry.date)
        }
        .widgetLabel { AccessoryCircularLabel(snapshot: s) }
    }

    private var rectangular: some View {
        AccessoryRectangularView(snapshot: s, now: entry.date)
    }

    private var inline: some View {
        AccessoryInlineView(snapshot: s, now: entry.date)
    }
}

/// What's running, after its mark: "Feeding · Left" in the side's color after the nursing glyph, or
/// "Paused" in gray after pause. The heading of every feeding view (small, medium, Live Activity).
struct FeedingHeading: View {
    let state: NursingActivityAttributes.ContentState

    var body: some View {
        HStack(spacing: Space.part) {
            Glyph(state.isPaused ? "pause" : "nursing", size: 13)
            Text(state.feedingLabel)
        }
        .font(.allo(.caption, .semibold))
        .foregroundStyle(state.runningSide.map { Theme.color($0) } ?? Color.secondary)
        .lineLimit(1)
    }
}

/// One of Today's since columns, read as a sentence: the figure, then after a glyph what it's since
/// (or what's running), then the clock time.
struct SinceSentence<Value: View, Line: View>: View {
    let note: String?
    @ViewBuilder let value: Value
    @ViewBuilder let line: Line

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            value
                .font(Theme.figure(24))
                .foregroundStyle(Theme.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .frame(height: 29, alignment: .leading)
            line
                .font(.allo(.caption, .semibold))
                .foregroundStyle(Theme.ink)
                .lineLimit(1)
            if let note {
                Text(note)
                    .font(.allo(.caption2))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
    }
}

/// The hairline between since columns, as on Today.
struct StripRule: View {
    static let width: CGFloat = 1 + 2 * Space.inset
    var body: some View {
        Rectangle().fill(Theme.hairline).frame(width: 1, height: 34).padding(.horizontal, Space.inset)
    }
}

/// The side's tile: Start the side up next (solid, outlined at Midnight), or during a feed pause the
/// side in use (solid) or resume it (tinted), as on Today and Android's widget.
struct SideActionTile: View {
    let snapshot: WidgetSnapshot
    let state: NursingActivityAttributes.ContentState?
    @Environment(\.midnight) private var midnight

    var body: some View {
        let side = state.map { $0.runningSide ?? $0.lastSide ?? snapshot.nextSide } ?? snapshot.nextSide
        let paused = state?.isPaused ?? false
        let verb = state == nil ? "Start" : paused ? "Resume" : "Pause"
        Button(intent: NursingTapIntent(side: side)) {
            ActionTile(title: verb, look: Theme.tile(Theme.color(side), filled: !paused, midnight: midnight, outlined: true), sub: side.name) {
                Glyph(state == nil || paused ? "play" : "pause", size: Theme.tileGlyph)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(verb) \(side.name.lowercased()) side")
    }
}

// MARK: - Quick log widget (small)

struct QuickLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SprigQuickLog", provider: SprigProvider()) { entry in
            QuickLogSmallView(snapshot: entry.snapshot, now: entry.date)
                .font(.allo(.body))
                .midnight(entry.midnight)
                // iOS draws the background outside the view's traits, so Midnight's black is named.
                .containerBackground(entry.midnight ? Theme.midnightPaper : Theme.paper, for: .widget)
        }
        .configurationDisplayName("Quick Log")
        .description("Start the side up next, or log a pee, poop or both, without opening the app.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

// MARK: - Control Center / Lock Screen / Action button controls
// Controls draw in the system's own UI and take only SF Symbols, so they keep the closest matches.

struct LogPeeControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.pee") {
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .pee)) {
                Label("Log Pee", image: "symbol.pee")
            }
        }
        .displayName("Log Pee")
        .description("Logs a wet diaper.")
    }
}

struct LogPoopControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.poop") {
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .poop)) {
                Label("Log Poop", image: "symbol.poop")
            }
        }
        .displayName("Log Poop")
        .description("Logs a dirty diaper.")
    }
}

struct LogPeeAndPoopControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.both") {
            ControlWidgetButton(action: QuickLogDiaperIntent(kind: .both)) {
                Label("Log Pee + Poop", image: "symbol.peeAndPoop")
            }
        }
        .displayName("Log Pee + Poop")
        .description("Logs a wet and dirty diaper.")
    }
}

struct StartNursingControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dev.local.sprig.control.nursing") {
            ControlWidgetButton(action: StartSuggestedNursingIntent()) {
                Label("Start Nursing", image: "symbol.nursing")
            }
        }
        .displayName("Start Nursing")
        .description("Starts the timer on the next side.")
    }
}

// MARK: - Previews

#Preview("Status", as: .systemMedium) {
    StatusWidget()
} timeline: {
    SprigEntry(date: .now, snapshot: .preview)
}

/// The small Quick Log widget: one big feed button that also says how long since the last feed,
/// over a row of diaper tiles, as on Today. During a feed the big button pauses or resumes the side in
/// use and the row switches sides or finishes.
struct QuickLogSmallView: View {
    let snapshot: WidgetSnapshot
    let now: Date
    @Environment(\.midnight) private var midnight

    var body: some View {
        VStack(spacing: Space.near) {
            if let n = snapshot.nursing {
                nursingButton(n)
                HStack(spacing: Space.near) {
                    OtherSideTileButton(snapshot: snapshot, state: n)
                    DoneTileButton()
                }
                .frame(height: 52)
            } else {
                startButton
                HStack(spacing: Space.near) {
                    DiaperTileButton(kind: .pee, title: "Pee", tint: Theme.pee, snapshot: snapshot, now: now)
                    DiaperTileButton(kind: .poop, title: "Poop", tint: Theme.poop, snapshot: snapshot, now: now)
                    DiaperTileButton(kind: .both, title: "Both", tint: nil, snapshot: snapshot, now: now)
                }
                .frame(height: 52)
            }
        }
        .padding(Space.inset)
        .buttonStyle(.plain)
    }

    // MARK: Idle

    private var startButton: some View {
        let side = snapshot.nextSide
        let look = Theme.tile(Theme.color(side), filled: true, midnight: midnight, outlined: true)
        return Button(intent: NursingTapIntent(side: side)) {
            VStack(alignment: .leading, spacing: Space.part) {
                HStack(spacing: Space.part) {
                    Glyph("play", size: Theme.tileGlyph)
                    Text("Start \(side.name)").font(.allo(.headline))
                }
                Text(lastFed)
                    .font(.allo(.caption))
                    .opacity(0.85)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .foregroundStyle(look.ink)
            .padding(.horizontal, Space.inset)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .tileBackground(ContainerRelativeShape(), look)
        }
        .accessibilityLabel("Start \(side.name.lowercased()) side. \(lastFed)")
    }

    private var lastFed: String {
        guard let date = snapshot.lastFedAt else { return "First feed" }
        return "Fed \(Fmt.ago(date, now: now))"
    }

    // MARK: Nursing

    private func nursingButton(_ n: NursingActivityAttributes.ContentState) -> some View {
        let side = n.runningSide ?? n.lastSide ?? snapshot.nextSide
        let look = Theme.tile(Theme.color(side), filled: !n.isPaused, midnight: midnight, outlined: true)
        return Button(intent: NursingTapIntent(side: side)) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: Space.part) {
                    Glyph("nursing", size: Theme.tileGlyph)
                    // "Paused": short enough to sit between the two glyphs at full size, as Android's.
                    Text(n.isPaused ? "Paused" : n.feedingLabel)
                        .font(.allo(.caption, .semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Spacer(minLength: 0)
                    Glyph(n.isPaused ? "play" : "pause", size: Theme.tileGlyph)
                }
                SideTimerText(side: side, state: n, detail: .minutes, at: now)
                    .font(Theme.figure(28))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
            .foregroundStyle(look.ink)
            .padding(.horizontal, Space.inset)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .tileBackground(ContainerRelativeShape(), look)
        }
        .accessibilityLabel(n.isPaused ? "Resume \(side.name.lowercased()) side" : "Pause \(side.name.lowercased()) side")
    }
}

/// A diaper button, as on Today: pee and poop solid in their colors, both on wash with its glyph in
/// both colors. Its glyph sits above the word, as on Today's small tiles. Shows a check for a few
/// seconds after a tap. While potty training it logs a trip to the potty instead.
struct DiaperTileButton: View {
    let kind: DiaperKind
    let title: String
    let tint: Color?
    let snapshot: WidgetSnapshot
    let now: Date
    @Environment(\.midnight) private var midnight

    var body: some View {
        let logged = snapshot.quickLog.map { $0.kind == kind && $0.isShowing(at: now) } ?? false
        // Just logged, Both fills as Pee and Poop do: pee then poop, as the picked tile on Today.
        let filledBoth = logged && tint == nil
        let look = tint.map { Theme.tile($0, filled: true, midnight: midnight) }
            ?? (filledBoth ? (Theme.tile(Theme.poop, filled: true, midnight: midnight).fill, Theme.tile(Theme.pee, filled: true, midnight: midnight).ink, .clear) : (Theme.wash, Theme.ink, .clear))
        let left = filledBoth ? Theme.tile(Theme.pee, filled: true, midnight: midnight).fill : nil
        let tile = ActionTile(title: logged ? "Logged" : title, look: look, left: left) {
            if logged {
                Glyph("check", size: Theme.tileGlyph)
            } else if tint != nil {
                Glyph(kind == .pee ? "pee" : "poop", size: Theme.tileGlyph)
            } else {
                DiaperGlyph(kind: kind, size: Theme.tileGlyph)
            }
        }
        .invalidatableContent()
        let what = kind == .both ? "pee and poop" : title.lowercased()
        Group {
            if snapshot.isPotty {
                Button(intent: QuickLogPottyIntent(kind: kind)) { tile }
                    .accessibilityLabel(logged ? "\(title) logged" : "Log \(what) in the potty")
            } else {
                Button(intent: QuickLogDiaperIntent(kind: kind)) { tile }
                    .accessibilityLabel(logged ? "\(title) logged" : "Log \(title.lowercased())")
            }
        }
        .buttonStyle(.plain)
    }
}

/// During a feed: starts the other side (play, as Today's other-side tile), which switches to it, or
/// resumes on it when paused. Tinted in its side's color.
struct OtherSideTileButton: View {
    let snapshot: WidgetSnapshot
    let state: NursingActivityAttributes.ContentState
    @Environment(\.midnight) private var midnight

    var body: some View {
        let side = (state.runningSide ?? state.lastSide ?? snapshot.nextSide).other
        Button(intent: NursingTapIntent(side: side)) {
            ActionTile(title: side.name, look: Theme.tile(Theme.color(side), filled: false, midnight: midnight)) {
                Glyph("play", size: Theme.tileGlyph)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(state.isPaused ? "Resume on \(side.name.lowercased()) side" : "Switch to \(side.name.lowercased()) side")
    }
}

/// Finishes the feed: solid ink with a check, as Today's Done.
struct DoneTileButton: View {
    @Environment(\.midnight) private var midnight

    var body: some View {
        Button(intent: FinishNursingIntent()) {
            ActionTile(title: "Done", look: Theme.tile(Theme.ink, filled: true, midnight: midnight)) {
                Glyph("check", size: Theme.tileGlyph)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Finish feed")
    }
}

/// A small tile: its glyph over its name, in the look's ink, as Today's small tiles. Every widget
/// tile (Quick Log, medium, Live Activity) is this one: Theme.tileGlyph over a 12 pt word.
struct ActionTile<Icon: View>: View {
    let title: String
    let look: (fill: Color, ink: Color, outline: Color)
    /// Under the word, smaller: which side, for the side tiles ("Pause" over "Left"), so the word
    /// never has to shrink to fit a narrow tile.
    var sub: String? = nil
    /// A second fill for the tile's left half: a both diaper just logged is pee then poop, as on Today.
    var left: Color? = nil
    @ViewBuilder let icon: Icon

    var body: some View {
        VStack(spacing: Space.part) {
            icon
            VStack(spacing: 0) {
                Text(title)
                    .font(.allo(.caption, .semibold))
                if let sub {
                    Text(sub).font(.allo(.caption2, .medium))
                }
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
        .foregroundStyle(look.ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            if let left {
                GeometryReader { g in left.frame(width: g.size.width / 2).frame(maxHeight: .infinity) }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: Theme.corner, style: .continuous))
        .tileBackground(RoundedRectangle(cornerRadius: Theme.corner, style: .continuous), look)
        .contentShape(Rectangle())
    }
}
