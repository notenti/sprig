import SwiftUI
import Charts

// MARK: - Card shell

struct InsightCard<Accessory: View, Content: View>: View {
    let title: String
    let subtitle: String?
    let accessory: Accessory
    let content: Content

    init(_ title: String, subtitle: String? = nil,
         @ViewBuilder accessory: () -> Accessory,
         @ViewBuilder content: () -> Content) {
        self.title = title
        self.subtitle = subtitle
        self.accessory = accessory()
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(Theme.display(.title3))
                    if let subtitle { Text(subtitle).font(.allo(.footnote)).foregroundStyle(.secondary) }
                }
                Spacer()
                accessory
            }
            content
        }
        .padding(.vertical, 24)
        .overlay(alignment: .bottom) { Divider() }
    }
}

extension InsightCard where Accessory == EmptyView {
    init(_ title: String, subtitle: String? = nil, @ViewBuilder content: () -> Content) {
        self.init(title, subtitle: subtitle, accessory: { EmptyView() }, content: content)
    }
}

private struct Callout: View {
    let title: String
    let lines: [(Color, String)]

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.allo(.caption, .medium)).foregroundStyle(.secondary)
            ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                HStack(spacing: 6) {
                    Circle().fill(line.0).frame(width: 7, height: 7)
                    Text(line.1).font(.allo(.footnote, .medium)).monospacedDigit()
                }
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .background(Theme.wash, in: .rect(cornerRadius: 8, style: .continuous))
    }
}

// MARK: - Axes
// Labels in Allo caption, secondary ink. Gridlines are horizontal hairlines only, so the bars
// carry the color and the grid stays out of the way.

private struct AxisText: View {
    let text: String
    init(_ text: String) { self.text = text }
    // An explicit color: Charts dims hierarchical styles again, which made `.secondary` too pale.
    var body: some View { Text(text).font(.allo(.caption)).foregroundStyle(Theme.ink.opacity(0.6)) }
}

private func hairline() -> some AxisMark {
    AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5)).foregroundStyle(Theme.hairline)
}

/// "12a", "6a", "12p", "6p": short enough to sit under narrow hourly bars.
private func shortHour(_ hour: Int) -> String {
    switch hour % 24 {
    case 0: "12a"
    case 12: "12p"
    case let h where h < 12: "\(h)a"
    case let h: "\(h - 12)p"
    }
}

/// Round tick values for a minutes axis: 0, 10m, 20m… or 0, 1h, 2h… never 50m steps.
private func minuteTicks(upTo maxValue: Double) -> [Double] {
    let steps: [Double] = [5, 10, 15, 20, 30, 60, 90, 120, 180, 240, 360, 480]
    let step = steps.first { maxValue / $0 <= 4 } ?? 600
    let top = max(step, (maxValue / step).rounded(.up) * step)
    return Array(stride(from: 0, through: top, by: step))
}

@MainActor private func minutesAxis(_ ticks: [Double]) -> some AxisContent {
    AxisMarks(position: .leading, values: ticks) { value in
        hairline()
        AxisValueLabel {
            if let v = value.as(Double.self) { AxisText(v == 0 ? "0" : Fmt.axisMinutes(v)) }
        }
    }
}

@MainActor private func countAxis() -> some AxisContent {
    AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) { value in
        hairline()
        AxisValueLabel {
            if let v = value.as(Double.self) { AxisText(Fmt.number(v)) }
        }
    }
}

@MainActor private func hourAxis(every hours: Int, grid: Bool = false) -> some AxisContent {
    AxisMarks(values: .stride(by: .hour, count: hours)) { value in
        if grid { hairline() }
        AxisValueLabel {
            if let d = value.as(Date.self) { AxisText(shortHour(Calendar.current.component(.hour, from: d))) }
        }
    }
}

private let sideScale: KeyValuePairs<String, Color> = ["Left": Theme.left, "Right": Theme.right]
private let diaperScale: KeyValuePairs<String, Color> = ["Pee": Theme.pee, "Poop": Theme.poop]

// MARK: - Grow in

