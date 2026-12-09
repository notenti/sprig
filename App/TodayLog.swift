import SwiftUI

/// Today's log: a ribbon of the whole day, then a timeline where feeds lead, the time between
/// feeds sits on the rail, and diapers tuck into the gap they happened in.
struct TodayLog: View {
    /// Today's entries, newest first.
    let feeds: [Feed]
    let diapers: [Diaper]
    let events: [Event]
    /// Opens an entry's detail sheet, with the rest of the day a tap away.
    let onOpen: (EntryDetailRequest) -> Void

    @State private var showAll = false
    /// The item the ribbon last jumped to, lit briefly.
    @State private var highlighted: String?

    /// Today shows the last few hours; History has the rest.
    private static let recentWindow: TimeInterval = 6 * 3600
    private static let minimumShown = 4

    var body: some View {
        let all = LogEntry.merge(feeds: feeds, diapers: diapers, events: events)
        let recentCount = Self.recentCount(all)
        let shown = showAll ? all : Array(all.prefix(recentCount))
        let items = TimelineItem.build(shown)
        let truncated = shown.count < all.count

        ScrollViewReader { proxy in
        VStack(alignment: .leading, spacing: 0) {
            if all.isEmpty {
                Text("Nothing logged yet today.")
                    .foregroundStyle(.secondary)
                    .padding(.vertical, 12)
            } else {
                DayRibbon(feeds: feeds, diapers: diapers, events: events) { date in
                    jump(to: date, in: all, recentCount: recentCount, proxy: proxy)
                }
                    .padding(.top, 4)
                    .padding(.bottom, 18)

                ForEach(Array(items.enumerated()), id: \.element.id) { i, item in
                    TimelineItemView(
                        item: item,
                        railAbove: i > 0,
                        railBelow: i < items.count - 1 || truncated,
                        highlighted: highlighted == item.id,
                        onOpen: { entry in
                            // In time order, so previous and next step back and forward through the day.
                            let openable = all.reversed().filter { $0.editTarget != nil }
                            onOpen(EntryDetailRequest(entries: openable, startID: entry.id))
                        }
                    )
                    .id(item.id)
                    .transition(.asymmetric(
                        insertion: .scale(scale: 0.92, anchor: .top).combined(with: .opacity),
                        removal: .opacity
                    ))
                }

                if all.count > recentCount {
                    Button {
                        withAnimation(.snappy) { showAll.toggle() }
                    } label: {
                        HStack(spacing: 0) {
                            Color.clear.frame(width: TimelineMetrics.timeWidth)
                            RailLine(above: truncated, below: false, fadeOut: true)
                                .frame(width: TimelineMetrics.railWidth, height: 36)
                            Text(showAll ? "Show less" : "Show all \(all.count) entries")
                                .font(.allo(.subheadline, .medium))
                                .foregroundStyle(Theme.moss)
                            Image(systemName: "chevron.down")
                                .font(.allo(.caption, .semibold))
                                .foregroundStyle(Theme.moss)
                                .rotationEffect(.degrees(showAll ? 180 : 0))
                                .padding(.leading, 6)
                            Spacer()
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .sensoryFeedback(.selection, trigger: highlighted) { _, new in new != nil }
        }
    }

    /// Scrolls to the entry nearest a time on the ribbon, opening the full day if it's hidden.
    private func jump(to date: Date, in all: [LogEntry], recentCount: Int, proxy: ScrollViewProxy) {
        guard let target = all.min(by: { $0.distance(to: date) < $1.distance(to: date) }),
              let index = all.firstIndex(where: { $0.id == target.id }) else { return }
        let opens = !showAll && index >= recentCount
        let items = TimelineItem.build(showAll || opens ? all : Array(all.prefix(recentCount)))
        let itemID = items.first { $0.holds(target.id) }?.id ?? target.id
        if opens { withAnimation(.snappy) { showAll = true } }
        Task { @MainActor in
            if opens { try? await Task.sleep(for: .milliseconds(300)) }
            withAnimation(.snappy) {
                proxy.scrollTo(itemID, anchor: .center)
                highlighted = itemID
            }
            try? await Task.sleep(for: .seconds(1.4))
            if highlighted == itemID { withAnimation(.easeOut(duration: 0.6)) { highlighted = nil } }
        }
    }

    /// Entries from the last six hours, but never fewer than a handful.
    private static func recentCount(_ all: [LogEntry], now: Date = .now) -> Int {
        let cutoff = now.addingTimeInterval(-recentWindow)
        let recent = all.prefix { $0.date >= cutoff }.count
        return max(recent, min(minimumShown, all.count))
    }
}

// MARK: - Timeline

enum TimelineMetrics {
    static let timeWidth: CGFloat = 64
    static let railWidth: CGFloat = 34
}

/// A row for an entry, or the stretch between rows: time since the previous feed and the
/// diapers changed in that stretch.
enum TimelineItem: Identifiable {
    case row(LogEntry)
    case gap(id: String, interval: TimeInterval?, diapers: [Diaper])

    var id: String {
        switch self {
        case .row(let e): e.id
        case .gap(let id, _, _): id
        }
    }

    /// Whether this item shows the entry: its row, or a diaper chip in its gap.
    func holds(_ entryID: String) -> Bool {
        switch self {
        case .row(let e): e.id == entryID
        case .gap(_, _, let diapers): diapers.contains { LogEntry.diaper($0).id == entryID }
        }
    }

    /// Entries newest first. Diapers go into the gap above the next older row.
    static func build(_ entries: [LogEntry]) -> [TimelineItem] {
        var out: [TimelineItem] = []
        var pending: [Diaper] = []
        var newerFeed: Date?
        for entry in entries {
            if case .diaper(let d) = entry {
                pending.append(d)
                continue
            }
            let feedStart = entry.feedStart
            let interval = feedStart.flatMap { start in newerFeed.map { $0.timeIntervalSince(start) } }
            if !pending.isEmpty || interval != nil {
                out.append(.gap(id: "gap-\(entry.id)", interval: interval, diapers: pending))
                pending = []
            }
            out.append(.row(entry))
            if let feedStart { newerFeed = feedStart }
        }
        if !pending.isEmpty {
            out.append(.gap(id: "gap-end", interval: nil, diapers: pending))
        }
        return out
    }
}

extension LogEntry {
    /// When this entry started, if it's a feed (nursing or a bottle).
    var feedStart: Date? {
        switch self {
        case .feed(let f): f.start
        case .event(let e): e.kind == .bottle ? e.date : nil
        case .diaper: nil
        }
    }

    var isFeed: Bool { feedStart != nil }

    /// How far a time is from this entry; zero inside a nursing session.
    func distance(to date: Date) -> TimeInterval {
        if case .feed(let f) = self {
            let end = f.end ?? .now
            if date >= f.start && date <= end { return 0 }
            return min(abs(date.timeIntervalSince(f.start)), abs(date.timeIntervalSince(end)))
        }
        return abs(date.timeIntervalSince(self.date))
    }
}

private struct TimelineItemView: View {
    let item: TimelineItem
    let railAbove: Bool
    let railBelow: Bool
    var highlighted = false
    let onOpen: (LogEntry) -> Void

    var body: some View {
        Group {
            switch item {
            case .row(let entry): row(entry)
            case .gap(_, let interval, let diapers): gap(interval: interval, diapers: diapers)
            }
        }
        .background {
            Rectangle()
                .fill(Theme.wash)
                .padding(.horizontal, -10)
                .opacity(highlighted ? 1 : 0)
        }
    }

    private func row(_ entry: LogEntry) -> some View {
        let feed = entry.isFeed
        return Button {
            if entry.editTarget != nil { onOpen(entry) }
        } label: {
            HStack(spacing: 0) {
                Text(entry.date, format: .dateTime.hour().minute())
                    .font(.allo(.footnote))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .frame(width: TimelineMetrics.timeWidth, alignment: .leading)
                RailLine(above: railAbove, below: railBelow)
                    .overlay {
                        EntryIcon(entry: entry)
                            .font(.allo(feed ? .body : .subheadline, .semibold))
                            .padding(.vertical, 2)
                            .frame(width: TimelineMetrics.railWidth)
                            // Matches whatever is behind the row, so the rail breaks cleanly around the glyph.
                            .background { ZStack { Theme.paper; Theme.wash.opacity(highlighted ? 1 : 0) } }
                    }
                    .frame(width: TimelineMetrics.railWidth)
                VStack(alignment: .leading, spacing: 2) {
                    Text(entry.title)
                        .font(feed ? .allo(.body, .medium) : .allo(.subheadline))
                    if let detail = entry.detail {
                        Text(detail)
                            .font(.allo(feed ? .subheadline : .footnote))
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(.leading, 10)
                .padding(.vertical, feed ? 12 : 8)
                Spacer(minLength: 0)
            }
            .fixedSize(horizontal: false, vertical: true)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .contextMenu {
            Button("Delete", systemImage: "trash", role: .destructive) {
                withAnimation { entry.delete() }
            }
        }
    }

    private func gap(interval: TimeInterval?, diapers: [Diaper]) -> some View {
        HStack(spacing: 0) {
            Color.clear.frame(width: TimelineMetrics.timeWidth)
            RailLine(above: railAbove, below: railBelow)
                .frame(width: TimelineMetrics.railWidth)
            FlowLayout(spacing: 14, lineSpacing: 6) {
                if let interval {
                    Text(Fmt.duration(interval))
                        .font(.allo(.footnote, .medium))
                        .foregroundStyle(.secondary)
                        .monospacedDigit()
                        .accessibilityLabel("\(Fmt.duration(interval)) between feeds")
                }
                ForEach(diapers) { d in
                    Button {
                        onOpen(.diaper(d))
                    } label: {
                        HStack(spacing: 5) {
                            DiaperGlyph(kind: d.kind).font(.allo(size: 11))
                            Text(d.date, format: .dateTime.hour().minute())
                                .font(.allo(.footnote))
                                .monospacedDigit()
                                .foregroundStyle(.secondary)
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(d.kind.title) at \(d.date.formatted(date: .omitted, time: .shortened))")
                    .contextMenu {
                        Button("Delete", systemImage: "trash", role: .destructive) {
                            withAnimation { LogEntry.diaper(d).delete() }
                        }
                    }
                }
            }
            .padding(.leading, 10)
            .padding(.vertical, 6)
            Spacer(minLength: 0)
        }
        .fixedSize(horizontal: false, vertical: true)
    }
}

/// The hairline that runs down the timeline, split at the middle so the ends can stop.
private struct RailLine: View {
    let above: Bool
    let below: Bool
    var fadeOut = false

    var body: some View {
        VStack(spacing: 0) {
            Rectangle().fill(above ? Theme.hairline : .clear)
            Rectangle().fill(below ? Theme.hairline : .clear)
        }
        .frame(width: 1.5)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .mask {
            if fadeOut {
                LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom)
            } else {
                Color.black
            }
        }
    }
}

/// Lays children in rows, wrapping when a row is full.
private struct FlowLayout: Layout {
    var spacing: CGFloat
    var lineSpacing: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let frames = arrange(width: proposal.width ?? .infinity, subviews: subviews)
        let width = frames.map(\.maxX).max() ?? 0
        let height = frames.map(\.maxY).max() ?? 0
        return CGSize(width: proposal.width.map { min($0, width) } ?? width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let frames = arrange(width: bounds.width, subviews: subviews)
        for (frame, view) in zip(frames, subviews) {
            view.place(at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                       proposal: ProposedViewSize(frame.size))
        }
    }

    private func arrange(width: CGFloat, subviews: Subviews) -> [CGRect] {
        var frames: [CGRect] = []
        var x: CGFloat = 0, y: CGFloat = 0, lineHeight: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width {
                x = 0
                y += lineHeight + lineSpacing
                lineHeight = 0
            }
            frames.append(CGRect(origin: CGPoint(x: x, y: y), size: size))
            x += size.width + spacing
            lineHeight = max(lineHeight, size.height)
        }
        return frames
    }
}

// MARK: - Day ribbon

/// Midnight to midnight in one strip: nursing as spans in each side's color, bottles as ticks,
/// pees and poops as dots underneath, and a line at now.
struct DayRibbon: View {
    let feeds: [Feed]
    let diapers: [Diaper]
    let events: [Event]
    /// Called with the time under a tap.
    var onPick: (Date) -> Void = { _ in }

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var sweep = 0.0
    @State private var width: CGFloat = 1

    private static let trackTop: CGFloat = 3
    private static let trackHeight: CGFloat = 12

    var body: some View {
        TimelineView(.everyMinute) { context in
            let now = context.date
            let day = Calendar.current.dateInterval(of: .day, for: now)
                ?? DateInterval(start: now, duration: 86_400)
            VStack(spacing: 6) {
                Canvas { g, size in draw(in: &g, size: size, day: day, now: now) }
                    .frame(height: 32)
                    .mask(alignment: .leading) {
                        Rectangle().scaleEffect(x: sweep, anchor: .leading)
                    }
                hourLabels
            }
            .contentShape(.rect)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = max($0, 1) }
            .gesture(SpatialTapGesture().onEnded { tap in
                let t = min(max(tap.location.x / width, 0), 1)
                onPick(day.start.addingTimeInterval(day.duration * t))
            })
        }
        .onAppear {
            guard sweep == 0 else { return }
            if reduceMotion { sweep = 1 } else { withAnimation(.easeOut(duration: 0.7)) { sweep = 1 } }
        }
        .accessibilityElement()
        .accessibilityLabel(accessibilitySummary)
        .accessibilityHint("Tap a time to jump to it in the log")
    }

    private var hourLabels: some View {
        GeometryReader { geo in
            let labels = ["12a", "6a", "12p", "6p", "12a"]
            ForEach(labels.indices, id: \.self) { i in
                let x = geo.size.width * CGFloat(i) / CGFloat(labels.count - 1)
                Text(labels[i])
                    .font(.allo(.caption2))
                    .foregroundStyle(.tertiary)
                    .fixedSize()
                    .position(x: i == 0 ? 8 : i == labels.count - 1 ? geo.size.width - 8 : x,
                              y: geo.size.height / 2)
            }
        }
        .frame(height: 14)
    }

    private func draw(in g: inout GraphicsContext, size: CGSize, day: DateInterval, now: Date) {
        let x: (Date) -> CGFloat = { date in
            let t = date.timeIntervalSince(day.start) / day.duration
            return size.width * CGFloat(min(max(t, 0), 1))
        }
        let top = Self.trackTop, h = Self.trackHeight
        let nowX = x(now)

        // Track: the day so far solid, the rest of it faint.
        g.fill(Path(roundedRect: CGRect(x: 0, y: top, width: size.width, height: h), cornerRadius: 3),
               with: .color(Theme.wash.opacity(0.45)))
        g.fill(Path(roundedRect: CGRect(x: 0, y: top, width: nowX, height: h), cornerRadius: 3),
               with: .color(Theme.wash))

        // Nursing, a span per side turn.
        for feed in feeds {
            for seg in feed.segments {
                let x0 = x(seg.start), x1 = x(seg.end ?? now)
                g.fill(Path(CGRect(x: x0, y: top, width: max(x1 - x0, 2.5), height: h)),
                       with: .color(Theme.color(seg.side)))
            }
        }

        // Bottles: a tick the height of the track.
        for e in events where e.kind == .bottle {
            g.fill(Path(CGRect(x: x(e.date) - 1.25, y: top, width: 2.5, height: h)),
                   with: .color(Theme.bottle))
        }

        // Now.
        g.fill(Path(CGRect(x: nowX - 0.75, y: top - 3, width: 1.5, height: h + 6)),
               with: .color(Theme.ink))

        // Diapers: pees on one row, poops just under.
        let r: CGFloat = 2.5
        for d in diapers {
            let cx = x(d.date)
            if d.pee {
                g.fill(Path(ellipseIn: CGRect(x: cx - r, y: top + h + 4, width: r * 2, height: r * 2)),
                       with: .color(Theme.pee))
            }
            if d.poop {
                g.fill(Path(ellipseIn: CGRect(x: cx - r, y: top + h + 10, width: r * 2, height: r * 2)),
                       with: .color(Theme.poop))
            }
        }
    }

    private var accessibilitySummary: String {
        let bottles = events.filter { $0.kind == .bottle && !$0.isRunning }.count
        let pees = diapers.filter(\.pee).count, poops = diapers.filter(\.poop).count
        return "Today so far: \(feeds.count + bottles) feeds, \(pees) pees, \(poops) poops"
    }
}
