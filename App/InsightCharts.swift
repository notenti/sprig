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
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.allo(.caption2)).foregroundStyle(.secondary)
            ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                HStack(spacing: 5) {
                    Rectangle().fill(line.0).frame(width: 6, height: 6)
                    Text(line.1).font(.allo(.caption, .medium)).monospacedDigit()
                }
            }
        }
        .padding(8)
        .background(Theme.wash, in: .rect(cornerRadius: 8, style: .continuous))
    }
}

private func minutesAxis() -> some AxisContent {
    AxisMarks(position: .leading) { value in
        AxisGridLine()
        AxisValueLabel {
            if let v = value.as(Double.self) { Text(Fmt.axisMinutes(v)) }
        }
    }
}

private let sideScale: KeyValuePairs<String, Color> = ["Left": Theme.left, "Right": Theme.right]
private let diaperScale: KeyValuePairs<String, Color> = ["Pee": Theme.pee, "Poop": Theme.poop]

// MARK: - Daily bars (week / month)

private func dayAxis(_ period: Period) -> some AxisContent {
    AxisMarks(values: .stride(by: .day, count: period == .week ? 1 : 7)) { _ in
        AxisGridLine()
        AxisValueLabel(
            format: period == .week ? .dateTime.weekday(.abbreviated) : .dateTime.month(.abbreviated).day(),
            centered: period == .week
        )
    }
}

struct DailyFeedingCard: View {
    enum Metric: String, CaseIterable, Identifiable {
        case time = "Time", feeds = "Feeds"
        var id: String { rawValue }
    }

    let period: Period
    let interval: DateInterval
    let buckets: [DayBucket]

    @State private var metric: Metric = .time
    @State private var selection: Date?

    private var selected: DayBucket? {
        guard let selection else { return nil }
        return buckets.first { Calendar.current.isDate($0.day, inSameDayAs: selection) }
    }

    var body: some View {
        InsightCard("Feeding by day", subtitle: metric == .time ? "Minutes on each side" : "Number of feeds") {
            Picker("Metric", selection: $metric.animation(.snappy)) {
                ForEach(Metric.allCases) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .fixedSize()
        } content: {
            Chart {
                ForEach(buckets) { b in
                    if metric == .time {
                        BarMark(x: .value("Day", b.day, unit: .day), y: .value("Minutes", b.leftMin))
                            .foregroundStyle(by: .value("Side", "Left"))
                        BarMark(x: .value("Day", b.day, unit: .day), y: .value("Minutes", b.rightMin))
                            .foregroundStyle(by: .value("Side", "Right"))
                    } else {
                        BarMark(x: .value("Day", b.day, unit: .day), y: .value("Feeds", b.feeds))
                            .foregroundStyle(Theme.moss)
                    }
                }
                .opacity(selected == nil ? 1 : 0.55)

                if let s = selected {
                    RuleMark(x: .value("Day", s.day, unit: .day))
                        .foregroundStyle(Color.primary.opacity(0.15))
                        .zIndex(-1)
                        .annotation(position: .top, spacing: 4, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            Callout(
                                title: s.day.formatted(.dateTime.weekday().month().day()),
                                lines: [
                                    (Theme.ink, "\(s.feeds) feeds · \(Fmt.duration(s.totalMin * 60))"),
                                    (Theme.left, "Left \(Fmt.duration(s.leftMin * 60))"),
                                    (Theme.right, "Right \(Fmt.duration(s.rightMin * 60))"),
                                ]
                            )
                        }
                }
            }
            .chartForegroundStyleScale(sideScale)
            .chartXScale(domain: interval.start...interval.end)
            .chartXAxis { dayAxis(period) }
            .chartYAxis {
                if metric == .time { minutesAxis() } else { AxisMarks(position: .leading) }
            }
            .chartXSelection(value: $selection)
            .chartLegend(metric == .time ? .visible : .hidden)
            .frame(height: 220)
            .sensoryFeedback(.selection, trigger: selected?.day)
        }
    }
}

struct DailyDiaperCard: View {
    let period: Period
    let interval: DateInterval
    let buckets: [DayBucket]

    @State private var selection: Date?