/// Bars rise from the baseline the first time a card appears. Reduce Motion shows them at once.
private struct GrowIn: ViewModifier {
    @Binding var progress: Double
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content.onAppear {
            guard progress < 1 else { return }
            if reduceMotion {
                progress = 1
            } else {
                withAnimation(.spring(duration: 0.7, bounce: 0.3).delay(0.08)) { progress = 1 }
            }
        }
    }
}

private extension View {
    func growIn(_ progress: Binding<Double>) -> some View { modifier(GrowIn(progress: progress)) }
}

private func dayTitle(_ d: Date) -> String { d.formatted(.dateTime.weekday().month().day()) }

private func plural(_ n: Int, _ one: String, _ many: String) -> String { "\(n) \(n == 1 ? one : many)" }

/// Chart values are in the display unit, so the axis reads 0, 5, 10 oz or 0, 100, 200 mL.
private func displayVolume(_ ml: Double) -> Double { Units.usesMetric ? ml : Units.ounces(fromML: ml) }

/// Formula sits on top of breast milk in a lighter step of the same heather, so the bar reads as one bottle total.
private let formulaTint = Theme.bottle.mix(with: .white, by: 0.45)

// MARK: - Daily bars (week / month)

@MainActor private func dayAxis(_ period: Period) -> some AxisContent {
    AxisMarks(values: .stride(by: .day, count: period == .week ? 1 : 7)) { value in
        AxisValueLabel(centered: period == .week) {
            // A label on the 29th would run past the plot's right edge.
            if let d = value.as(Date.self), period == .week || Calendar.current.component(.day, from: d) < 29 {
                AxisText(period == .week
                         ? d.formatted(.dateTime.weekday(.abbreviated))
                         : d.formatted(.dateTime.month(.abbreviated).day()))
            }
        }
    }
}

struct DailyFeedingCard: View {
    enum Metric: String, CaseIterable, Identifiable {
        case feeds = "Feeds", time = "Time", volume = "Volume"
        var id: String { rawValue }
    }

    let period: Period
    let interval: DateInterval
    let buckets: [DayBucket]
    let volumes: [VolumeDay]

    @State private var metric: Metric = .feeds
    @State private var selection: Date?
    @State private var grow = 0.0

    private var hasBottles: Bool { volumes.contains { $0.bottles > 0 } }
    private var metrics: [Metric] { hasBottles ? Metric.allCases : [.feeds, .time] }
    private var shown: Metric { metrics.contains(metric) ? metric : .feeds }

    private var selected: Date? {
        guard let selection else { return nil }
        return buckets.first { Calendar.current.isDate($0.day, inSameDayAs: selection) }?.day
    }

    private var ticks: [Double] { minuteTicks(upTo: buckets.map(\.totalMin).max() ?? 60) }
    private var unit: String { Units.usesMetric ? "mL" : "oz" }

    private var subtitle: String {
        switch shown {
        case .feeds: hasBottles ? "Nursing sessions and bottles" : "Nursing sessions"
        case .time: "Minutes nursing on each side"
        case .volume: "Bottle \(unit) by contents"
        }
    }

    private var yMax: Double {
        switch shown {
        case .feeds: Double(max(buckets.map(\.allFeeds).max() ?? 1, 1))
        case .time: ticks.last ?? 60
        case .volume: max(volumes.map { displayVolume($0.bottleML) }.max() ?? 1, 1)
        }
    }

