import SwiftUI
import SwiftData
import Charts

/// What the detail sheet asks its presenter to do once it has closed. Editing and deleting happen
/// after the sheet is gone, so it never shows an entry that no longer exists.
enum EntryDetailAction {
    case edit(EditTarget)
    case delete(LogEntry)
}

/// Opens one entry of a day, with the day's other entries a tap away.
struct EntryDetailRequest: Identifiable {
    let id = UUID()
    /// The day's entries that can be opened, in time order.
    let entries: [LogEntry]
    let startID: String
}

/// One entry in full: what it was, how it sits against the feeds and diapers around it, and the
/// last seven days of the same thing.
struct EntryDetailSheet: View {
    let request: EntryDetailRequest
    let onAction: (EntryDetailAction) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var currentID: String

    init(request: EntryDetailRequest, onAction: @escaping (EntryDetailAction) -> Void) {
        self.request = request
        self.onAction = onAction
        _currentID = State(initialValue: request.startID)
    }

    private var index: Int? { request.entries.firstIndex { $0.id == currentID } }
    private var previous: LogEntry? { index.flatMap { $0 > 0 ? request.entries[$0 - 1] : nil } }
    private var next: LogEntry? { index.flatMap { $0 + 1 < request.entries.count ? request.entries[$0 + 1] : nil } }

    var body: some View {
        NavigationStack {
            Group {
                if let i = index {
                    let entry = request.entries[i]
                    EntryDetailBody(entry: entry) { action in
                        onAction(action)
                        dismiss()
                    }
                    .id(entry.id)
                    .toolbar {
                        ToolbarItem(placement: .topBarTrailing) {
                            if let target = entry.editTarget {
                                Button("Edit") { onAction(.edit(target)); dismiss() }
                            }
                        }
                    }
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Close", systemImage: "xmark") { dismiss() }
                }
                ToolbarItemGroup(placement: .bottomBar) {
                    stepButton(previous, label: "Previous entry", glyph: "chevron.left", leading: true)
                    Spacer()
                    stepButton(next, label: "Next entry", glyph: "chevron.right", leading: false)
                }
            }
            .background(Theme.paper)
        }
        .sensoryFeedback(.selection, trigger: currentID)
    }

    /// Previous and next sit at the bottom, in reach of a thumb, and show the time they go to.
    private func stepButton(_ target: LogEntry?, label: String, glyph: String, leading: Bool) -> some View {
        Button {
            if let target { currentID = target.id }
        } label: {
            HStack(spacing: 6) {
                if leading { Image(systemName: glyph) }
                if let target {
                    Text(target.date, format: .dateTime.hour().minute())
                        .monospacedDigit()
                }
                if !leading { Image(systemName: glyph) }
            }
            .font(.allo(.subheadline, .medium))
        }
        .disabled(target == nil)
        .opacity(target == nil ? 0 : 1)
        .accessibilityLabel(label)
        .accessibilityValue(target.map { "\($0.title), \($0.date.formatted(date: .omitted, time: .shortened))" } ?? "")
    }
}

// MARK: - Body

private struct EntryDetailBody: View {
    let entry: LogEntry
    let onAction: (EntryDetailAction) -> Void

    @Query private var feeds: [Feed]
    @Query private var diapers: [Diaper]
    @Query private var events: [Event]
    @State private var note: String
    @State private var confirmDelete = false
    @FocusState private var noteFocused: Bool

    /// The entry's day and the six before it.
    private let week: [Date]

