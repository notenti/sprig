import SwiftUI
import SwiftData
import Charts

/// Weight, length and head over time, with every measurement listed below.
struct GrowthView: View {
    @Query(filter: #Predicate<Event> { $0.kindRaw == "growth" }, sort: \Event.date)
    private var measurements: [Event]
    @State private var editing: EditTarget?
    @State private var editingProfile = false
    @AppStorage(BabyProfile.birthDateKey, store: SprigSettings.defaults) private var birth: Double = 0
    @AppStorage(BabyProfile.sexKey, store: SprigSettings.defaults) private var sex: String = ""

    /// Debug preview only: a profile that doesn't touch the user's settings.
    var previewProfile: GrowthProfile? = nil

    private var profile: GrowthProfile? {
        if let previewProfile { return previewProfile }
        guard birth > 0, let sex = BabySex(rawValue: sex) else { return nil }
        return GrowthProfile(birth: Date(timeIntervalSinceReferenceDate: birth), sex: sex)
    }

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
                            if profile == nil { setupPrompt }
                            ForEach(GrowthMetric.allCases) { metric in
                                let points = measurements.compactMap { GrowthPoint($0, metric) }
                                if !points.isEmpty {
                                    GrowthChart(metric: metric, points: points, profile: profile)
                                }
                            }
                            if profile != nil { sourceNote }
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
            .sheet(isPresented: $editingProfile) {
                NavigationStack {
                    Form { BabyProfileSection() }
                        .navigationTitle("Growth Curves")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .confirmationAction) {
                                Button("Done", systemImage: "checkmark") { editingProfile = false }
                            }
                        }
                }
                .presentationDetents([.medium])
            }
        }
    }

    /// Percentiles need a birth date and sex; ask for them in place.
    private var setupPrompt: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Compare with WHO growth curves")
                Text("Add the birth date and sex to see percentiles.")
                    .font(.allo(.footnote))
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Button("Set Up") { editingProfile = true }
                .buttonStyle(.tinted(Theme.moss))
        }
        .padding(.vertical, 16)
        .overlay(alignment: .bottom) { Divider() }
    }

    private var sourceNote: some View {
        Text("Shaded: WHO Child Growth Standards, 15th–85th and 3rd–97th percentiles; dashed line is the median. Curves run from birth to 24 months by age since birth. For a baby born early, ask your pediatrician about using corrected age.")
            .font(.allo(.footnote))
            .foregroundStyle(.secondary)
            .padding(.top, 16)
            .onTapGesture { if previewProfile == nil { editingProfile = true } }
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

    var standard: GrowthStandards.Metric {
        switch self {
        case .weight: .weight
        case .length: .length
        case .head: .head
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

struct GrowthProfile {
    let birth: Date
    let sex: BabySex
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
    let profile: GrowthProfile?
    @State private var selection: Date?

    private var latest: GrowthPoint { points[points.count - 1] }

    /// The measurement nearest the finger, while scrubbing.
    private var selected: GrowthPoint? {
        guard let selection else { return nil }
        return points.min { abs($0.date.timeIntervalSince(selection)) < abs($1.date.timeIntervalSince(selection)) }
    }

    var body: some View {
        InsightCard(metric.title, subtitle: subtitle) {
            VStack(alignment: .trailing, spacing: 2) {
                Text(metric.format((selected ?? latest).metric))
                    .font(Theme.figure(22))
                    .contentTransition(.numericText())
                if let p = percentile(selected ?? latest) {
                    Text(GrowthStandards.describe(percentile: p))
                        .font(.allo(.footnote))
                        .foregroundStyle(.secondary)
                }
            }
        } content: {
            Chart {
                ForEach(curve) { c in
                    AreaMark(x: .value("Date", c.date), yStart: .value("3rd", c.p3), yEnd: .value("97th", c.p97),
                             series: .value("Band", "3–97"))
                        .foregroundStyle(Theme.moss.opacity(0.07))
                        .interpolationMethod(.monotone)
                    AreaMark(x: .value("Date", c.date), yStart: .value("15th", c.p15), yEnd: .value("85th", c.p85),
                             series: .value("Band", "15–85"))
                        .foregroundStyle(Theme.moss.opacity(0.10))
                        .interpolationMethod(.monotone)
                    LineMark(x: .value("Date", c.date), y: .value("Median", c.p50), series: .value("Line", "median"))
                        .foregroundStyle(Theme.stone)
                        .lineStyle(StrokeStyle(lineWidth: 1, dash: [3, 3]))
                        .interpolationMethod(.monotone)
                }
                ForEach(points) { p in
                    LineMark(x: .value("Date", p.date), y: .value(metric.axisUnit, p.plotted),
                             series: .value("Line", "measured"))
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
            .chartYScale(domain: valueDomain)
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

    /// Where a measurement falls on the WHO curve, 0–100, or nil without a profile or past 24 months.
    private func percentile(_ p: GrowthPoint) -> Double? {
        guard let profile,
              let lms = GrowthStandards.lms(metric.standard, sex: profile.sex,
                                            months: GrowthStandards.months(from: profile.birth, to: p.date))
        else { return nil }
        return GrowthStandards.percentile(z: lms.z(p.metric))
    }

    struct CurvePoint: Identifiable {
        let date: Date
        let p3, p15, p50, p85, p97: Double
        var id: Date { date }
    }

    /// The WHO bands across the visible dates, sampled about 40 times, in display units.
    private var curve: [CurvePoint] {
        guard let profile else { return [] }
        let start = max(dateDomain.lowerBound, profile.birth)
        let end = min(dateDomain.upperBound,
                      profile.birth.addingTimeInterval(GrowthStandards.maxMonths * 30.4375 * 86_400))
        guard end > start else { return [] }
        let step = end.timeIntervalSince(start) / 40
        return (0...40).compactMap { i in
            let date = start.addingTimeInterval(Double(i) * step)
            guard let lms = GrowthStandards.lms(metric.standard, sex: profile.sex,
                                                months: GrowthStandards.months(from: profile.birth, to: date))
            else { return nil }
            func v(_ z: Double) -> Double { metric.plotted(lms.value(z: z)) }
            return CurvePoint(date: date, p3: v(GrowthStandards.z3), p15: v(GrowthStandards.z15), p50: v(0),
                              p85: v(GrowthStandards.z85), p97: v(GrowthStandards.z97))
        }
    }

    /// Fit the y axis to the measurements and the curves, with a little room, rather than rounding
    /// out to empty gridlines.
    private var valueDomain: ClosedRange<Double> {
        let values = points.map(\.plotted) + curve.flatMap { [$0.p3, $0.p97] }
        let lo = values.min() ?? 0, hi = values.max() ?? 1
        let pad = max((hi - lo) * 0.06, 0.1)
        return (lo - pad)...(hi + pad)
    }

    /// The measured span with a little room on each side, so the end points aren't clipped.
    /// With a profile it starts at birth, so the curves give the measurements context.
    private var dateDomain: ClosedRange<Date> {
        let first = min(points[0].date, profile?.birth ?? .distantFuture), last = latest.date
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
