import SwiftUI
import SwiftData

enum InsightTopic: String, CaseIterable, Identifiable {
    case feeding = "Feeding", diapers = "Diapers", care = "Care"
    var id: String { rawValue }
}

struct InsightsView: View {
    @Query(sort: \Feed.start) private var feeds: [Feed]
    @Query(sort: \Diaper.date) private var diapers: [Diaper]
    @Query(sort: \Event.date) private var events: [Event]

    @SceneStorage("insights.topic") private var topic: InsightTopic = .feeding
    @State private var period: Period = .week
    @State private var anchor: Date = .now

    var body: some View {
        NavigationStack {
            Group {
                if feeds.isEmpty && diapers.isEmpty && events.isEmpty {
                    ContentUnavailableView {
                        Label("No Data Yet", systemImage: "chart.bar.xaxis")
                    } description: {
                        Text("Charts appear once you log a few feeds and diapers.")
                    } actions: {
                        #if DEBUG
                        Button("Load Sample Data") { SampleData.load(into: Tracker.shared.context) }
                            .buttonStyle(.lineProminent)
                        #endif
                    }
                } else {
                    content
                }
            }
            .background(Theme.paper)
            .navigationTitle("Insights")
            .toolbar { SidebarButton() }
        }
    }

    private var content: some View {
        let now = Date.now
        let interval = period.interval(containing: anchor)
        let previous = period.interval(containing: period.shift(anchor, by: -1))
        // Today so far is compared with yesterday up to the same time of day, not all of yesterday.
        let isPartialDay = period == .day && interval.contains(now)
        let comparison = isPartialDay
            ? DateInterval(start: previous.start, duration: now.timeIntervalSince(interval.start))
            : previous
        // Only turn the entries near the visible periods into records.
        let window = DateInterval(start: previous.start.addingTimeInterval(-86_400), end: interval.end)
        let data = InsightData(
            feeds: feeds
                .filter { $0.start < window.end && ($0.end ?? now) > window.start }
                .map { $0.record(now: now) },
            diapers: diapers
                .filter { $0.date >= window.start && $0.date < window.end }
                .map(\.record),
            events: events.filter { $0.date >= window.start && $0.date < window.end },
            now: now
        )
        let compare = Comparison(
            name: isPartialDay ? "this time yesterday" : period.previousName,
            perDay: period != .day,
            current: data.totals(interval),
            previous: data.totals(comparison)
        )

        return ScrollView {
            VStack(spacing: 0) {
                VStack(spacing: 14) {
                    TopicTabs(topic: $topic)

                    Picker("Period", selection: $period.animation(.snappy)) {
                        ForEach(Period.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)

                    PeriodNavigator(period: period, interval: interval, anchor: $anchor)
                }
                .padding(.bottom, 8)

                Group {
                    switch topic {
                    case .feeding: FeedingInsights(period: period, interval: interval, data: data, compare: compare)
                    case .diapers: DiaperInsights(period: period, interval: interval, data: data, compare: compare)
                    case .care: CareInsights(period: period, interval: interval, data: data, compare: compare)
                    }
                }
                .id(topic)
                .transition(.blurReplace)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 32)
        }
        .contentMargins(.top, 8, for: .scrollContent)
        .gesture(
            DragGesture(minimumDistance: 40).onEnded { value in
                guard abs(value.translation.width) > abs(value.translation.height) * 2 else { return }
                let step = value.translation.width < 0 ? 1 : -1
                let next = period.shift(anchor, by: step)
                if step < 0 || next <= .now { withAnimation(.snappy) { anchor = next } }
            }
        )
    }
}

// MARK: - Data

/// Records for the visible period and the one before it, turned into what the charts need.
struct InsightData {
    let feeds: [FeedRecord]
    let diapers: [DiaperRecord]
    let volumes: [VolumeRecord]
    let care: [CareRecord]
    let now: Date

    init(feeds: [FeedRecord], diapers: [DiaperRecord], events: [Event], now: Date) {
        self.feeds = feeds
        self.diapers = diapers
        self.volumes = events.compactMap(\.volumeRecord)
        self.care = events.compactMap { $0.careRecord(now: now) }
        self.now = now
    }

