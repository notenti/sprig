import SwiftUI
import SwiftData

struct TodayView: View {
    @Query(sort: \Feed.start, order: .reverse, animation: .snappy) private var feeds: [Feed]
    @Query(sort: \Diaper.date, order: .reverse, animation: .snappy) private var diapers: [Diaper]
    @Query(sort: \Event.date, order: .reverse, animation: .snappy) private var events: [Event]

    @State private var editing: EditTarget?
    @State private var detail: EntryDetailRequest?
    @State private var pendingDetailAction: EntryDetailAction?
    @AppStorage(SprigSettings.todayKindsKey, store: SprigSettings.defaults)
    private var todayKinds = SprigSettings.defaultTodayKinds

    private var activeFeed: Feed? { feeds.first { $0.isActive } }
    private var lastFeed: Feed? { feeds.first { !$0.isActive } }

    private var todayFeeds: [Feed] {
        feeds.prefix(40).filter { Calendar.current.isDateInToday($0.start) }
    }
    private var todayDiapers: [Diaper] {
        diapers.prefix(60).filter { Calendar.current.isDateInToday($0.date) }
    }
    private var todayEvents: [Event] {
        events.prefix(60).filter { Calendar.current.isDateInToday($0.date) }
    }
    /// The latest finished entry of a kind; a timer still going isn't "last".
    private func last(_ kind: EventKind) -> Event? { events.first { $0.kind == kind && !$0.isRunning } }
    private func running(_ kind: EventKind) -> Event? { events.first { $0.kind == kind && $0.isRunning } }

    /// The rows chosen in Settings, plus any type logged today or still running.
    private var rows: [EventKind] {
        let chosen = SprigSettings.todayKinds(todayKinds)
        let logged = Set(todayEvents.map(\.kind))
        let tummyRunning = running(.tummyTime) != nil
        return SprigSettings.todayOptionalKinds.filter {
            chosen.contains($0) || logged.contains($0) || ($0 == .tummyTime && tummyRunning)
        }
    }

    /// Edit and Delete from the detail sheet wait until it has gone.
    private func runDetailAction() {
        guard let action = pendingDetailAction else { return }
        pendingDetailAction = nil
        switch action {
        case .edit(let target): editing = target
        case .delete(let entry): withAnimation { entry.delete() }
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    SinceStrip(
                        lastFeed: lastFeed,
                        lastBottle: last(.bottle)?.date,
                        runningBottle: running(.bottle),
                        activeFeed: activeFeed,
                        lastPee: diapers.first(where: \.pee)?.date,
                        lastPoop: diapers.first(where: \.poop)?.date
                    )
                    .padding(.vertical, 20)

                    Divider()

                    NursingSection(
                        feed: activeFeed,
                        lastFeed: lastFeed,
                        lastBottle: last(.bottle),
                        runningBottle: running(.bottle),
                        onBottle: { editing = .newEvent(.bottle) },
                        onFinishBottle: { editing = .event($0) }
                    )
                    .padding(.vertical, 24)

                    Divider()

                    DiaperSection(last: diapers.first) { editing = .newDiaper($0) }
                        .padding(.vertical, 24)

                    Divider()

                    ForEach(rows) { kind in
                        Group {
                            if kind == .tummyTime {
                                TummyTimeSection(
                                    running: running(.tummyTime),
                                    today: todayEvents.filter { $0.kind == .tummyTime },
                                    onEdit: { editing = $0 }
                                )
                            } else {
                                QuickSection(kind: kind, last: last(kind)) { editing = .newEvent(kind) }
                            }
                        }
                        .transition(.opacity.combined(with: .move(edge: .top)))
                        Divider()
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        SectionHeader("Log", glyph: "list.bullet", tint: Theme.ink) {
                            NavigationLink {
                                DayTimelineView()
                            } label: {
                                HStack(spacing: 6) {
                                    DaySummaryText(
                                        feeds: todayFeeds.count + todayEvents.filter { $0.kind == .bottle && !$0.isRunning }.count,
                                        pee: todayDiapers.filter(\.pee).count,
                                        poop: todayDiapers.filter(\.poop).count
                                    )
                                    Image(systemName: "chevron.right")
                                        .font(.allo(.caption, .semibold))
                                        .foregroundStyle(.tertiary)
                                }
                                .contentShape(.rect)
                            }
                            .buttonStyle(.plain)
                            .accessibilityHint("Opens the full day")
                        }
                        .padding(.bottom, 4)

                        TodayLog(feeds: todayFeeds, diapers: todayDiapers, events: todayEvents) {
                            detail = $0
                        }
                    }
                    .padding(.top, 24)
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
            }
            .background(Theme.paper)
            .navigationTitle("Today")
            .toolbar {
                SidebarButton()
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("Add Past Feed", systemImage: Glyph.feed) { editing = .newFeed }
                        Button("Add Diaper", systemImage: Glyph.pee) { editing = .newDiaper(.pee) }
                        ForEach(EventKind.allCases) { kind in
                            Button("Add \(kind.title)", systemImage: kind.glyph) { editing = .newEvent(kind) }
                        }
                    } label: {
                        Label("Add", systemImage: "plus")
                    }
                }
            }
            .sheet(item: $editing) { EditorSheet(target: $0) }
            .sheet(item: $detail, onDismiss: runDetailAction) { request in
                EntryDetailSheet(request: request) { pendingDetailAction = $0 }
            }
            .onChange(of: AppRouter.shared.pendingDiaper, initial: true) { _, kind in
                // Opened from a widget's diaper button with "Ask for amount" on.
                guard let kind else { return }
                editing = .newDiaper(kind)
                AppRouter.shared.pendingDiaper = nil
            }
        }
    }

}