    var body: some View {
        InsightCard("Feeding by day", subtitle: subtitle) {
            Picker("Metric", selection: $metric.animation(.snappy)) {
                ForEach(metrics) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .fixedSize()
        } content: {
            Chart {
                switch shown {
                case .feeds:
                    ForEach(buckets) { b in
                        BarMark(x: .value("Day", b.day, unit: .day), y: .value("Feeds", Double(b.feeds) * grow))
                            .foregroundStyle(by: .value("Series", "Nursing"))
                        BarMark(x: .value("Day", b.day, unit: .day), y: .value("Feeds", Double(b.bottles) * grow))
                            .foregroundStyle(by: .value("Series", "Bottle"))
                    }
                    .opacity(selected == nil ? 1 : 0.55)
                case .time:
                    ForEach(buckets) { b in
                        BarMark(x: .value("Day", b.day, unit: .day), y: .value("Minutes", b.leftMin * grow))
                            .foregroundStyle(by: .value("Series", "Left"))
                        BarMark(x: .value("Day", b.day, unit: .day), y: .value("Minutes", b.rightMin * grow))
                            .foregroundStyle(by: .value("Series", "Right"))
                    }
                    .opacity(selected == nil ? 1 : 0.55)
                case .volume:
                    ForEach(volumes) { v in
                        BarMark(x: .value("Day", v.day, unit: .day), y: .value("Volume", displayVolume(v.breastMilkML) * grow))
                            .foregroundStyle(by: .value("Series", "Breast milk"))
                        BarMark(x: .value("Day", v.day, unit: .day), y: .value("Volume", displayVolume(v.formulaML) * grow))
                            .foregroundStyle(by: .value("Series", "Formula"))
                    }
                    .opacity(selected == nil ? 1 : 0.55)
                }

                if let day = selected {
                    RuleMark(x: .value("Day", day, unit: .day))
                        .foregroundStyle(Color.primary.opacity(0.15))
                        .zIndex(-1)
                        .annotation(position: .top, spacing: 4, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            Callout(title: dayTitle(day), lines: lines(day))
                        }
                }
            }
            .chartForegroundStyleScale(domain: domain, range: range)
            .chartXScale(domain: interval.start...interval.end)
            .chartXAxis { dayAxis(period) }
            .chartYAxis {
                if shown == .time { minutesAxis(ticks) } else { countAxis() }
            }
            .chartYScale(domain: 0...yMax)
            .chartXSelection(value: $selection)
            .chartLegend(shown == .feeds && !hasBottles ? .hidden : .visible)
            .frame(height: 220)
            .sensoryFeedback(.selection, trigger: selected)
            .growIn($grow)
        }
    }

    private var domain: [String] {
        switch shown {
        case .feeds: ["Nursing", "Bottle"]
        case .time: ["Left", "Right"]
        case .volume: ["Breast milk", "Formula"]
        }
    }

    private var range: [Color] {
        switch shown {
        case .feeds: [Theme.ink, Theme.bottle]
        case .time: [Theme.left, Theme.right]
        case .volume: [Theme.bottle, formulaTint]
        }
    }

    private func lines(_ day: Date) -> [(Color, String)] {
        let cal = Calendar.current
        let b = buckets.first { cal.isDate($0.day, inSameDayAs: day) } ?? DayBucket(day: day)
        let v = volumes.first { cal.isDate($0.day, inSameDayAs: day) } ?? VolumeDay(day: day)
        switch shown {
        case .feeds:
            return [(Theme.ink, plural(b.feeds, "nursing", "nursing"))]
                + (hasBottles ? [(Theme.bottle, plural(b.bottles, "bottle", "bottles"))] : [])
        case .time:
            return [
                (Theme.ink, "\(Fmt.duration(b.totalMin * 60)) nursing"),
                (Theme.left, "Left \(Fmt.duration(b.leftMin * 60))"),
                (Theme.right, "Right \(Fmt.duration(b.rightMin * 60))"),
            ]
        case .volume:
            return [
                (Theme.ink, "\(Units.volume(v.bottleML)) · \(plural(v.bottles, "bottle", "bottles"))"),
                (Theme.bottle, "Breast milk \(Units.volume(v.breastMilkML))"),
                (formulaTint, "Formula \(Units.volume(v.formulaML))"),
            ]
        }
    }
}

struct DailyDiaperCard: View {
    let period: Period
    let interval: DateInterval
    let buckets: [DayBucket]

    @State private var selection: Date?
    @State private var grow = 0.0

    private var selected: DayBucket? {
        guard let selection else { return nil }
        return buckets.first { Calendar.current.isDate($0.day, inSameDayAs: selection) }
    }