    var bottleDates: [Date] { volumes.filter { $0.kind == .bottle }.map(\.date) }

    struct Totals {
        var summary: Summary
        var volumes: VolumeTotals
        var care: CareTotals
    }

    func totals(_ i: DateInterval) -> Totals {
        Totals(
            summary: Stats.summary(i, feeds: feeds, bottles: bottleDates, diapers: diapers, now: now),
            volumes: Stats.volumes(i, volumes),
            care: Stats.care(i, care)
        )
    }

    func days(_ i: DateInterval) -> [DayBucket] { Stats.days(i, feeds: feeds, bottles: bottleDates, diapers: diapers) }
}

/// The current period against the previous one, phrased for the delta line under each figure.
struct Comparison {
    let name: String
    let perDay: Bool
    let current: InsightData.Totals
    let previous: InsightData.Totals

    var div: Double { perDay ? current.summary.days : 1 }
    var pdiv: Double { perDay ? previous.summary.days : 1 }
    /// Counts for the whole period are only compared when both periods cover the same time.
    var sameLength: Bool { abs(current.summary.days - previous.summary.days) <= 0.01 }

    func delta(_ now: Double?, _ before: Double?, minimum: Double = 0.05, had: Bool = true,
               format: (Double) -> String) -> String? {
        guard had, let now, let before else { return nil }
        let d = now - before
        if abs(d) < minimum { return "Same as \(name)" }
        return "\(d > 0 ? "+" : "−")\(format(abs(d))) vs \(name)"
    }

    func perDayDelta(_ now: Double, _ before: Double, had: Bool) -> String? {
        delta(now / div, before / pdiv, had: had) { Fmt.number($0) }
    }

    func durationDelta(_ now: Double?, _ before: Double?, had: Bool = true) -> String? {
        delta(now, before, minimum: 60, had: had) { Fmt.duration($0) }
    }

    /// Less than 1 mL or 0.1 oz reads as the same.
    func volumeDelta(_ now: Double, _ before: Double, had: Bool) -> String? {
        delta(now / div, before / pdiv, minimum: Units.usesMetric ? 1 : Units.ml(fromOunces: 0.05), had: had) {
            Units.volume($0)
        }
    }

    func title(_ base: String) -> String { perDay ? "\(base) a day" : base }
}

// MARK: - Topics

private struct FeedingInsights: View {
    let period: Period
    let interval: DateInterval
    let data: InsightData
    let compare: Comparison

