import SwiftUI
import SwiftData

/// One day, midnight to midnight, as a vertical timeline drawn to scale: anything with a duration
/// takes as much height as it lasted (a 1 h feed stands four times taller than a 15 m bottle),
/// instant entries are dots and rings, and every entry has a row you can tap.
struct DayTimelineView: View {
    @State private var day: Date
    @State private var editing: EditTarget?
    @State private var detail: EntryDetailRequest?
    @State private var pending: EntryDetailAction?

    init(day: Date = .now) {
        _day = State(initialValue: Calendar.current.startOfDay(for: day))
    }

    private var isToday: Bool { Calendar.current.isDateInToday(day) }

    var body: some View {
        DayTimelineContent(day: day, onOpen: { detail = $0 })
            .id(day)
            .background(Theme.paper)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button("Previous day", systemImage: "chevron.left") { step(-1) }
                    Button("Next day", systemImage: "chevron.right") { step(1) }
                        .disabled(isToday)
                }
            }
            .sheet(item: $detail, onDismiss: runPending) { request in
                EntryDetailSheet(request: request) { pending = $0 }
            }
            .sheet(item: $editing) { EditorSheet(target: $0) }
            .sensoryFeedback(.selection, trigger: day)
    }

    private var title: String {
        let cal = Calendar.current
        if cal.isDateInToday(day) { return "Today" }
        if cal.isDateInYesterday(day) { return "Yesterday" }
        return day.formatted(.dateTime.weekday(.wide).day().month())
    }

    /// Edit and Delete wait until the detail sheet has gone.
    private func runPending() {
        guard let action = pending else { return }
        pending = nil
        switch action {
        case .edit(let target): editing = target
        case .delete(let entry): withAnimation { entry.delete() }
        }
    }

    private func step(_ days: Int) {
        guard let next = Calendar.current.date(byAdding: .day, value: days, to: day),
              next <= .now else { return }
        day = next
    }
}

/// The entries of one day. Queries reach back a little before midnight so a feed that started
/// the evening before still shows the part that ran into this day.
private struct DayTimelineContent: View {
    let day: Date
    let onOpen: (EntryDetailRequest) -> Void

    @Query private var feeds: [Feed]
    @Query private var diapers: [Diaper]
    @Query private var events: [Event]

    init(day: Date, onOpen: @escaping (EntryDetailRequest) -> Void) {
        self.day = day
        self.onOpen = onOpen
        let start = day
        let end = Calendar.current.date(byAdding: .day, value: 1, to: day) ?? day.addingTimeInterval(86_400)
        let lookBack = start.addingTimeInterval(-6 * 3600)
        _feeds = Query(filter: #Predicate<Feed> { $0.start >= lookBack && $0.start < end }, sort: \.start)
        _diapers = Query(filter: #Predicate<Diaper> { $0.date >= start && $0.date < end }, sort: \.date)
        _events = Query(filter: #Predicate<Event> { $0.date >= lookBack && $0.date < end }, sort: \.date)
    }

    var body: some View {
        TimelineView(.everyMinute) { context in
            let now = context.date
            let interval = DayInterval(start: day)
            let model = DayTimelineModel(
                day: interval, now: now,
                feeds: feeds, diapers: diapers, events: events
            )
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        summary(model)
                            .padding(.horizontal, 20)
                        DayCanvas(model: model, onOpen: onOpen)
                            .padding(.horizontal, 20)
                            .padding(.bottom, 32)
                    }
                }
                .onAppear {
                    proxy.scrollTo(DayCanvas.hourID(model.initialHour), anchor: .top)
                }
            }
        }
    }

    private func summary(_ model: DayTimelineModel) -> some View {
        HStack(spacing: 14) {
            DaySummaryText(feeds: model.feedCount, pee: model.peeCount, poop: model.poopCount)
            if model.nursingSeconds > 0 {
                Text("\(Fmt.duration(model.nursingSeconds)) nursing")
                    .monospacedDigit()
            }
            Spacer(minLength: 0)
        }
        .font(.allo(.subheadline))
        .foregroundStyle(.secondary)
    }
}