    var body: some View {
        InsightCard("Diapers by day", subtitle: "A pee + poop diaper counts toward both") {
            Chart {
                ForEach(buckets) { b in
                    BarMark(x: .value("Day", b.day, unit: .day), y: .value("Count", Double(b.pee) * grow))
                        .foregroundStyle(by: .value("Type", "Pee"))
                    BarMark(x: .value("Day", b.day, unit: .day), y: .value("Count", Double(b.poop) * grow))
                        .foregroundStyle(by: .value("Type", "Poop"))
                }
                .opacity(selected == nil ? 1 : 0.55)

                if let s = selected {
                    RuleMark(x: .value("Day", s.day, unit: .day))
                        .foregroundStyle(Color.primary.opacity(0.15))
                        .zIndex(-1)
                        .annotation(position: .top, spacing: 4, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            Callout(title: dayTitle(s.day), lines: [(Theme.pee, "\(s.pee) pee"), (Theme.poop, "\(s.poop) poop")])
                        }
                }
            }
            .chartForegroundStyleScale(diaperScale)
            .chartXScale(domain: interval.start...interval.end)
            .chartXAxis { dayAxis(period) }
            .chartYAxis { countAxis() }
            .chartYScale(domain: 0...Double(max(buckets.map { $0.pee + $0.poop }.max() ?? 1, 1)))
            .chartXSelection(value: $selection)
            .frame(height: 200)
            .sensoryFeedback(.selection, trigger: selected?.day)
            .growIn($grow)
        }
    }
}

// MARK: - Hourly bars (one day, or a period averaged into a typical day)

struct HourlyCard: View {
    enum Metric { case nursing, diapers }

    let title: String
    let subtitle: String?
    let metric: Metric
    let buckets: [HourBucket]
    let averaged: Bool

    @State private var selection: Date?
    @State private var grow = 0.0

    private var selected: HourBucket? {
        guard let selection else { return nil }
        let cal = Calendar.current
        let h = cal.component(.hour, from: selection)
        return buckets.first { cal.component(.hour, from: $0.hour) == h }
    }

    private var ticks: [Double] { minuteTicks(upTo: buckets.map { $0.leftMin + $0.rightMin }.max() ?? 10) }

    var body: some View {
        let domainStart = buckets.first?.hour ?? .now
        let domainEnd = domainStart.addingTimeInterval(24 * 3600)

        InsightCard(title, subtitle: subtitle) {
            Chart {
                ForEach(buckets) { b in
                    if metric == .nursing {
                        BarMark(x: .value("Hour", b.hour, unit: .hour), y: .value("Minutes", b.leftMin * grow))
                            .foregroundStyle(by: .value("Series", "Left"))
                        BarMark(x: .value("Hour", b.hour, unit: .hour), y: .value("Minutes", b.rightMin * grow))
                            .foregroundStyle(by: .value("Series", "Right"))
                    } else {
                        BarMark(x: .value("Hour", b.hour, unit: .hour), y: .value("Count", b.pee * grow))
                            .foregroundStyle(by: .value("Series", "Pee"))
                        BarMark(x: .value("Hour", b.hour, unit: .hour), y: .value("Count", b.poop * grow))
                            .foregroundStyle(by: .value("Series", "Poop"))
                    }
                }
                .opacity(selected == nil ? 1 : 0.55)

                if let s = selected {
                    RuleMark(x: .value("Hour", s.hour, unit: .hour))
                        .foregroundStyle(Color.primary.opacity(0.15))
                        .zIndex(-1)
                        .annotation(position: .top, spacing: 4, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            Callout(title: hourRange(s.hour) + (averaged ? " · avg" : ""), lines: calloutLines(s))
                        }
                }
            }
            .chartForegroundStyleScale(metric == .nursing ? sideScale : diaperScale)
            .chartXScale(domain: domainStart...domainEnd)
            .chartXAxis { hourAxis(every: 6) }
            .chartYAxis {
                if metric == .nursing { minutesAxis(ticks) } else { countAxis() }
            }
            .chartYScale(domain: metric == .nursing ? 0...(ticks.last ?? 10) : 0...max(buckets.map { $0.pee + $0.poop }.max() ?? 1, 1))
            .chartXSelection(value: $selection)
            .frame(height: 200)
            .sensoryFeedback(.selection, trigger: selected?.hour)
            .growIn($grow)
        }
    }