    var body: some View {
        let s = compare.current.summary, p = compare.previous.summary
        let v = compare.current.volumes, pv = compare.previous.volumes
        let c = compare
        var rows: [[Stat]] = [
            [
                Stat(title: c.title("Feeds"), glyph: Glyph.feed,
                     value: Fmt.number(Double(s.feeds) / c.div),
                     detail: s.bottles > 0 ? "Incl. \(Fmt.number(Double(s.bottles) / c.div)) bottle\(s.bottles == 1 && !c.perDay ? "" : "s")" : nil,
                     delta: c.perDayDelta(Double(s.feeds), Double(p.feeds), had: p.feeds > 0)),
                Stat(title: c.title("Nursing"), glyph: "clock",
                     value: Fmt.duration(s.totalSec / c.div),
                     delta: c.durationDelta(s.totalSec / c.div, p.totalSec / c.pdiv, had: p.totalSec > 0)),
            ],
            [
                Stat(title: "Average nursing", glyph: "hourglass",
                     value: s.avgFeedSec.map(Fmt.duration) ?? "—",
                     delta: c.durationDelta(s.avgFeedSec, p.avgFeedSec)),
                Stat(title: "Average gap", glyph: "arrow.left.and.right",
                     value: s.avgIntervalSec.map(Fmt.duration) ?? "—",
                     delta: c.durationDelta(s.avgIntervalSec, p.avgIntervalSec)),
            ],
        ]
        if !v.isEmpty || !pv.isEmpty {
            rows.append([
                Stat(title: c.title("Bottle"), glyph: EventKind.bottle.glyph, tint: Theme.bottle,
                     value: v.bottles == 0 ? "—" : Units.volume(v.bottleML / c.div),
                     delta: v.bottles == 0 ? nil : c.volumeDelta(v.bottleML, pv.bottleML, had: pv.bottles > 0)),
                Stat(title: c.title("Pumped"), glyph: EventKind.pump.glyph, tint: Theme.pump,
                     value: v.pumps == 0 ? "—" : Units.volume(v.pumpedML / c.div),
                     delta: v.pumps == 0 ? nil : c.volumeDelta(v.pumpedML, pv.pumpedML, had: pv.pumps > 0)),
            ])
        }

        return VStack(spacing: 0) {
            StatGrid(rows: rows, footer: s.longestStretchSec.map {
                StatGrid.Footer(title: "Longest stretch between feeds", glyph: Glyph.stretch, value: Fmt.duration($0))
            })

            if period == .day {
                DayTimelineCard(day: interval, subtitle: "Each bar is time on a side", lanes: lanes)
                HourlyCard(title: "By hour", subtitle: "Minutes nursing in each hour", metric: .nursing,
                           buckets: Stats.hours(interval, feeds: data.feeds, diapers: data.diapers), averaged: false)
            } else {
                DailyFeedingCard(period: period, interval: interval, buckets: data.days(interval),
                                 volumes: Stats.volumeDays(interval, data.volumes))
                if v.pumps > 0 {
                    DailyPumpingCard(period: period, interval: interval, buckets: Stats.volumeDays(interval, data.volumes))
                }
                HeatmapCard(interval: interval, feeds: data.feeds, diapers: data.diapers, metric: .nursing)
                HourlyCard(title: "A typical day",
                           subtitle: "Average minutes nursing per hour this \(period.rawValue.lowercased())",
                           metric: .nursing,
                           buckets: Stats.hourProfile(interval, feeds: data.feeds, diapers: data.diapers, now: data.now),
                           averaged: true)
            }

            SideBalanceCard(summary: s, feeds: data.feeds.filter { Stats.contains(interval, $0.start) })
        }
    }

    private var lanes: [TimelineLane] {
        let segments = data.feeds.flatMap(\.segments).filter { $0.end > interval.start && $0.start < interval.end }
        var out = [TimelineLane(label: "Nursing", spans: segments.map {
            TimelineLane.Span(start: $0.start, end: $0.end, color: Theme.color($0.side))
        })]
        let inDay = data.volumes.filter { Stats.contains(interval, $0.date) }
        let bottles = inDay.filter { $0.kind == .bottle }
        let pumps = inDay.filter { $0.kind == .pump }
        if !bottles.isEmpty {
            out.append(TimelineLane(label: "Bottle", marks: bottles.map {
                TimelineLane.Mark(date: $0.date, symbol: .glyph(EventKind.bottle.glyph, Theme.bottle))
            }))
        }
        if !pumps.isEmpty {
            out.append(TimelineLane(label: "Pump", marks: pumps.map {
                TimelineLane.Mark(date: $0.date, symbol: .glyph(EventKind.pump.glyph, Theme.pump))
            }))
        }
        return out
    }
}

private struct DiaperInsights: View {
    let period: Period
    let interval: DateInterval
    let data: InsightData
    let compare: Comparison

