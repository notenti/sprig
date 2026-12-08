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

    private var todayEntries: [LogEntry] {
        let cal = Calendar.current
        return LogEntry.merge(
            feeds: feeds.prefix(40).filter { cal.isDateInToday($0.start) },
            diapers: diapers.prefix(60).filter { cal.isDateInToday($0.date) }
        )
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    SinceStrip(
                        lastFeed: lastFeed,
                        activeFeed: activeFeed,
                        lastPee: diapers.first(where: \.pee)?.date,
                        lastPoop: diapers.first(where: \.poop)?.date
                    )

                    NursingCard(feed: activeFeed, suggested: lastFeed?.lastSide?.other ?? .left)

                    VStack(alignment: .leading, spacing: 10) {
                        SectionTitle("Diaper", hint: "Hold for a different time")
                        DiaperPad(
                            onLog: log,
                            onCustom: { editing = .newDiaper($0) }
                        )
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        SectionTitle("Today", hint: summary)
                        if todayEntries.isEmpty {
                            Text("Nothing logged yet today.")
                                .foregroundStyle(.secondary)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .card()
                        } else {
                            VStack(spacing: 0) {
                                ForEach(todayEntries) { entry in
                                    Button {
                                        editing = entry.editTarget
                                    } label: {
                                        EntryRow(entry: entry).padding(.vertical, 8)
                                    }
                                    .buttonStyle(.plain)
                                    .contextMenu {
                                        Button("Delete", systemImage: "trash", role: .destructive) {
                                            withAnimation { entry.delete() }
                                        }
                                    }
                                    if entry.id != todayEntries.last?.id {
                                        Divider().padding(.leading, 54)
                                    }
                                }
                            }
                            .card()
                        }
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 24)
            }
            .background(Theme.paper)
            .navigationTitle("Today")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("Add Past Feed", systemImage: "clock.arrow.circlepath") { editing = .newFeed }
                        Button("Add Diaper", systemImage: "drop") { editing = .newDiaper(.pee) }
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

    private var summary: String {
        let cal = Calendar.current
        let feedsToday = feeds.prefix(40).filter { cal.isDateInToday($0.start) }.count
        let today = diapers.prefix(60).filter { cal.isDateInToday($0.date) }
        return "\(feedsToday) feeds · \(today.filter(\.pee).count) 💧 · \(today.filter(\.poop).count) 💩"
    }

    private func log(_ kind: DiaperKind) {
        let diaper = withAnimation { Tracker.shared.logDiaper(kind) }
        diaperTick += 1
        toast = Toast(message: "Logged \(kind.title.lowercased()) \(kind.emoji)") {
            withAnimation { Tracker.shared.delete(diaper) }
        }
    }
}

private struct SectionTitle: View {
    let title: String
    let hint: String?

    init(_ title: String, hint: String? = nil) {
        self.title = title
        self.hint = hint
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(Theme.display(.title3)).foregroundStyle(Theme.ink)
            Spacer()
            if let hint { Text(hint).font(.caption).foregroundStyle(.secondary) }
        }
        .padding(.horizontal, 4)
    }
}

/// "Last feed / pee / poop" at a glance, refreshed every minute.
struct SinceStrip: View {
    let lastFeed: Feed?
    let activeFeed: Feed?
    let lastPee: Date?
    let lastPoop: Date?

    var body: some View {
        TimelineView(.everyMinute) { context in
            HStack(spacing: 10) {
                tile(
                    label: activeFeed != nil ? "Feeding" : "Last feed",
                    value: activeFeed != nil ? "Now" : Fmt.ago(lastFeed?.end, now: context.date),
                    badge: (activeFeed.map { $0.runningSide ?? $0.lastSide } ?? lastFeed?.lastSide).map { AnyView(SideBadge(side: $0)) },
                    tint: Theme.feed
                )
                tile(label: "Last pee", value: Fmt.ago(lastPee, now: context.date), badge: AnyView(Text("💧")), tint: Theme.pee)
                tile(label: "Last poop", value: Fmt.ago(lastPoop, now: context.date), badge: AnyView(Text("💩")), tint: Theme.poop)
            }
        }
        .padding(.top, 4)
    }

    private func tile(label: String, value: String, badge: AnyView?, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(label).font(.caption.weight(.medium)).foregroundStyle(.secondary)
                Spacer(minLength: 0)
                badge?.font(.caption)
            }
            Text(value)
                .font(.system(.subheadline, design: .serif, weight: .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .contentTransition(.numericText())
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(tint.opacity(0.12), in: .rect(cornerRadius: 16))
    }
}

struct SideBadge: View {
    let side: Side
    var size: CGFloat = 18

    var body: some View {
        Text(side.letter)
            .font(.system(size: size * 0.6, weight: .bold, design: .serif))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(Theme.color(side), in: .circle)
    }
}

struct DiaperPad: View {
    let onLog: (DiaperKind) -> Void
    let onCustom: (DiaperKind) -> Void

    var body: some View {
        GlassEffectContainer(spacing: 12) {
            HStack(spacing: 12) {
                ForEach(DiaperKind.allCases) { kind in
                    Button {
                        onLog(kind)
                    } label: {
                        VStack(spacing: 6) {
                            Text(kind.emoji).font(kind == .both ? .title2 : .largeTitle)
                            Text(kind.shortTitle).font(.subheadline.weight(.semibold))
                        }
                        .frame(maxWidth: .infinity, minHeight: 88)
                    }
                    .buttonStyle(.glass)
                    .buttonBorderShape(.roundedRectangle(radius: 22))
                    .tint(color(kind))
                    .contextMenu {
                        Button("Log at a Different Time…", systemImage: "clock") { onCustom(kind) }
                    }
                    .accessibilityHint("Logs a \(kind.title.lowercased()) diaper now")
                }
            }
        }
    }

    private func color(_ kind: DiaperKind) -> Color {
        switch kind {
        case .pee: Theme.pee
        case .poop: Theme.poop
        case .both: Theme.feed
        }
    }
}