    private func hourRange(_ d: Date) -> String {
        let end = d.addingTimeInterval(3600)
        let cal = Calendar.current
        return "\(shortHour(cal.component(.hour, from: d)))–\(shortHour(cal.component(.hour, from: end)))"
    }

    private func calloutLines(_ b: HourBucket) -> [(Color, String)] {
        switch metric {
        case .nursing:
            [(Theme.left, "Left \(Fmt.duration(b.leftMin * 60))"),
             (Theme.right, "Right \(Fmt.duration(b.rightMin * 60))"),
             (Theme.ink, "\(Fmt.number(b.feeds)) started")]
        case .diapers:
            [(Theme.pee, "\(Fmt.number(b.pee)) pee"), (Theme.poop, "\(Fmt.number(b.poop)) poop")]
        }
    }
}

// MARK: - Day timeline

/// One row of the day timeline: spans (nursing on a side, tummy time) and point marks (bottles, diapers, baths).
struct TimelineLane: Identifiable {
    struct Span { var start: Date; var end: Date; var color: Color }
    enum Symbol { case glyph(String, Color), diaper(DiaperKind) }
    struct Mark { var date: Date; var symbol: Symbol }

    let label: String
    var spans: [Span] = []
    var marks: [Mark] = []
    var id: String { label }
}

struct DayTimelineCard: View {
    let day: DateInterval
    let subtitle: String
    let lanes: [TimelineLane]

    @State private var grow = 0.0

    var body: some View {
        let n = Double(lanes.count)
        // Lanes on a numeric scale so labels, tracks, bars and glyphs share one centerline; the first lane is on top.
        let center: (Int) -> Double = { n - Double($0) - 0.5 }

        InsightCard("Timeline", subtitle: subtitle) {
            Chart {
                ForEach(Array(lanes.enumerated()), id: \.offset) { i, _ in
                    RectangleMark(xStart: .value("Start", day.start), xEnd: .value("End", day.end),
                                  yStart: .value("Lane", center(i) - 0.28), yEnd: .value("Lane", center(i) + 0.28))
                        .foregroundStyle(Theme.wash)
                        .cornerRadius(4)
                }
                ForEach(Array(lanes.enumerated()), id: \.offset) { i, lane in
                    ForEach(Array(lane.spans.enumerated()), id: \.offset) { _, s in
                        let start = max(s.start, day.start)
                        let end = max(min(s.end, day.end), start.addingTimeInterval(240))
                        RectangleMark(
                            xStart: .value("Start", start),
                            // Spans sweep out from their start as the card appears.
                            xEnd: .value("End", start.addingTimeInterval(end.timeIntervalSince(start) * max(grow, 0.01))),
                            yStart: .value("Lane", center(i) - 0.28), yEnd: .value("Lane", center(i) + 0.28)
                        )
                        .foregroundStyle(s.color)
                        .cornerRadius(2)
                    }
                    ForEach(Array(lane.marks.enumerated()), id: \.offset) { _, m in
                        // Keep glyphs inside the track: one at 12:05a would otherwise hang off its end.
                        let inset: TimeInterval = 1_800
                        let x = min(max(m.date, day.start.addingTimeInterval(inset)), day.end.addingTimeInterval(-inset))
                        PointMark(x: .value("Time", x), y: .value("Lane", center(i)))
                            .symbol { symbol(m.symbol).font(.allo(size: 12)).scaleEffect(grow) }
                    }
                }
            }
            .chartXScale(domain: day.start...day.end)
            .chartXAxis { hourAxis(every: 3, grid: true) }
            .chartYScale(domain: 0...n)
            .chartYAxis {
                AxisMarks(position: .leading, values: lanes.indices.map(center)) { value in
                    AxisValueLabel {
                        if let v = value.as(Double.self), let i = lanes.indices.first(where: { abs(center($0) - v) < 0.01 }) {
                            AxisText(lanes[i].label)
                        }
                    }
                }
            }
            .frame(height: 30 + 40 * n)
            .growIn($grow)
        }
    }