    private var selected: DayBucket? {
        guard let selection else { return nil }
        return buckets.first { Calendar.current.isDate($0.day, inSameDayAs: selection) }
    }

    var body: some View {
        InsightCard("Diapers by day", subtitle: "A pee + poop diaper counts toward both") {
            Chart {
                ForEach(buckets) { b in
                    BarMark(x: .value("Day", b.day, unit: .day), y: .value("Count", b.pee))
                        .foregroundStyle(by: .value("Type", "Pee"))
                    BarMark(x: .value("Day", b.day, unit: .day), y: .value("Count", b.poop))
                        .foregroundStyle(by: .value("Type", "Poop"))
                }
                .opacity(selected == nil ? 1 : 0.55)

                if let s = selected {
                    RuleMark(x: .value("Day", s.day, unit: .day))
                        .foregroundStyle(Color.primary.opacity(0.15))
                        .zIndex(-1)
                        .annotation(position: .top, spacing: 4, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            Callout(
                                title: s.day.formatted(.dateTime.weekday().month().day()),
                                lines: [(Theme.pee, "\(s.pee) pee"), (Theme.poop, "\(s.poop) poop")]
                            )
                        }
                }
            }
            .chartForegroundStyleScale(diaperScale)
            .chartXScale(domain: interval.start...interval.end)
            .chartXAxis { dayAxis(period) }
            .chartYAxis { AxisMarks(position: .leading) }
            .chartXSelection(value: $selection)
            .frame(height: 200)
            .sensoryFeedback(.selection, trigger: selected?.day)
        }
    }
}

// MARK: - Hourly bars (one day, or a period averaged into a typical day)

struct HourlyCard: View {
    enum Metric: String, CaseIterable, Identifiable {
        case nursing = "Nursing", diapers = "Diapers"
        var id: String { rawValue }
    }

    let title: String
    let subtitle: String?
    let buckets: [HourBucket]
    let averaged: Bool

    @State private var metric: Metric = .nursing
    @State private var selection: Date?

    private var selected: HourBucket? {
        guard let selection else { return nil }
        let cal = Calendar.current
        let h = cal.component(.hour, from: selection)
        return buckets.first { cal.component(.hour, from: $0.hour) == h }
    }