// MARK: - Clock

/// The hour scale shared by the day timeline and the rhythm: midnight to midnight, top to bottom.
enum DayClock {
    /// Points per hour at the default text size.
    static let hourHeight: CGFloat = 72
    /// Night hours, shaded: midnight to 6 am and 7 pm to midnight.
    static let night: [(Int, Int)] = [(0, 6), (19, 24)]

    static func hourLabel(_ h: Int) -> String {
        switch h {
        case 0, 24: "12 am"
        case 12: "noon"
        default: "\(h % 12)"
        }
    }
}

// MARK: - Model

struct DayInterval {
    let start: Date
    var end: Date { Calendar.current.date(byAdding: .day, value: 1, to: start) ?? start.addingTimeInterval(86_400) }
    func contains(_ date: Date) -> Bool { date >= start && date < end }
}

/// What the canvas draws, worked out once per minute: every entry's span on the day and where its
/// row sits. Pure layout, no views.
struct DayTimelineModel {
    struct Item: Identifiable {
        let entry: LogEntry
        /// When it started and ended, clamped to the day. Equal for instant entries.
        let start: Date
        let end: Date
        let running: Bool
        var id: String { entry.id }
        var hasDuration: Bool { end > start || running }
    }

    let day: DayInterval
    let now: Date
    let items: [Item]
    let feedCount: Int
    let peeCount: Int
    let poopCount: Int
    let nursingSeconds: TimeInterval

    init(day: DayInterval, now: Date, feeds: [Feed], diapers: [Diaper], events: [Event]) {
        self.day = day
        self.now = now
        let clampEnd = min(now, day.end)
        var items: [Item] = []
        var nursing: TimeInterval = 0
        var feedCount = 0

        for f in feeds {
            let end = min(f.end ?? clampEnd, day.end)
            guard end > day.start || day.contains(f.start) else { continue }
            let start = max(f.start, day.start)
            items.append(Item(entry: .feed(f), start: start, end: max(end, start), running: f.isActive))
            if day.contains(f.start) { feedCount += 1 }
            for seg in f.segments {
                let s = max(seg.start, day.start), e = min(seg.end ?? clampEnd, day.end)
                if e > s { nursing += e.timeIntervalSince(s) }
            }
        }
        for e in events {
            let running = e.isRunning && (e.kind == .bottle || e.kind == .tummyTime)
            let length = running ? max(0, clampEnd.timeIntervalSince(e.date)) : (e.durationSeconds ?? 0)
            let end = min(e.date.addingTimeInterval(length), day.end)
            guard day.contains(e.date) || end > day.start else { continue }
            let start = max(e.date, day.start)
            items.append(Item(entry: .event(e), start: start, end: max(end, start), running: running))
            if e.kind == .bottle, !e.isRunning, day.contains(e.date) { feedCount += 1 }
        }
        for d in diapers where day.contains(d.date) {
            items.append(Item(entry: .diaper(d), start: d.date, end: d.date, running: false))
        }

        self.items = items.sorted { $0.start < $1.start }
        self.feedCount = feedCount
        self.peeCount = diapers.filter { day.contains($0.date) && $0.pee }.count
        self.poopCount = diapers.filter { day.contains($0.date) && $0.poop }.count
        self.nursingSeconds = nursing
    }

    var isToday: Bool { day.contains(now) }

    /// Seconds since midnight, for placing things on the canvas.
    func offset(_ date: Date) -> TimeInterval { min(max(date.timeIntervalSince(day.start), 0), 86_400) }

    /// Where to start: a couple of hours before now today, or just before the first entry.
    var initialHour: Int {
        let cal = Calendar.current
        if isToday { return max(cal.component(.hour, from: now) - 2, 0) }
        guard let first = items.first else { return 6 }
        return max(cal.component(.hour, from: first.start) - 1, 0)
    }
}

// MARK: - Canvas

private struct DayCanvas: View {
    let model: DayTimelineModel
    let onOpen: (EntryDetailRequest) -> Void