    @ViewBuilder private func symbol(_ s: TimelineLane.Symbol) -> some View {
        switch s {
        case .glyph(let name, let color): Image(systemName: name).foregroundStyle(color)
        case .diaper(let kind): DiaperGlyph(kind: kind)
        }
    }
}

// MARK: - Heatmap (time of day across the period)

struct HeatmapCard: View {
    let interval: DateInterval
    let feeds: [FeedRecord]
    let diapers: [DiaperRecord]
    let metric: Stats.HeatMetric

    @State private var grow = 0.0

    var body: some View {
        let cells = Stats.heatmap(interval, feeds: feeds, diapers: diapers, metric: metric)
        let base = metric == .nursing ? Theme.ink : Theme.poop
        let maxValue = max(cells.map(\.value).max() ?? 1, 1)

        InsightCard("Time of day", subtitle: metric == .nursing ? "Minutes nursing in each hour" : "Diapers in each hour") {
            Chart(cells) { c in
                RectangleMark(
                    xStart: .value("Day", c.day.addingTimeInterval(86_400 * 0.06)),
                    xEnd: .value("Day", c.day.addingTimeInterval(86_400 * 0.94)),
                    yStart: .value("Hour", -Double(c.hour) - 0.06),
                    yEnd: .value("Hour", -Double(c.hour) - 0.94)
                )
                .foregroundStyle(base.opacity((0.08 + 0.82 * min(1, c.value / maxValue)) * grow))
            }
            .chartXScale(domain: interval.start...interval.end)
            .chartYScale(domain: -24...0)
            .chartXAxis { dayAxis(interval.duration > 8 * 86_400 ? .month : .week) }
            .chartYAxis {
                AxisMarks(position: .leading, values: [0.0, -6, -12, -18, -24]) { value in
                    AxisValueLabel {
                        if let v = value.as(Double.self) { AxisText(shortHour(Int(-v))) }
                    }
                }
            }
            .frame(height: 260)
            .growIn($grow)

            HStack(spacing: 4) {
                Spacer()
                Text("Less")
                ForEach([0.15, 0.4, 0.65, 0.9], id: \.self) { level in
                    RoundedRectangle(cornerRadius: 2).fill(base.opacity(level)).frame(width: 12, height: 12)
                }
                Text("More")
            }
            .font(.allo(.caption))
            .foregroundStyle(Theme.ink.opacity(0.6))
            .accessibilityHidden(true)
        }
    }
}

// MARK: - Left vs right

struct SideBalanceCard: View {
    let summary: Summary
    let feeds: [FeedRecord]

    var body: some View {
        let total = summary.totalSec
        let leftShare = total > 0 ? summary.leftSec / total : 0

        InsightCard("Left and right", subtitle: "Share of nursing time") {
            if total == 0 {
                Text("No nursing in this period.")
                    .foregroundStyle(.secondary)
            } else {
                VStack(spacing: 12) {
                    GeometryReader { geo in
                        HStack(spacing: 2) {
                            Capsule().fill(Theme.left).frame(width: max(0, (geo.size.width - 2) * leftShare))
                            Capsule().fill(Theme.right)
                        }
                    }
                    .frame(height: 8)
                    .accessibilityHidden(true)

                    HStack(alignment: .top) {
                        column(.left, share: leftShare, seconds: summary.leftSec)
                        Spacer()
                        column(.right, share: 1 - leftShare, seconds: summary.rightSec)
                    }
                }
            }
        }
    }