/// Time since the last feed, pee and poop: three columns split by hairlines, refreshed every minute.
struct SinceStrip: View {
    let lastFeed: Feed?
    var lastBottle: Date? = nil
    var runningBottle: Event? = nil
    let activeFeed: Feed?
    let lastPee: Date?
    let lastPoop: Date?

    var body: some View {
        // Every second while feeding; otherwise on the last feed's own minutes, so "since feed"
        // turns over on time.
        TimelineView(.periodic(from: feedingSince ?? lastFedAt ?? .now, by: feedingNow ? 1 : 60)) { context in
            HStack(spacing: 0) {
                column(
                    value: feedingClock(now: context.date) ?? Fmt.since(lastFedAt, now: context.date),
                    valueColor: feedingNow ? Theme.live : Theme.ink
                ) {
                    HStack(spacing: 4) {
                        Text(activeFeed != nil ? "Feeding" : runningBottle != nil ? "Bottle" : bottleIsLatest ? "Since bottle" : "Since feed")
                        if !bottleIsLatest, runningBottle == nil || activeFeed != nil,
                           let side = activeFeed.map({ $0.runningSide ?? $0.lastSide }) ?? lastFeed?.lastSide {
                            Text("·")
                            Cups(side: side, size: 10)
                        }
                    }
                }
                Divider().padding(.horizontal, 14)
                column(value: Fmt.since(lastPee, now: context.date)) {
                    Label("Since pee", systemImage: Glyph.pee).labelStyle(GlyphLabelStyle(tint: Theme.pee))
                }
                Divider().padding(.horizontal, 14)
                column(value: Fmt.since(lastPoop, now: context.date)) {
                    Label("Since poop", systemImage: Glyph.poop).labelStyle(GlyphLabelStyle(tint: Theme.poop, small: true))
                }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var feedingNow: Bool { activeFeed != nil || runningBottle != nil }

    private var feedingSince: Date? { activeFeed?.start ?? runningBottle?.date }

    /// The feed under way as a running clock: nursing time (pauses left out, so it's Left plus
    /// Right) or how long the bottle has been going.
    private func feedingClock(now: Date) -> String? {
        if let activeFeed { return Fmt.clock(activeFeed.totalSeconds(now: now)) }
        if let runningBottle { return Fmt.clock(runningBottle.elapsed(now: now)) }
        return nil
    }

    /// A bottle counts as a feed for "since", but doesn't change which breast is next.
    private var bottleIsLatest: Bool {
        guard activeFeed == nil, let lastBottle else { return false }
        return lastBottle > (lastFeed?.start ?? .distantPast)
    }

    private var lastFedAt: Date? { bottleIsLatest ? lastBottle : lastFeed?.start }

    private func column<Caption: View>(value: String, valueColor: Color = Theme.ink,
                                       @ViewBuilder caption: () -> Caption) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(value)
                .font(Theme.figure(22))
                .monospacedDigit()
                .foregroundStyle(valueColor)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .contentTransition(.numericText())
            caption()
                .font(.allo(.footnote))
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

/// A label whose glyph keeps its own color while the title stays secondary.
struct GlyphLabelStyle: LabelStyle {
    let tint: Color
    var small = false

    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 4) {
            configuration.icon
                .imageScale(small ? .small : .medium)
                .foregroundStyle(tint)
            configuration.title
        }
    }
}

struct DiaperPad: View {
    /// Opens the diaper sheet, where the time and amount are set before saving.
    let onPick: (DiaperKind) -> Void

    var body: some View {
        HStack(spacing: 10) {
            ForEach(DiaperKind.allCases) { kind in
                Button {
                    onPick(kind)
                } label: {
                    VStack(spacing: 8) {
                        DiaperGlyph(kind: kind).font(.allo(.title3)).frame(height: 26)
                        Text(kind.shortTitle)
                    }
                    .frame(maxWidth: .infinity, minHeight: 64)
                }
                .buttonStyle(kind.buttonStyle)
                .accessibilityLabel("Log \(kind.title.lowercased())")
                .accessibilityHint("Opens a sheet to set the time and amount")
            }
        }
    }
}

@MainActor private extension DiaperKind {
    var buttonStyle: LineButtonStyle {
        switch self {
        case .pee: .tinted(Theme.pee)
        case .poop: .tinted(Theme.poop)
        case .both: .tinted(Theme.pee, Theme.poop)
        }
    }
}

/// Pee, poop or both, with the last diaper under the title.
struct DiaperSection: View {
    let last: Diaper?
    let onPick: (DiaperKind) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                SectionHeader("Diaper", glyph: Glyph.pee, tint: Theme.pee, bounce: last?.date)
                TimelineView(.everyMinute) { context in
                    Text(last.map { "\(DiaperKind(pee: $0.pee, poop: $0.poop).title) · \(Fmt.ago($0.date, now: context.date))" }
                         ?? "Not logged yet")
                        .font(.allo(.footnote))
                        .foregroundStyle(.secondary)
                        .monospacedDigit()
                        .contentTransition(.numericText())
                }
            }
            DiaperPad(onPick: onPick)
        }
    }
}