    @ScaledMetric(relativeTo: .body) private var hourHeight: CGFloat = DayClock.hourHeight
    @ScaledMetric(relativeTo: .body) private var shortRow: CGFloat = 34
    @ScaledMetric(relativeTo: .body) private var subRow: CGFloat = 30
    @ScaledMetric(relativeTo: .body) private var iconSlot: CGFloat = 24
    @ScaledMetric(relativeTo: .body) private var tallRow: CGFloat = 48
    @ScaledMetric(relativeTo: .caption) private var gutter: CGFloat = 44

    private var railX: CGFloat { gutter + 12 }
    private var textX: CGFloat { railX + 18 }
    private static let barWidth: CGFloat = 8

    static func hourID(_ h: Int) -> String { "hour-\(h)" }

    var body: some View {
        let plan = makePlan()
        let s = plan.scale
        let height = max(s.y(model.day.end), (plan.rows.last.map { $0.top + $0.height } ?? 0)) + 12

        ZStack(alignment: .topLeading) {
            // One block per hour, so the view can scroll to an hour.
            VStack(spacing: 0) {
                ForEach(0..<24, id: \.self) { h in
                    Color.clear
                        .frame(height: s.y(hour(h + 1)) - s.y(hour(h)))
                        .id(Self.hourID(h))
                }
            }

            Canvas { g, size in draw(in: &g, size: size, plan: plan) }
                .accessibilityHidden(true)

            hourLabels(s)

            ForEach(plan.rows) { row in
                rowButton(row)
                    .frame(height: row.height)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.leading, textX - 4)
                    .offset(y: row.top)
            }

            if model.isToday {
                Text(model.now, format: .dateTime.hour().minute())
                    .font(.allo(.caption, .bold))
                    .monospacedDigit()
                    .foregroundStyle(Theme.live)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .frame(width: gutter, alignment: .trailing)
                    .background(Theme.paper)
                    .offset(y: s.y(model.now) - 8)
                    .accessibilityLabel("Now")
            }

            if model.items.isEmpty {
                Text(model.isToday ? "Nothing logged yet today." : "Nothing was logged this day.")
                    .font(.allo(.subheadline))
                    .foregroundStyle(.secondary)
                    .padding(.leading, textX)
                    .offset(y: hourHeight * 8)
            }
        }
        .frame(maxWidth: .infinity, minHeight: height, alignment: .topLeading)
    }

    private func hour(_ h: Int) -> Date { model.day.start.addingTimeInterval(TimeInterval(h) * 3600) }

    // MARK: Scale

    /// Time to points. Durations are always to scale; when rows crowd, the empty time before an
    /// entry stretches to make room, never the inside of a feed, bottle or session.
    struct Scale {
        let dayStart: Date
        let perSecond: CGFloat
        /// (seconds since midnight, extra points from there on), in order.
        var stretches: [(at: TimeInterval, extra: CGFloat)] = []

        func y(_ date: Date) -> CGFloat {
            let t = min(max(date.timeIntervalSince(dayStart), 0), 86_400)
            let extra = stretches.last { $0.at <= t }?.extra ?? 0
            return CGFloat(t) * perSecond + extra
        }

        /// The height of a span, to scale.
        func length(_ from: Date, _ to: Date) -> CGFloat { CGFloat(max(0, to.timeIntervalSince(from))) * perSecond }
    }

    // MARK: Rows

    struct Row: Identifiable {
        let item: DayTimelineModel.Item
        /// The y of the entry's start on the rail.
        let anchor: CGFloat
        let top: CGFloat
        let height: CGFloat
        /// Something that started while the entry above was still going: listed under it.
        let nested: Bool
        /// 1 for a span that began while another was still going, drawn beside it.
        var lane: Int = 0
        var id: String { item.id }
    }

    struct Plan {
        let scale: Scale
        let rows: [Row]
    }

    /// Rows sit level with their entry's start; when the row above is in the way, the empty time
    /// before the entry grows. Anything that started while a feed or session was still going is
    /// listed under that row instead, so spans are never stretched.
    private func makePlan() -> Plan {
        var scale = Scale(dayStart: model.day.start, perSecond: hourHeight / 3600)
        var rows: [Row] = []
        var floor: CGFloat = -.infinity
        var extra: CGFloat = 0
        var busyUntil = Date.distantPast
        for item in model.items {
            let overlaps = item.start < busyUntil
            if overlaps && !item.hasDuration {
                rows.append(Row(item: item, anchor: floor, top: floor, height: subRow, nested: true))
                floor += subRow + 2
                continue
            }
            let height = item.entry.detail == nil && !item.running ? shortRow : tallRow
            var anchor = scale.y(item.start)
            var top = anchor - shortRow / 2
            if top < floor {
                if overlaps {
                    // Can't stretch the inside of a span: the row moves down, the bar stays put.
                    top = floor
                } else {
                    let need = floor - top
                    extra += need
                    scale.stretches.append((item.start.timeIntervalSince(model.day.start), extra))
                    anchor += need
                    top = floor
                }
            }
            rows.append(Row(item: item, anchor: anchor, top: top, height: height, nested: false, lane: overlaps ? 1 : 0))
            floor = top + height + 2
            busyUntil = max(busyUntil, item.end)
        }
        return Plan(scale: scale, rows: rows)
    }

    // MARK: Hour labels

    private func hourLabels(_ s: Scale) -> some View {
        ForEach(0...24, id: \.self) { h in
            let date = hour(h)
            let nearNow = model.isToday && abs(s.y(date) - s.y(model.now)) < 14
            Text(DayClock.hourLabel(h))
                .font(.allo(.caption, .medium))
                .foregroundStyle(model.isToday && date > model.now ? .tertiary : .secondary)
                .monospacedDigit()
                .frame(width: gutter, alignment: .trailing)
                .offset(y: s.y(date) - 8)
                .opacity(nearNow ? 0 : 1)
                .accessibilityHidden(true)
        }
    }


    private func rowButton(_ row: Row) -> some View {
        let entry = row.item.entry
        let running = row.item.running
        return Button {
            guard entry.editTarget != nil else { return }
            let openable = model.items.map(\.entry).filter { $0.editTarget != nil }
            onOpen(EntryDetailRequest(entries: openable, startID: entry.id))
        } label: {
            HStack(spacing: 8) {
                EntryIcon(entry: entry)
                    .frame(width: iconSlot)
                    .scaleEffect(row.nested ? 0.85 : 1)
                VStack(alignment: .leading, spacing: 1) {
                    Text(entry.title)
                        .font(row.nested ? .allo(.subheadline, .medium) : .allo(.body, .semibold))
                        .foregroundStyle(running ? Theme.live : Theme.ink)
                    if let detail = entry.detail, !row.nested {
                        Text(detail)
                            .font(.allo(.footnote))
                            .foregroundStyle(.secondary)
                    }
                }
                .lineLimit(1)
                .minimumScaleFactor(0.85)
                Spacer(minLength: 4)
                Text(entry.date, format: .dateTime.hour().minute())
                    .font(.allo(.footnote))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                if entry.editTarget != nil {
                    Image(systemName: "chevron.right")
                        .font(.allo(.caption, .semibold))
                        .foregroundStyle(.tertiary)
                }
            }
            .padding(.leading, row.nested ? iconSlot + 4 : 4)
            .padding(.trailing, 8)
            .frame(maxHeight: .infinity)
            .contentShape(.rect)
        }
        .buttonStyle(TimelineRowStyle())
        .accessibilityElement(children: .combine)
        .accessibilityHint(entry.editTarget != nil ? "Opens the entry" : "")
        .contextMenu {
            if entry.editTarget != nil {
                Button("Delete", systemImage: "trash", role: .destructive) {
                    withAnimation { entry.delete() }
                }
            }
        }
    }

    // MARK: Drawing

    private func draw(in g: inout GraphicsContext, size: CGSize, plan: Plan) {
        let s = plan.scale
        let x = railX
        let dayEnd = s.y(model.day.end)
        let nowY = model.isToday ? s.y(model.now) : dayEnd

        // Night, a shade darker than the page.
        for (a, b) in DayClock.night {
            let top = s.y(hour(a)), bottom = s.y(hour(b))
            let rect = CGRect(x: x - 14, y: top, width: size.width - x + 14, height: bottom - top)
            g.fill(Path(roundedRect: rect, cornerRadius: 6), with: .color(Theme.wash.opacity(0.45)))
        }

        // The rail: solid up to now, dashed for the hours still to come.
        g.fill(Path(CGRect(x: x - 0.75, y: 0, width: 1.5, height: nowY)), with: .color(Theme.hairline))
        if nowY < dayEnd {
            var dash = Path()
            dash.move(to: CGPoint(x: x, y: nowY))
            dash.addLine(to: CGPoint(x: x, y: dayEnd))
            g.stroke(dash, with: .color(Theme.hairline), style: StrokeStyle(lineWidth: 1.5, dash: [3, 4]))
        }

        // A short tick ties each row to its time on the rail.
        for row in plan.rows where !row.nested {
            let tickY = row.lane == 0 ? row.anchor : row.top + shortRow / 2
            g.fill(Path(roundedRect: CGRect(x: x - 4, y: tickY - 0.75, width: 12, height: 1.5), cornerRadius: 0.75),
                   with: .color(Theme.ink.opacity(0.35)))
        }

        // How long things lasted, to scale. Only spans get color; the rows say what each one is.
        for row in plan.rows where !row.nested && row.item.hasDuration {
            // A span that began during another is drawn from its row, still at its true length.
            let top = row.lane == 0 ? nil : row.top + shortRow / 2
            drawSpan(row.item, in: &g, x: x + CGFloat(row.lane) * (Self.barWidth + 3), s: s, top: top)
        }

        // Now.
        if model.isToday {
            g.fill(Path(roundedRect: CGRect(x: gutter + 2, y: nowY - 1, width: x - gutter + 6, height: 2), cornerRadius: 1),
                   with: .color(Theme.live))
        }
    }

    private func drawSpan(_ item: DayTimelineModel.Item, in g: inout GraphicsContext, x: CGFloat, s: Scale, top override: CGFloat? = nil) {
        let w = Self.barWidth
        let left = x - w / 2
        let top = override ?? s.y(item.start)
        switch item.entry {
        case .feed(let f):
            // One bar per side turn, each as tall as that turn. Pauses stay empty.
            for seg in f.orderedSegments {
                let a = max(seg.start, model.day.start)
                let b = min(seg.end ?? model.now, model.day.end)
                guard b > a else { continue }
                let rect = CGRect(x: left, y: top + s.length(item.start, a), width: w, height: max(s.length(a, b), 3))
                g.fill(Path(roundedRect: rect, cornerRadius: 3), with: .color(Theme.color(seg.side)))
            }
        case .event(let e):
            let rect = CGRect(x: left, y: top, width: w, height: max(s.length(item.start, item.end), 4))
            fill(Path(roundedRect: rect, cornerRadius: 3), kind: e.kind, in: &g)
        case .diaper: break
        }
        if item.running {
            let rect = CGRect(x: left - 2.5, y: top - 2.5, width: w + 5,
                              height: max(s.length(item.start, item.end), 4) + 5)
            g.stroke(Path(roundedRect: rect, cornerRadius: 5), with: .color(Theme.live), lineWidth: 1.5)
        }
    }

    /// Bottles and pumping in their colors; care and health stay ink, muted.
    private func fill(_ path: Path, kind: EventKind, in g: inout GraphicsContext) {
        switch kind {
        case .bottle: g.fill(path, with: .color(Theme.bottle))
        case .pump: g.fill(path, with: .color(Theme.pump))
        default: g.fill(path, with: .color(Theme.ink.opacity(0.4)))
        }
    }

}

/// A light wash while pressed; no other chrome.
private struct TimelineRowStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(Theme.wash.opacity(configuration.isPressed ? 1 : 0),
                        in: .rect(cornerRadius: Theme.corner))
    }
}
