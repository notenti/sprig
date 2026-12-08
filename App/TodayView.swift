import SwiftUI
import SwiftData

struct TodayView: View {
    @Query(sort: \Feed.start, order: .reverse) private var feeds: [Feed]
    @Query(sort: \Diaper.date, order: .reverse) private var diapers: [Diaper]

    @State private var editing: EditTarget?
    @State private var toast: Toast?
    @State private var diaperTick = 0

    private var activeFeed: Feed? { feeds.first { $0.isActive } }
    private var lastFeed: Feed? { feeds.first { !$0.isActive } }

    private var todayFeeds: [Feed] {
        feeds.prefix(40).filter { Calendar.current.isDateInToday($0.start) }
    }
    private var todayDiapers: [Diaper] {
        diapers.prefix(60).filter { Calendar.current.isDateInToday($0.date) }
    }
    private var todayEntries: [LogEntry] {
        LogEntry.merge(feeds: todayFeeds, diapers: todayDiapers)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    SinceStrip(
                        lastFeed: lastFeed,
                        activeFeed: activeFeed,
                        lastPee: diapers.first(where: \.pee)?.date,
                        lastPoop: diapers.first(where: \.poop)?.date
                    )
                    .padding(.vertical, 20)

                    Divider()

                    NursingSection(feed: activeFeed, suggested: lastFeed?.lastSide?.other ?? .left)
                        .padding(.vertical, 24)

                    Divider()

                    VStack(alignment: .leading, spacing: 14) {
                        SectionHeader("Diaper", glyph: Glyph.pee, tint: Theme.pee)
                        DiaperPad(onLog: log, onCustom: { editing = .newDiaper($0) })
                    }
                    .padding(.vertical, 24)

                    Divider()

                    VStack(alignment: .leading, spacing: 6) {
                        SectionHeader("Log", glyph: "list.bullet", tint: Theme.bark) {
                            DaySummaryText(
                                feeds: todayFeeds.count,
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
                    } label: {
                        Label("Add", systemImage: "plus")
                    }
                }
            }
            .sheet(item: $editing) { EditorSheet(target: $0) }
            .overlay(alignment: .bottom) { ToastView(toast: $toast) }
            .animation(.snappy, value: toast)
            .sensoryFeedback(.success, trigger: diaperTick)
        }
    }

    private func log(_ kind: DiaperKind) {
        let diaper = withAnimation { Tracker.shared.logDiaper(kind) }
        diaperTick += 1
        toast = Toast(message: "Logged \(kind.title.lowercased())") {
            withAnimation { Tracker.shared.delete(diaper) }
        }
    }
}

/// Time since the last feed, pee and poop: three columns split by hairlines, refreshed every minute.
struct SinceStrip: View {
    let lastFeed: Feed?
    let activeFeed: Feed?
    let lastPee: Date?
    let lastPoop: Date?

    var body: some View {
        TimelineView(.everyMinute) { context in
            HStack(spacing: 0) {
                column(
                    value: activeFeed != nil ? "Now" : Fmt.since(lastFeed?.end, now: context.date),
                    valueColor: activeFeed != nil ? Theme.live : Theme.ink
                ) {
                    HStack(spacing: 4) {
                        Text(activeFeed != nil ? "Feeding" : "Since feed")
                        if let side = activeFeed.map({ $0.runningSide ?? $0.lastSide }) ?? lastFeed?.lastSide {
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
    let onLog: (DiaperKind) -> Void
    let onCustom: (DiaperKind) -> Void

    var body: some View {
        HStack(spacing: 10) {
            ForEach(DiaperKind.allCases) { kind in
                Button {
                    onLog(kind)
                } label: {
                    VStack(spacing: 8) {
                        DiaperGlyph(kind: kind).font(.allo(.title3)).frame(height: 26)
                        Text(kind.shortTitle)
                    }
                    .frame(maxWidth: .infinity, minHeight: 64)
                }
                .buttonStyle(kind.buttonStyle)
                .contextMenu {
                    Button("Log at a Different Time…", systemImage: "clock") { onCustom(kind) }
                }
                .accessibilityLabel("Log \(kind.title.lowercased())")
                .accessibilityHint("Touch and hold to pick a different time")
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
