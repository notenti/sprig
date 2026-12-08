import SwiftUI
import SwiftData

struct TodayView: View {
    @Query(sort: \Feed.start, order: .reverse) private var feeds: [Feed]
    @Query(sort: \Diaper.date, order: .reverse) private var diapers: [Diaper]
    @Query(sort: \Event.date, order: .reverse) private var events: [Event]

    @State private var editing: EditTarget?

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
    private var todayEntries: [LogEntry] {
        LogEntry.merge(feeds: todayFeeds, diapers: todayDiapers, events: todayEvents)
    }
    private func last(_ kind: EventKind) -> Event? { events.first { $0.kind == kind } }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    SinceStrip(
                        lastFeed: lastFeed,
                        lastBottle: last(.bottle)?.date,
                        activeFeed: activeFeed,
                        lastPee: diapers.first(where: \.pee)?.date,
                        lastPoop: diapers.first(where: \.poop)?.date
                    )
                    .padding(.vertical, 20)

                    Divider()

                    NursingSection(feed: activeFeed, lastFeed: lastFeed)
                        .padding(.vertical, 24)

                    Divider()

                    BottleSection(last: last(.bottle)) { editing = .newEvent(.bottle, $0) }
                        .padding(.vertical, 24)

                    Divider()

                    VStack(alignment: .leading, spacing: 14) {
                        SectionHeader("Diaper", glyph: Glyph.pee, tint: Theme.pee)
                        DiaperPad { editing = .newDiaper($0) }
                    }
                    .padding(.vertical, 24)

                    Divider()

                    VStack(alignment: .leading, spacing: 14) {
                        SectionHeader("Pumping and health", glyph: "heart.text.square", tint: Theme.moss)
                        MoreGrid(last: last) { editing = .newEvent($0) }
                    }
                    .padding(.vertical, 24)

                    Divider()

                    VStack(alignment: .leading, spacing: 6) {
                        SectionHeader("Log", glyph: "list.bullet", tint: Theme.bark) {
                            DaySummaryText(
                                feeds: todayFeeds.count + todayEvents.filter { $0.kind == .bottle }.count,
                                pee: todayDiapers.filter(\.pee).count,
                                poop: todayDiapers.filter(\.poop).count
                            )
                        }
                        .padding(.bottom, 4)

                        if todayEntries.isEmpty {
                            Text("Nothing logged yet today.")
                                .foregroundStyle(.secondary)
                                .padding(.vertical, 12)
                        } else {
                            ForEach(todayEntries) { entry in
                                Button {
                                    editing = entry.editTarget
                                } label: {
                                    EntryRow(entry: entry).padding(.vertical, 12)
                                }
                                .buttonStyle(.plain)
                                .contextMenu {
                                    Button("Delete", systemImage: "trash", role: .destructive) {
                                        withAnimation { entry.delete() }
                                    }
                                }
                                if entry.id != todayEntries.last?.id {
                                    Divider().padding(.leading, 42)
                                }
                            }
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
    let activeFeed: Feed?
    let lastPee: Date?
    let lastPoop: Date?

    var body: some View {
        TimelineView(.everyMinute) { context in
            HStack(spacing: 0) {
                column(
                    value: activeFeed != nil ? "Now" : Fmt.since(lastFedAt, now: context.date),
                    valueColor: activeFeed != nil ? Theme.live : Theme.ink
                ) {
                    HStack(spacing: 4) {
                        Text(activeFeed != nil ? "Feeding" : bottleIsLatest ? "Since bottle" : "Since feed")
                        if !bottleIsLatest,
                           let side = activeFeed.map({ $0.runningSide ?? $0.lastSide }) ?? lastFeed?.lastSide {
                            Text("· \(side.letter)")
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

    /// A bottle counts as a feed for "since", but doesn't change which breast is next.
    private var bottleIsLatest: Bool {
        guard activeFeed == nil, let lastBottle else { return false }
        return lastBottle > (lastFeed?.end ?? .distantPast)
    }

    private var lastFedAt: Date? { bottleIsLatest ? lastBottle : lastFeed?.end }

    private func column<Caption: View>(value: String, valueColor: Color = Theme.ink,
                                       @ViewBuilder caption: () -> Caption) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(value)
                .font(Theme.figure(22))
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

private extension DiaperKind {
    var buttonStyle: LineButtonStyle {
        switch self {
        case .pee: .tinted(Theme.pee)
        case .poop: .tinted(Theme.poop)
        case .both: .tinted(Theme.pee, Theme.poop)
        }
    }
}

/// Log a bottle: one button per contents, with the last bottle in the header.
struct BottleSection: View {
    let last: Event?
    let onPick: (BottleContents) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            SectionHeader("Bottle", glyph: EventKind.bottle.glyph, tint: Theme.bottle) {
                if let last {
                    TimelineView(.everyMinute) { context in
                        Text("Last \(last.summary(now: context.date))")
                    }
                }
            }
            HStack(spacing: 10) {
                ForEach(BottleContents.allCases) { contents in
                    Button {
                        onPick(contents)
                    } label: {
                        Text(contents.title).frame(maxWidth: .infinity, minHeight: 28)
                    }
                    .buttonStyle(.tinted(Theme.bottle))
                    .accessibilityLabel("Log a bottle of \(contents.title.lowercased())")
                }
            }
        }
    }
}

/// Pumping, medicine, temperature and growth: each button shows the last entry of its kind.
struct MoreGrid: View {
    let last: (EventKind) -> Event?
    let onPick: (EventKind) -> Void

    private let kinds: [EventKind] = [.pump, .medicine, .temperature, .growth]

    var body: some View {
        TimelineView(.everyMinute) { context in
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                ForEach(kinds) { kind in
                    Button {
                        onPick(kind)
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Label(kind.shortTitle, systemImage: kind.glyph)
                                .labelStyle(GlyphLabelStyle(tint: tint(kind)))
                                .foregroundStyle(Theme.ink)
                            Text(last(kind)?.summary(now: context.date) ?? "Not logged yet")
                                .font(.allo(.footnote))
                                .foregroundStyle(last(kind)?.isFever == true ? Theme.live : .secondary)
                                .lineLimit(1)
                                .minimumScaleFactor(0.85)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .buttonStyle(.line)
                }
            }
        }
    }

    private func tint(_ kind: EventKind) -> Color {
        last(kind)?.isFever == true ? Theme.live : Theme.color(kind)
    }
}