    init(entry: LogEntry, onAction: @escaping (EntryDetailAction) -> Void) {
        self.entry = entry
        self.onAction = onAction
        _note = State(initialValue: entry.note)
        let cal = Calendar.current
        let day = cal.startOfDay(for: entry.date)
        week = (0..<7).reversed().compactMap { cal.date(byAdding: .day, value: -$0, to: day) }
        let from = week.first ?? day
        let to = cal.date(byAdding: .day, value: 2, to: day) ?? day
        _feeds = Query(filter: #Predicate<Feed> { $0.start >= from && $0.start < to }, sort: \.start)
        _diapers = Query(filter: #Predicate<Diaper> { $0.date >= from && $0.date < to }, sort: \.date)
        _events = Query(filter: #Predicate<Event> { $0.date >= from && $0.date < to }, sort: \.date)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header
                    .padding(.bottom, 20)
                let facts = self.facts
                if !facts.isEmpty {
                    FactGrid(facts: facts)
                        .padding(.vertical, 16)
                    Hairline()
                }
                ForEach(contextRows, id: \.label) { row in
                    ContextRow(row: row)
                    Hairline()
                }
                if let footnote {
                    Text(footnote)
                        .font(.allo(.footnote))
                        .foregroundStyle(.secondary)
                        .padding(.top, 10)
                }
                if let chart {
                    WeekChart(chart: chart)
                        .padding(.top, 28)
                }
                noteField
                    .padding(.top, 28)
                Button(role: .destructive) {
                    confirmDelete = true
                } label: {
                    Label("Delete this \(noun)", systemImage: "trash")
                        .font(.allo(.body))
                        .foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 14)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .padding(.top, 20)
            }
            .padding(.horizontal, 20)
            .padding(.top, 4)
            .padding(.bottom, 24)
        }
        .scrollDismissesKeyboard(.interactively)
        .onChange(of: noteFocused) { _, focused in if !focused { saveNote() } }
        .onDisappear(perform: saveNote)
        .confirmationDialog("Delete this \(noun)?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) { onAction(.delete(entry)) }
        } message: {
            Text("This can't be undone.")
        }
    }

    // MARK: Header

    private var header: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 10) {
                EntryIcon(entry: entry)
                Text(entry.title)
                    .font(.allo(.title2, .bold))
                    .foregroundStyle(Theme.ink)
            }
            Text(when)
                .font(.allo(.subheadline))
                .foregroundStyle(.secondary)
                .monospacedDigit()
        }
        .accessibilityElement(children: .combine)
    }

    /// "12:46 – 1:07 PM, Tuesday" or "11:05 AM, Tuesday". Days before this week get the date.
    private var when: String {
        let (start, end) = span
        let time = end > start.addingTimeInterval(59)
            ? (start..<end).formatted(.interval.hour().minute())
            : start.formatted(date: .omitted, time: .shortened)
        let cal = Calendar.current
        let day: String
        if cal.isDateInToday(start) { day = "today" }
        else if cal.isDateInYesterday(start) { day = "yesterday" }
        else if let days = cal.dateComponents([.day], from: cal.startOfDay(for: start), to: cal.startOfDay(for: .now)).day, days < 7 {
            day = start.formatted(.dateTime.weekday(.wide))
        } else {
            day = start.formatted(.dateTime.weekday(.abbreviated).day().month())
        }
        return "\(time), \(day)"
    }

    private var span: (Date, Date) {
        switch entry {
        case .feed(let f): (f.start, f.end ?? .now)
        case .diaper(let d): (d.date, d.date)
        case .event(let e): (e.date, e.date.addingTimeInterval(e.durationSeconds ?? 0))
        }
    }

    private var noun: String {
        switch entry {
        case .feed: "feed"
        case .diaper: "diaper"
        case .event(let e): e.kind == .bottle ? "bottle" : "entry"
        }
    }

    // MARK: Facts

    private var facts: [Fact] {
        switch entry {
        case .feed(let f):
            let first = f.firstSide ?? .left
            var out = [first, first.other].compactMap { side -> Fact? in
                let s = f.seconds(side)
                return s > 0 ? Fact(label: side.name, value: Fmt.duration(s), color: Theme.color(side)) : nil
            }
            out.append(Fact(label: "Started on", value: first.name))
            return out
        case .diaper(let d):
            var out: [Fact] = []
            if d.pee, let a = d.peeAmount { out.append(Fact(label: d.poop ? "Pee" : "Amount", value: a.title)) }
            if d.poop {
                if let c = d.poopColor { out.append(Fact(label: "Color", value: c.title, swatch: c.swatch)) }
                if let c = d.poopConsistency { out.append(Fact(label: "Consistency", value: c.title)) }
                if let a = d.poopAmount { out.append(Fact(label: d.pee ? "Poop" : "Amount", value: a.title)) }
            }
            return out
        case .event(let e) where e.kind == .bottle:
            var out: [Fact] = []
            if let c = e.contents { out.append(Fact(label: "Contents", value: c.title)) }
            if let ml = e.amountML { out.append(Fact(label: "Amount", value: Units.volume(ml))) }
            if let s = e.durationSeconds, s > 0 { out.append(Fact(label: "Took", value: Fmt.duration(s))) }
            return out
        case .event(let e):
            return e.detail.map { [Fact(label: "Details", value: $0)] } ?? []
        }
    }

    // MARK: Context

    /// Every finished feed in the window, nursing and bottles alike, as start and end.
    private var feedSpans: [(id: String, start: Date, end: Date)] {
        let nursing = feeds.map { (LogEntry.feed($0).id, $0.start, $0.end ?? .now) }
        let bottles = events.filter { $0.kind == .bottle && !$0.isRunning }
            .map { (LogEntry.event($0).id, $0.date, $0.date.addingTimeInterval($0.durationSeconds ?? 0)) }
        return (nursing + bottles).sorted { $0.1 < $1.1 }
    }

    private var contextRows: [ContextRow.Model] {
        switch entry {
        case .feed, .event(_) where isBottle:
            let spans = feedSpans
            let (start, end) = span
            var rows: [ContextRow.Model] = []
            if let prev = spans.last(where: { $0.start < start && $0.id != entry.id }) {
                rows.append(.init(label: "After the previous feed", value: Fmt.duration(start.timeIntervalSince(prev.end))))
            }
            if let next = spans.first(where: { $0.start > start && $0.id != entry.id }) {
                rows.append(.init(label: "Until the next feed", value: Fmt.duration(next.start.timeIntervalSince(end))))
            }
            if case .feed = entry, let typical = typicalNursing() {
                rows.append(.init(label: "Typical feed this week", value: Fmt.duration(typical)))
            }
            return rows
        case .diaper(let d):
            let poop = d.poop
            let word = poop ? "poop" : "pee"
            var rows: [ContextRow.Model] = []
            let same = diapers.filter { poop ? $0.poop : $0.pee }
            if let prev = same.last(where: { $0.date < d.date }) {
                rows.append(.init(label: "Since the last \(word)", value: Fmt.duration(d.date.timeIntervalSince(prev.date))))
            }
            let cal = Calendar.current
            let day = cal.startOfDay(for: d.date)
            let soFar = same.filter { $0.date >= day && $0.date <= d.date }.count
            let label = "\(word.capitalized)s by \(d.date.formatted(date: .omitted, time: .shortened))"
            rows.append(.init(label: label, value: "\(soFar)", note: usualByThen(poop: poop, at: d.date)))
            return rows
        case .event:
            return []
        }
    }

    private var isBottle: Bool {
        if case .event(let e) = entry { e.kind == .bottle } else { false }
    }

    private var footnote: String? {
        isBottle ? "Bottles don't change which side is next." : nil
    }

    /// The middle nursing length of the seven days, so one long cluster feed doesn't skew it.
    private func typicalNursing() -> TimeInterval? {
        guard let last = week.last, let end = Calendar.current.date(byAdding: .day, value: 1, to: last) else { return nil }
        let lengths = feeds.filter { !$0.isActive && $0.start < end }
            .map { $0.totalSeconds() }
            .filter { $0 > 0 }
            .sorted()
        guard lengths.count >= 3 else { return nil }
        return lengths[lengths.count / 2]
    }

    /// The range of counts by the same time of day over the six days before, leaving out days
    /// with no diapers logged at all (most likely not tracked, not none).
    private func usualByThen(poop: Bool, at date: Date) -> String? {
        let cal = Calendar.current
        let offset = date.timeIntervalSince(cal.startOfDay(for: date))
        let counts: [Int] = week.dropLast().compactMap { day in
            let end = cal.date(byAdding: .day, value: 1, to: day) ?? day
            guard diapers.contains(where: { $0.date >= day && $0.date < end }) else { return nil }
            let by = day.addingTimeInterval(offset)
            return diapers.filter { $0.date >= day && $0.date <= by && (poop ? $0.poop : $0.pee) }.count
        }
        guard counts.count >= 3, let lo = counts.min(), let hi = counts.max() else { return nil }
        return lo == hi ? "usually \(lo)" : "usually \(lo)–\(hi)"
    }

    // MARK: Chart

    private var chart: WeekChart.Model? {
        let cal = Calendar.current
        func bucket(tracked: (Date, Date) -> Bool, _ value: (Date, Date) -> Double) -> [WeekChart.Bar] {
            week.map { day in
                let end = cal.date(byAdding: .day, value: 1, to: day) ?? day
                return WeekChart.Bar(day: day, value: value(day, end), tracked: tracked(day, end))
            }
        }
        // A day counts as tracked when any feed (nursing or bottle) or any diaper was logged.
        let fedOn: (Date, Date) -> Bool = { a, b in
            feeds.contains { $0.start >= a && $0.start < b }
                || events.contains { $0.kind == .bottle && $0.date >= a && $0.date < b }
        }
        let changedOn: (Date, Date) -> Bool = { a, b in diapers.contains { $0.date >= a && $0.date < b } }
        let highlight = cal.startOfDay(for: entry.date)
        switch entry {
        case .feed:
            let bars = bucket(tracked: fedOn) { a, b in
                feeds.filter { $0.start >= a && $0.start < b }.reduce(0) { $0 + $1.totalSeconds() } / 60
            }
            return .init(title: "Nursing time, last 7 days", unit: "min", bars: bars, highlight: highlight,
                         color: Theme.left, format: { Fmt.duration($0 * 60) })
        case .diaper(let d):
            let poop = d.poop
            let bars = bucket(tracked: changedOn) { a, b in
                Double(diapers.filter { $0.date >= a && $0.date < b && (poop ? $0.poop : $0.pee) }.count)
            }
            return .init(title: poop ? "Poops, last 7 days" : "Pees, last 7 days", unit: poop ? "poops" : "pees",
                         bars: bars, highlight: highlight, color: poop ? Theme.poop : Theme.pee,
                         format: { "\(Int($0))" })
        case .event(let e) where e.kind == .bottle:
            let bars = bucket(tracked: fedOn) { a, b in
                events.filter { $0.kind == .bottle && $0.date >= a && $0.date < b }
                    .reduce(0) { $0 + ($1.amountML ?? 0) }
            }
            let usesMetric = Units.usesMetric
            return .init(title: "Bottle volume, last 7 days", unit: usesMetric ? "mL" : "oz",
                         bars: bars.map { .init(day: $0.day, value: usesMetric ? $0.value : Units.ounces(fromML: $0.value), tracked: $0.tracked) },
                         highlight: highlight, color: Theme.bottle,
                         format: { usesMetric ? "\(Int($0.rounded())) mL" : $0.formatted(.number.precision(.fractionLength(0...1))) + " oz" })
        case .event:
            return nil
        }
    }

    // MARK: Note

    private var noteField: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Note")
                .font(.allo(.subheadline, .semibold))
                .foregroundStyle(.secondary)
            TextField("Add a note", text: $note, axis: .vertical)
                .font(.allo(.body))
                .lineLimit(1...4)
                .focused($noteFocused)
                .submitLabel(.done)
                .onSubmit { noteFocused = false }
                .padding(12)
                .background(Theme.wash, in: .rect(cornerRadius: Theme.corner))
        }
    }

    private func saveNote() {
        let trimmed = note.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed != entry.note else { return }
        entry.setNote(trimmed)
    }
}

