import SwiftUI
import SwiftData
import Charts

/// Weight, length and head over time, with every measurement listed below.
struct GrowthView: View {
    @Query(filter: #Predicate<Event> { $0.kindRaw == "growth" }, sort: \Event.date)
    private var measurements: [Event]
    @State private var editing: EditTarget?

    var body: some View {
        NavigationStack {
            Group {
                if measurements.isEmpty {
                    ContentUnavailableView {
                        Label("No Measurements Yet", systemImage: EventKind.growth.glyph)
                    } description: {
                        Text("Add weight, length or head size after a checkup or a weigh-in.")
                    } actions: {
                        Button("Add Measurement") { editing = .newEvent(.growth) }
                            .buttonStyle(.lineProminent)
                    }
                } else {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 0) {
                            ForEach(GrowthMetric.allCases) { metric in
                                let points = measurements.compactMap { GrowthPoint($0, metric) }
                                if !points.isEmpty {
                                    GrowthChart(metric: metric, points: points)
                                }
                            }
                            list.padding(.top, 24)
                        }
                        .padding(.horizontal, 20)
                        .padding(.bottom, 32)
                    }
                }
            }
            .background(Theme.paper)
            .navigationTitle("Growth")
            .toolbar {
                SidebarButton()
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Add Measurement", systemImage: "plus") { editing = .newEvent(.growth) }
                }
            }
            .sheet(item: $editing) { EditorSheet(target: $0) }
        }
    }

    private var list: some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionHeader("Measurements", glyph: EventKind.growth.glyph, tint: Theme.moss) {
                Text("\(measurements.count)")
            }
            .padding(.bottom, 4)
            let newestFirst = Array(measurements.reversed())
            ForEach(newestFirst) { event in
                Button {
                    editing = .event(event)
                } label: {
                    MeasurementRow(event: event).padding(.vertical, 12)
                }
                .buttonStyle(.plain)
                .contextMenu {
                    Button("Delete", systemImage: "trash", role: .destructive) {
                        withAnimation { Tracker.shared.delete(event) }
                    }
                }
                if event.id != newestFirst.last?.id { Divider() }
            }
        }
    }
}

/// One measurement: weight on top, length and head below, then the date.
private struct MeasurementRow: View {
    let event: Event

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                Text(lines.first ?? "Measurement")
                if lines.count > 1 {
                    Text(lines.dropFirst().joined(separator: " · "))
                        .font(.allo(.subheadline))
                        .foregroundStyle(.secondary)
                }
            }
            Spacer()
            Text(dateText)
                .font(.allo(.subheadline))
                .foregroundStyle(.secondary)
        }
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    /// "12 lb", then "Length 23 in", "Head 15.45 in", then the note.
    private var lines: [String] {
        var out: [String] = []
        if let kg = event.weightKG { out.append(Units.weight(kg)) }
        if let cm = event.lengthCM { out.append("Length \(Units.length(cm))") }
        if let cm = event.headCM { out.append("Head \(Units.length(cm))") }
        if !event.note.isEmpty { out.append(event.note) }
        return out
    }

    private var dateText: String {
        Calendar.current.isDate(event.date, equalTo: .now, toGranularity: .year)
            ? event.date.formatted(.dateTime.month(.abbreviated).day())
            : event.date.formatted(.dateTime.month(.abbreviated).day().year())
    }
}

// MARK: - Metrics

enum GrowthMetric: String, CaseIterable, Identifiable {
    case weight, length, head

    var id: String { rawValue }

    var title: String {
        switch self {
        case .weight: "Weight"
        case .length: "Length"
        case .head: "Head"
        }
    }

    /// The stored metric value (kg or cm).
    func value(_ e: Event) -> Double? {
        switch self {
        case .weight: e.weightKG
        case .length: e.lengthCM
        case .head: e.headCM
        }
    }

    /// The value in display units, for the chart's y axis: kg or lb, cm or in.
    func plotted(_ metric: Double) -> Double {
        switch self {
        case .weight: Units.usesMetric ? metric : Units.pounds(fromKG: metric)
        case .length, .head: Units.usesMetric ? metric : Units.inches(fromCM: metric)
        }
    }

    var axisUnit: String {
        switch self {
        case .weight: Units.usesMetric ? "kg" : "lb"
        case .length, .head: Units.lengthUnit
        }
    }

    func format(_ metric: Double) -> String {
        self == .weight ? Units.weight(metric) : Units.length(metric)
    }

    func formatChange(_ metric: Double) -> String {
        self == .weight ? Units.weightChange(metric) : Units.lengthChange(metric)
    }
}