    var body: some View {
        let domainStart = buckets.first?.hour ?? .now
        let domainEnd = domainStart.addingTimeInterval(24 * 3600)

        InsightCard(title, subtitle: subtitle) {
            Picker("Metric", selection: $metric.animation(.snappy)) {
                ForEach(Metric.allCases) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .fixedSize()
        } content: {
            Chart {
                ForEach(buckets) { b in
                    if metric == .nursing {
                        BarMark(x: .value("Hour", b.hour, unit: .hour), y: .value("Minutes", b.leftMin))
                            .foregroundStyle(by: .value("Series", "Left"))
                        BarMark(x: .value("Hour", b.hour, unit: .hour), y: .value("Minutes", b.rightMin))
                            .foregroundStyle(by: .value("Series", "Right"))
                    } else {
                        BarMark(x: .value("Hour", b.hour, unit: .hour), y: .value("Count", b.pee))
                            .foregroundStyle(by: .value("Series", "Pee"))
                        BarMark(x: .value("Hour", b.hour, unit: .hour), y: .value("Count", b.poop))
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
            .chartXAxis {
                AxisMarks(values: .stride(by: .hour, count: 6)) { _ in
                    AxisGridLine()
                    AxisValueLabel(format: .dateTime.hour())
                }
            }
            .chartYAxis {
                if metric == .nursing { minutesAxis() } else { AxisMarks(position: .leading) }
            }
            .chartXSelection(value: $selection)
            .frame(height: 200)
            .sensoryFeedback(.selection, trigger: selected?.hour)
        }
    }

    private func hourRange(_ d: Date) -> String {
        let end = d.addingTimeInterval(3600)
        return "\(d.formatted(.dateTime.hour())) – \(end.formatted(.dateTime.hour()))"
    }

    private func calloutLines(_ b: HourBucket) -> [(Color, String)] {
        switch metric {
        case .nursing:
            [(Theme.left, "Left \(Fmt.duration(b.leftMin * 60))"),
             (Theme.right, "Right \(Fmt.duration(b.rightMin * 60))"),
             (Theme.ink, "\(Fmt.number(b.feeds)) feeds started")]
        case .diapers:
            [(Theme.pee, "\(Fmt.number(b.pee)) pee"), (Theme.poop, "\(Fmt.number(b.poop)) poop")]
        }
    }
}

// MARK: - Day timeline

struct DayTimelineCard: View {
    let day: DateInterval
    let feeds: [FeedRecord]
    let diapers: [DiaperRecord]

    var body: some View {
        let segments = feeds.flatMap(\.segments).filter { $0.end > day.start && $0.start < day.end }
        let dayDiapers = diapers.filter { Stats.contains(day, $0.date) }

        InsightCard("Timeline", subtitle: "Each bar is time on a side") {
            Chart {
                ForEach(Array(segments.enumerated()), id: \.offset) { _, s in
                    BarMark(
                        xStart: .value("Start", max(s.start, day.start)),
                        xEnd: .value("End", max(min(s.end, day.end), max(s.start, day.start).addingTimeInterval(240))),
                        y: .value("Lane", "Nursing"),
                        height: .ratio(0.6)
                    )
                    .foregroundStyle(by: .value("Side", s.side.name))
                                    }
                ForEach(dayDiapers) { d in
                    PointMark(x: .value("Time", d.date), y: .value("Lane", "Diapers"))
                        .symbol {
                            DiaperGlyph(kind: DiaperKind(pee: d.pee, poop: d.poop)).font(.allo(size: 11))
                        }
                }
            }
            .chartForegroundStyleScale(sideScale)
            .chartXScale(domain: day.start...day.end)
            .chartXAxis {
                AxisMarks(values: .stride(by: .hour, count: 3)) { _ in
                    AxisGridLine()
                    AxisValueLabel(format: .dateTime.hour())
                }
            }
            .chartYScale(domain: ["Nursing", "Diapers"])
            .chartLegend(.hidden)
            .frame(height: 130)
        }
    }
}

// MARK: - Heatmap (time of day across the period)

struct HeatmapCard: View {
    let interval: DateInterval
    let feeds: [FeedRecord]
    let diapers: [DiaperRecord]

    @State private var metric: Stats.HeatMetric = .nursing

    var body: some View {
        let cells = Stats.heatmap(interval, feeds: feeds, diapers: diapers, metric: metric)
        let base = metric == .nursing ? Theme.moss : Theme.poop
        let maxValue = max(cells.map(\.value).max() ?? 1, 1)

        InsightCard("Time of day", subtitle: metric == .nursing ? "Minutes nursing in each hour" : "Diapers in each hour") {
            Picker("Metric", selection: $metric.animation(.snappy)) {
                ForEach(Stats.HeatMetric.allCases) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .fixedSize()
        } content: {
            Chart(cells) { c in
                RectangleMark(
                    xStart: .value("Day", c.day.addingTimeInterval(86_400 * 0.06)),
                    xEnd: .value("Day", c.day.addingTimeInterval(86_400 * 0.94)),
                    yStart: .value("Hour", -Double(c.hour) - 0.06),
                    yEnd: .value("Hour", -Double(c.hour) - 0.94)
                )
                .foregroundStyle(base.opacity(0.08 + 0.82 * min(1, c.value / maxValue)))
            }
            .chartXScale(domain: interval.start...interval.end)
            .chartYScale(domain: -24...0)
            .chartXAxis { dayAxis(interval.duration > 8 * 86_400 ? .month : .week) }
            .chartYAxis {
                AxisMarks(position: .leading, values: [0.0, -6, -12, -18, -24]) { value in
                    AxisGridLine()
                    AxisValueLabel {
                        if let v = value.as(Double.self) { Text(hourLabel(Int(-v))) }
                    }
                }
            }
            .frame(height: 260)
        }
    }

    private func hourLabel(_ h: Int) -> String {
        switch h % 24 {
        case 0: "12a"
        case 12: "12p"
        case let x where x < 12: "\(x)a"
        case let x: "\(x - 12)p"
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