    var body: some View {
        let s = compare.current.summary, p = compare.previous.summary
        let c = compare
        let had = p.diapers > 0

        VStack(spacing: 0) {
            StatGrid(rows: [
                [
                    Stat(title: c.title("Diapers"), glyph: "number",
                         value: Fmt.number(Double(s.diapers) / c.div),
                         delta: c.perDayDelta(Double(s.diapers), Double(p.diapers), had: had)),
                    Stat(title: "Longest without poop", glyph: "hourglass",
                         value: s.longestPoopGapSec.map(Fmt.duration) ?? "—",
                         delta: c.durationDelta(s.longestPoopGapSec, p.longestPoopGapSec)),
                ],
                [
                    Stat(title: c.title("Pee"), glyph: Glyph.pee, tint: Theme.pee,
                         value: Fmt.number(Double(s.pee) / c.div),
                         delta: c.perDayDelta(Double(s.pee), Double(p.pee), had: had)),
                    Stat(title: c.title("Poop"), glyph: Glyph.poop, tint: Theme.poop,
                         value: Fmt.number(Double(s.poop) / c.div),
                         delta: c.perDayDelta(Double(s.poop), Double(p.poop), had: had)),
                ],
            ])

            if period == .day {
                DayTimelineCard(day: interval, subtitle: "Each mark is a diaper", lanes: [
                    TimelineLane(label: "Diapers", marks: data.diapers.filter { Stats.contains(interval, $0.date) }.map {
                        TimelineLane.Mark(date: $0.date, symbol: .diaper(DiaperKind(pee: $0.pee, poop: $0.poop)))
                    }),
                ])
                HourlyCard(title: "By hour", subtitle: "Diapers in each hour", metric: .diapers,
                           buckets: Stats.hours(interval, feeds: data.feeds, diapers: data.diapers), averaged: false)
            } else {
                DailyDiaperCard(period: period, interval: interval, buckets: data.days(interval))
                HeatmapCard(interval: interval, feeds: data.feeds, diapers: data.diapers, metric: .diapers)
                HourlyCard(title: "A typical day",
                           subtitle: "Average diapers per hour this \(period.rawValue.lowercased())",
                           metric: .diapers,
                           buckets: Stats.hourProfile(interval, feeds: data.feeds, diapers: data.diapers, now: data.now),
                           averaged: true)
            }
        }
    }
}

private struct CareInsights: View {
    let period: Period
    let interval: DateInterval
    let data: InsightData
    let compare: Comparison

    var body: some View {
        let t = compare.current.care, pt = compare.previous.care
        let c = compare
        let hadTummy = pt.tummySessions > 0
        let none = t.tummySessions == 0

        VStack(spacing: 0) {
            if t.isEmpty && pt.isEmpty {
                VStack(spacing: 10) {
                    Image(systemName: EventKind.tummyTime.glyph)
                        .font(.system(size: 34))
                        .foregroundStyle(Theme.ink.opacity(0.35))
                        .symbolEffect(.wiggle, options: .nonRepeating)
                    Text("No tummy time or baths \(period == .day ? "this day" : "this \(period.rawValue.lowercased())")")
                        .font(.allo(.subheadline, .medium))
                    Text("Start tummy time or log a bath from Today, or from the + menu.")
                        .font(.allo(.footnote))
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 48)
            } else {
                StatGrid(rows: [
                    [
                        Stat(title: c.title("Tummy time"), glyph: EventKind.tummyTime.glyph,
                             value: none ? "—" : Fmt.duration(t.tummySec / c.div),
                             delta: none ? nil : c.durationDelta(t.tummySec / c.div, pt.tummySec / c.pdiv, had: hadTummy)),
                        Stat(title: c.title("Sessions"), glyph: "repeat",
                             value: none ? "—" : Fmt.number(Double(t.tummySessions) / c.div),
                             delta: none ? nil : c.perDayDelta(Double(t.tummySessions), Double(pt.tummySessions), had: hadTummy)),
                    ],
                    [
                        Stat(title: "Longest tummy time", glyph: "hourglass",
                             value: none ? "—" : Fmt.duration(t.longestTummySec),
                             delta: none ? nil : c.durationDelta(t.longestTummySec, pt.longestTummySec, had: hadTummy)),
                        // A count for the whole period ("0.3 baths a day" reads oddly).
                        Stat(title: t.baths == 1 ? "Bath" : "Baths", glyph: EventKind.bath.glyph,
                             value: "\(t.baths)",
                             delta: c.sameLength ? c.delta(Double(t.baths), Double(pt.baths), minimum: 1) { Fmt.number($0) } : nil),
                    ],
                ])

                if period == .day {
                    let inDay = data.care.filter { Stats.contains(interval, $0.date) }
                    DayTimelineCard(day: interval, subtitle: "Tummy time and baths", lanes: [
                        TimelineLane(label: "Tummy", spans: inDay.filter { $0.kind == .tummyTime }.map {
                            TimelineLane.Span(start: $0.date, end: $0.date.addingTimeInterval($0.seconds), color: Theme.ink)
                        }),
                        TimelineLane(label: "Bath", marks: inDay.filter { $0.kind == .bath }.map {
                            TimelineLane.Mark(date: $0.date, symbol: .glyph(EventKind.bath.glyph, Theme.ink))
                        }),
                    ])
                } else if t.tummySessions > 0 {
                    DailyTummyCard(period: period, interval: interval, buckets: Stats.careDays(interval, data.care))
                }
            }
        }
    }
}

// MARK: - Pieces

/// Feeding · Diapers · Care, with an underline that slides to the chosen one.
private struct TopicTabs: View {
    @Binding var topic: InsightTopic
    @Namespace private var underline