/// One log type with a single action: its name and last entry on the left, the button on the right.
struct QuickSection: View {
    let kind: EventKind
    let last: Event?
    let onLog: () -> Void

    var body: some View {
        TimelineView(.everyMinute) { context in
            QuickRow(
                kind: kind,
                caption: last?.summary(now: context.date) ?? "Not logged yet",
                alert: last?.isFever == true,
                bounce: last?.date
            ) {
                Button("Log", action: onLog)
                    // Pumping keeps its clay; everything else is a plain moss action.
                    .buttonStyle(.tinted(kind == .pump ? Theme.pump : Theme.moss))
                    .accessibilityLabel("Log \(kind.title.lowercased())")
            }
        }
    }
}

/// Tummy time runs as a timer: Start, then Stop. Touch and hold to add one from earlier.
struct TummyTimeSection: View {
    let running: Event?
    let today: [Event]
    let onEdit: (EditTarget) -> Void

    @State private var toggled = 0

    var body: some View {
        TimelineView(.periodic(from: .now, by: running == nil ? 60 : 1)) { context in
            QuickRow(kind: .tummyTime, caption: caption(now: context.date), alert: running != nil,
                     bounce: today.first?.date, breathing: running != nil) {
                Button(running == nil ? "Start" : "Stop") {
                    if running != nil { Tracker.shared.stopTummyTime() } else { Tracker.shared.startTummyTime() }
                    toggled += 1
                }
                .buttonStyle(running == nil ? LineButtonStyle.tinted(Theme.moss) : .solid(Theme.live))
                .accessibilityLabel(running == nil ? "Start tummy time" : "Stop tummy time")
                .contextMenu {
                    Button("Add Past Tummy Time", systemImage: "plus") { onEdit(.newEvent(.tummyTime)) }
                    if let running {
                        Button("Edit Running Timer", systemImage: "pencil") { onEdit(.event(running)) }
                    }
                }
            }
        }
        .sensoryFeedback(.impact, trigger: toggled)
    }

    /// Running: the clock, "3:12". Otherwise today's total: "12m today · 3 times".
    private func caption(now: Date) -> String {
        if let running {
            let s = Int(running.elapsed(now: now))
            return s >= 3600
                ? String(format: "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60)
                : String(format: "%d:%02d", s / 60, s % 60)
        }
        let done = today.filter { !$0.isRunning }
        guard !done.isEmpty else { return "None today" }
        let total = done.reduce(0) { $0 + $1.elapsed() }
        return "\(Fmt.duration(total)) today · \(done.count) \(done.count == 1 ? "time" : "times")"
    }
}

/// The shared layout of a single-action section.
private struct QuickRow<Action: View>: View {
    let kind: EventKind
    let caption: String
    var alert = false
    var bounce: Date? = nil
    /// A slow breathe on the glyph while a timer runs.
    var breathing = false
    @ViewBuilder let action: () -> Action

    var body: some View {
        HStack(alignment: .center, spacing: 16) {
            VStack(alignment: .leading, spacing: 4) {
                SectionHeader(kind.title, glyph: kind.glyph, tint: alert ? Theme.live : Theme.color(kind), bounce: bounce)
                    .symbolEffect(.breathe.pulse, isActive: breathing)
                Text(caption)
                    .font(.allo(.footnote))
                    .foregroundStyle(alert ? Theme.live : .secondary)
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }
            action()
                .fixedSize()
        }
        .padding(.vertical, 18)
        .accessibilityElement(children: .contain)
    }
}