    private func column(_ side: Side, share: Double, seconds: Double) -> some View {
        let started = feeds.filter { $0.firstSide == side }.count
        return VStack(alignment: side == .left ? .leading : .trailing, spacing: 2) {
            HStack(spacing: 6) {
                if side == .right { Text(side.name).foregroundStyle(.secondary) }
                Text(share, format: .percent.precision(.fractionLength(0)))
                    .font(Theme.figure(28))
                if side == .left { Text(side.name).foregroundStyle(.secondary) }
            }
            Text("\(Fmt.duration(seconds)) · started \(started)×")
                .font(.allo(.footnote))
                .foregroundStyle(.secondary)
                .monospacedDigit()
        }
        .accessibilityElement(children: .combine)
    }
}


// MARK: - Pumping by day

struct DailyPumpingCard: View {
    let period: Period
    let interval: DateInterval
    let buckets: [VolumeDay]

    @State private var selection: Date?
    @State private var grow = 0.0

    private var selected: VolumeDay? {
        guard let selection else { return nil }
        return buckets.first { Calendar.current.isDate($0.day, inSameDayAs: selection) }
    }

    var body: some View {
        InsightCard("Pumping by day", subtitle: "Total \(Units.usesMetric ? "mL" : "oz") pumped a day") {
            Chart {
                ForEach(buckets) { b in
                    BarMark(x: .value("Day", b.day, unit: .day), y: .value("Volume", displayVolume(b.pumpedML) * grow))
                        .foregroundStyle(Theme.pump)
                }
                .opacity(selected == nil ? 1 : 0.55)

                if let s = selected {
                    RuleMark(x: .value("Day", s.day, unit: .day))
                        .foregroundStyle(Color.primary.opacity(0.15))
                        .zIndex(-1)
                        .annotation(position: .top, spacing: 4, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            Callout(title: dayTitle(s.day),
                                    lines: [(Theme.pump, "\(Units.volume(s.pumpedML)) · \(plural(s.pumps, "session", "sessions"))")])
                        }
                }
            }
            .chartXScale(domain: interval.start...interval.end)
            .chartXAxis { dayAxis(period) }
            .chartYAxis { countAxis() }
            .chartYScale(domain: 0...max(buckets.map { displayVolume($0.pumpedML) }.max() ?? 1, 1))
            .chartXSelection(value: $selection)
            .frame(height: 180)
            .sensoryFeedback(.selection, trigger: selected?.day)
            .growIn($grow)
        }
    }
}

// MARK: - Tummy time by day

struct DailyTummyCard: View {
    let period: Period
    let interval: DateInterval
    let buckets: [CareDay]

    @State private var selection: Date?
    @State private var grow = 0.0

    private var selected: CareDay? {
        guard let selection else { return nil }
        return buckets.first { Calendar.current.isDate($0.day, inSameDayAs: selection) }
    }

    private var ticks: [Double] { minuteTicks(upTo: max(buckets.map(\.tummyMin).max() ?? 10, 10)) }

    var body: some View {
        InsightCard("Tummy time by day", subtitle: "Minutes a day") {
            Chart {
                ForEach(buckets) { b in
                    BarMark(x: .value("Day", b.day, unit: .day), y: .value("Minutes", b.tummyMin * grow))
                        .foregroundStyle(Theme.ink)
                }
                .opacity(selected == nil ? 1 : 0.55)

                if let s = selected {
                    RuleMark(x: .value("Day", s.day, unit: .day))
                        .foregroundStyle(Color.primary.opacity(0.15))
                        .zIndex(-1)
                        .annotation(position: .top, spacing: 4, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            Callout(
                                title: dayTitle(s.day),
                                lines: [(Theme.ink, "\(Fmt.duration(s.tummySec)) · \(plural(s.tummySessions, "time", "times"))")]
                                    + (s.baths > 0 ? [(Theme.ink.opacity(0.5), s.baths == 1 ? "Bath" : "\(s.baths) baths")] : [])
                            )
                        }
                }
            }
            .chartXScale(domain: interval.start...interval.end)
            .chartXAxis { dayAxis(period) }
            .chartYAxis { minutesAxis(ticks) }
            .chartYScale(domain: 0...(ticks.last ?? 10))
            .chartXSelection(value: $selection)
            .frame(height: 180)
            .sensoryFeedback(.selection, trigger: selected?.day)
            .growIn($grow)
        }
    }
}