// MARK: - Pieces

private struct Fact: Hashable {
    let label: String
    let value: String
    var color: Color? = nil
    var swatch: Color? = nil
}

/// Labels above values, side by side; wraps to a second line on large type.
private struct FactGrid: View {
    let facts: [Fact]

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .top, spacing: 28) { cells }
            VStack(alignment: .leading, spacing: 12) { cells }
        }
    }

    @ViewBuilder private var cells: some View {
        ForEach(facts, id: \.label) { fact in
            VStack(alignment: .leading, spacing: 2) {
                Text(fact.label)
                    .font(.allo(.footnote))
                    .foregroundStyle(.secondary)
                HStack(spacing: 6) {
                    if let swatch = fact.swatch {
                        Circle().fill(swatch).frame(width: 10, height: 10)
                    }
                    Text(fact.value)
                        .font(.allo(.body, .semibold))
                        .foregroundStyle(fact.color ?? Theme.ink)
                        .monospacedDigit()
                }
            }
            .fixedSize()
            .accessibilityElement(children: .combine)
        }
    }
}

private struct ContextRow: View {
    struct Model {
        let label: String
        let value: String
        var note: String? = nil
    }
    let row: Model

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(row.label)
                .font(.allo(.body))
                .foregroundStyle(Theme.ink)
            Spacer(minLength: 12)
            VStack(alignment: .trailing, spacing: 1) {
                Text(row.value)
                    .font(.allo(.body, .semibold))
                    .monospacedDigit()
                    .foregroundStyle(Theme.ink)
                if let note = row.note {
                    Text(note)
                        .font(.allo(.footnote))
                        .foregroundStyle(.secondary)
                }
            }
        }
        .padding(.vertical, 13)
        .accessibilityElement(children: .combine)
    }
}