    var body: some View {
        HStack(spacing: 24) {
            ForEach(InsightTopic.allCases) { t in
                Button {
                    withAnimation(.spring(duration: 0.35, bounce: 0.35)) { topic = t }
                } label: {
                    Text(t.rawValue)
                        .font(Theme.display(.title3))
                        .foregroundStyle(topic == t ? Theme.ink : Theme.ink.opacity(0.4))
                        .padding(.vertical, 6)
                        .overlay(alignment: .bottom) {
                            if topic == t {
                                Capsule()
                                    .fill(Theme.ink)
                                    .frame(height: 2)
                                    .matchedGeometryEffect(id: "underline", in: underline)
                            }
                        }
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(topic == t ? .isSelected : [])
            }
            Spacer()
        }
        .sensoryFeedback(.selection, trigger: topic)
    }
}

private struct PeriodNavigator: View {
    let period: Period
    let interval: DateInterval
    @Binding var anchor: Date

    var body: some View {
        let isCurrent = interval.contains(.now)
        HStack {
            Button("Previous", systemImage: "chevron.left") {
                withAnimation(.snappy) { anchor = period.shift(anchor, by: -1) }
            }
            .frame(width: 44, height: 44)

            Spacer()

            VStack(spacing: 2) {
                Text(period.title(for: interval))
                    .font(Theme.display(.headline))
                    .contentTransition(.numericText())
                if !isCurrent {
                    Button("Jump to now") { withAnimation(.snappy) { anchor = .now } }
                        .font(.allo(.footnote))
                }
            }

            Spacer()

            Button("Next", systemImage: "chevron.right") {
                withAnimation(.snappy) { anchor = period.shift(anchor, by: 1) }
            }
            .frame(width: 44, height: 44)
            .disabled(isCurrent)
        }
        .labelStyle(.iconOnly)
        .buttonStyle(.plain)
        .foregroundStyle(Theme.ink)
    }
}

private struct Stat {
    let title: String
    var glyph: String? = nil
    var tint: Color = Theme.ink.opacity(0.6)
    let value: String
    var detail: String? = nil
    let delta: String?
}

/// Two figures a row, divided by hairlines, with an optional one-line footer.
private struct StatGrid: View {
    struct Footer { let title: String; let glyph: String; let value: String }

    let rows: [[Stat]]
    var footer: Footer? = nil

    var body: some View {
        VStack(spacing: 0) {
            Divider()
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(alignment: .top, spacing: 0) {
                    ForEach(Array(row.enumerated()), id: \.offset) { i, stat in
                        if i > 0 { Divider().padding(.trailing, 16) }
                        cell(stat)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                Divider()
            }
            if let footer {
                HStack {
                    Label {
                        Text(footer.title).foregroundStyle(.secondary)
                    } icon: {
                        Image(systemName: footer.glyph).foregroundStyle(Theme.ink.opacity(0.6))
                    }
                    Spacer()
                    Text(footer.value).monospacedDigit().contentTransition(.numericText())
                }
                .font(.allo(.subheadline))
                .padding(.vertical, 14)
                Divider()
            }
        }
        .padding(.bottom, 12)
    }

    private func cell(_ stat: Stat) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(stat.value)
                .font(Theme.figure(28))
                .contentTransition(.numericText())
            HStack(spacing: 4) {
                if let glyph = stat.glyph {
                    Image(systemName: glyph)
                        .imageScale(glyph == Glyph.poop ? .small : .medium)
                        .foregroundStyle(stat.tint)
                }
                Text(stat.title)
            }
            .font(.allo(.footnote))
            .foregroundStyle(.secondary)
            ForEach([stat.detail, stat.delta ?? " "].compactMap { $0 }, id: \.self) { line in
                Text(line)
                    .font(.allo(.caption))
                    .foregroundStyle(.tertiary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 14)
        .accessibilityElement(children: .combine)
    }
}