struct GrowthPoint: Identifiable {
    let id: UUID
    let date: Date
    let metric: Double
    let plotted: Double

    init?(_ e: Event, _ kind: GrowthMetric) {
        guard let v = kind.value(e) else { return nil }
        id = e.id
        date = e.date
        metric = v
        plotted = kind.plotted(v)
    }
}

// MARK: - Chart

private struct GrowthChart: View {
    let metric: GrowthMetric
    let points: [GrowthPoint]
    @State private var selection: Date?

    private var latest: GrowthPoint { points[points.count - 1] }

    /// The measurement nearest the finger, while scrubbing.
    private var selected: GrowthPoint? {
        guard let selection else { return nil }
        return points.min { abs($0.date.timeIntervalSince(selection)) < abs($1.date.timeIntervalSince(selection)) }
    }

    var body: some View {
        InsightCard(metric.title, subtitle: subtitle) {
            Text(metric.format((selected ?? latest).metric))
                .font(Theme.figure(22))
                .contentTransition(.numericText())
        } content: {
            Chart {
                ForEach(points) { p in
                    LineMark(x: .value("Date", p.date), y: .value(metric.axisUnit, p.plotted))
                        .foregroundStyle(Theme.moss)
                        .interpolationMethod(.monotone)
                    PointMark(x: .value("Date", p.date), y: .value(metric.axisUnit, p.plotted))
                        .foregroundStyle(Theme.moss)
                        .symbolSize(p.id == selected?.id ? 90 : 30)
                }
                if let selected {
                    RuleMark(x: .value("Date", selected.date))
                        .foregroundStyle(Theme.hairline)
                        .zIndex(-1)
                }
            }
            .chartYScale(domain: .automatic(includesZero: false))
            .chartXScale(domain: dateDomain)
            .chartYAxis {
                AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) { value in
                    AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5)).foregroundStyle(Theme.hairline)
                    AxisValueLabel {
                        if let v = value.as(Double.self) {
                            Text("\(Fmt.number(v)) \(metric.axisUnit)")
                                .font(.allo(.caption))
                                .foregroundStyle(Theme.ink.opacity(0.6))
                        }
                    }
                }
            }
            .chartXAxis {
                AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                    AxisValueLabel(format: .dateTime.month(.abbreviated).day())
                        .font(.allo(.caption))
                        .foregroundStyle(Theme.ink.opacity(0.6))
                }
            }
            .chartXSelection(value: $selection)
            .frame(height: 170)
            .accessibilityLabel("\(metric.title) over time")
            .accessibilityValue(points.map { "\(metric.format($0.metric)) on \($0.date.formatted(date: .abbreviated, time: .omitted))" }
                .joined(separator: ", "))
        }
    }

    /// The measured span with a little room on each side, so the end points aren't clipped.
    private var dateDomain: ClosedRange<Date> {
        let first = points[0].date, last = latest.date
        let pad = max(last.timeIntervalSince(first) * 0.04, 86_400)
        return first.addingTimeInterval(-pad)...last.addingTimeInterval(pad)
    }

    /// The selected or latest point's date, and the change since the one before it.
    private var subtitle: String {
        let point = selected ?? latest
        let date = point.date.formatted(.dateTime.month(.abbreviated).day())
        guard let index = points.firstIndex(where: { $0.id == point.id }), index > 0 else {
            return points.count == 1 ? "Measured \(date)" : "First measured \(date)"
        }
        let previous = points[index - 1]
        let since = previous.date.formatted(.dateTime.month(.abbreviated).day())
        return "\(date) · \(metric.formatChange(point.metric - previous.metric)) since \(since)"
    }
}

#if DEBUG
/// Debug only: the Growth screen with made-up measurements in a throwaway store.
/// Launch with `-growthPreview`; the real log is never touched.
enum GrowthPreview {
    @MainActor static let container: ModelContainer = {
        let container = try! ModelContainer(for: SharedStore.schema,
                                            configurations: ModelConfiguration(isStoredInMemoryOnly: true))
        let now = Date.now
        let rows: [(Double, Double?, Double?, Double?)] = [
            (-70, 3.40, 50.0, 34.5), (-63, 3.30, nil, nil), (-56, 3.62, nil, nil),
            (-42, 4.05, 53.5, 36.8), (-28, 4.60, nil, nil), (-14, 5.10, 57.0, 38.6), (-2, 5.45, 58.4, 39.2),
        ]
        for (days, kg, length, head) in rows {
            let e = Event(kind: .growth, date: now.addingTimeInterval(days * 86_400))
            e.weightKG = kg
            e.lengthCM = length
            e.headCM = head
            container.mainContext.insert(e)
        }
        return container
    }()
}
#endif