private struct Hairline: View {
    var body: some View {
        Rectangle().fill(Theme.hairline).frame(height: 1)
    }
}

/// Seven daily bars, the entry's day in full color and the rest quieter, with that day's value
/// written above it and a dashed line at the average of the days before.
private struct WeekChart: View {
    struct Bar: Identifiable {
        let day: Date
        let value: Double
        /// Whether anything of this sort was logged that day: a zero on a tracked day is real.
        var tracked = true
        var id: Date { day }
    }
    struct Model {
        let title: String
        let unit: String
        let bars: [Bar]
        let highlight: Date
        let color: Color
        let format: (Double) -> String
    }
    let chart: Model

    private var isToday: Bool { Calendar.current.isDateInToday(chart.highlight) }

    /// The six days before, leaving out days with nothing logged at all (most likely not tracked).
    private var average: Double? {
        let others = chart.bars.filter { $0.day < chart.highlight && $0.tracked }
        guard others.count >= 3 else { return nil }
        return others.reduce(0) { $0 + $1.value } / Double(others.count)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(chart.title)
                .font(.allo(.subheadline, .semibold))
                .foregroundStyle(.secondary)
            Chart {
                ForEach(chart.bars) { bar in
                    let isDay = bar.day == chart.highlight
                    BarMark(x: .value("Day", bar.day, unit: .day), y: .value(chart.unit, bar.value), width: .ratio(0.55))
                        .foregroundStyle(chart.color.opacity(isDay ? 1 : 0.35))
                        .clipShape(.rect(cornerRadius: 3))
                        .annotation(position: .top, spacing: 4,
                                    overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            if isDay {
                                Text(chart.format(bar.value) + (isToday ? " so far" : ""))
                                    .font(.allo(.caption, .semibold))
                                    .monospacedDigit()
                                    .foregroundStyle(Theme.ink)
                                    .fixedSize()
                                    .padding(.horizontal, 3)
                                    .background(Theme.paper, in: .rect(cornerRadius: 3))
                            }
                        }
                }
                if let average {
                    RuleMark(y: .value("Average", average))
                        .foregroundStyle(Theme.ink.opacity(0.5))
                        .lineStyle(StrokeStyle(lineWidth: 1, dash: [3, 3]))
                        .annotation(position: .top, alignment: .leading, spacing: 2) {
                            Text("avg \(chart.format(average))")
                                .font(.allo(.caption2))
                                .foregroundStyle(.secondary)
                                .monospacedDigit()
                                .padding(.horizontal, 3)
                                .background(Theme.paper, in: .rect(cornerRadius: 3))
                        }
                }
            }
            .chartXAxis {
                AxisMarks(values: chart.bars.map(\.day)) { _ in
                    AxisValueLabel(format: .dateTime.weekday(.abbreviated), centered: true)
                        .font(.allo(.caption))
                }
            }
            .chartYAxis(.hidden)
            .frame(height: 120)
            .accessibilityLabel(chart.title)
            .accessibilityValue(chart.bars.map {
                "\($0.day.formatted(.dateTime.weekday(.wide))) \(chart.format($0.value))"
            }.joined(separator: ", "))
        }
    }
}

// MARK: - Notes on entries

extension LogEntry {
    var note: String {
        switch self {
        case .feed(let f): f.note
        case .diaper(let d): d.note
        case .event(let e): e.note
        }
    }

    @MainActor func setNote(_ note: String) {
        switch self {
        case .feed(let f): Tracker.shared.setNote(note, on: f)
        case .diaper(let d): Tracker.shared.setNote(note, on: d)
        case .event(let e): Tracker.shared.setNote(note, on: e)
        }
    }
}
