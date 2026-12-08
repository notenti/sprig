import SwiftUI
import SwiftData

struct InsightsView: View {
    @Query(sort: \Feed.start) private var feeds: [Feed]
    @Query(sort: \Diaper.date) private var diapers: [Diaper]
    @Query(sort: \Event.date) private var events: [Event]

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
        // Only turn the feeds and diapers near the visible periods into records.
        let window = DateInterval(start: previous.start.addingTimeInterval(-86_400), end: interval.end)
        let feedRecords = feeds
            .filter { $0.start < window.end && ($0.end ?? now) > window.start }
            .map { $0.record(now: now) }
        let diaperRecords = diapers
            .filter { $0.date >= window.start && $0.date < window.end }
            .map(\.record)
        let summary = Stats.summary(interval, feeds: feedRecords, diapers: diaperRecords, now: now)
        let previousSummary = Stats.summary(comparison, feeds: feedRecords, diapers: diaperRecords, now: now)
        let volumeRecords = events
            .filter { $0.date >= window.start && $0.date < window.end }
            .compactMap(\.volumeRecord)
        let volumes = Stats.volumes(interval, volumeRecords)
        let previousVolumes = Stats.volumes(comparison, volumeRecords)
        let careRecords = events
            .filter { $0.date >= window.start && $0.date < window.end }
            .compactMap { $0.careRecord(now: now) }
        let care = Stats.care(interval, careRecords)
        let previousCare = Stats.care(comparison, careRecords)

        return ScrollView {
            VStack(spacing: 0) {
                VStack(spacing: 14) {
                    Picker("Period", selection: $period.animation(.snappy)) {
                        ForEach(Period.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)

                    PeriodNavigator(period: period, interval: interval, anchor: $anchor)
                }
                .padding(.bottom, 8)

                SummaryGrid(
                    period: period,
                    summary: summary,
                    previous: previousSummary,
                    volumes: volumes,
                    previousVolumes: previousVolumes,
                    care: care,
                    previousCare: previousCare,
                    comparisonName: isPartialDay ? "this time yesterday" : period.previousName
                )

                if period == .day {
                    DayTimelineCard(day: interval, feeds: feedRecords, diapers: diaperRecords)
                    HourlyCard(
                        title: "By hour",
                        subtitle: nil,
                        buckets: Stats.hours(interval, feeds: feedRecords, diapers: diaperRecords),
                        averaged: false
                    )
                } else {
                    let days = Stats.days(interval, feeds: feedRecords, diapers: diaperRecords)
                    DailyFeedingCard(period: period, interval: interval, buckets: days)
                    DailyDiaperCard(period: period, interval: interval, buckets: days)
                    if !volumes.isEmpty {
                        DailyVolumeCard(period: period, interval: interval, buckets: Stats.volumeDays(interval, volumeRecords))
                    }
                    if care.tummySessions > 0 {
                        DailyTummyCard(period: period, interval: interval, buckets: Stats.careDays(interval, careRecords))
                    }
                    HeatmapCard(interval: interval, feeds: feedRecords, diapers: diaperRecords)
                    HourlyCard(
                        title: "A typical day",
                        subtitle: "Average per hour this \(period.rawValue.lowercased())",
                        buckets: Stats.hourProfile(interval, feeds: feedRecords, diapers: diaperRecords, now: now),
                        averaged: true
                    )
                }

                SideBalanceCard(summary: summary, feeds: feedRecords.filter { Stats.contains(interval, $0.start) })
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

private struct SummaryGrid: View {
    let period: Period
    let summary: Summary
    let previous: Summary
    var volumes = VolumeTotals()
    var previousVolumes = VolumeTotals()
    var care = CareTotals()
    var previousCare = CareTotals()
    let comparisonName: String

    var body: some View {
        let perDay = period != .day
        let s = summary, p = previous
        let div = perDay ? s.days : 1
        let pdiv = perDay ? p.days : 1

        VStack(spacing: 0) {
            Divider()
            row(
                Stat(title: perDay ? "Feeds a day" : "Feeds", glyph: Glyph.feed, tint: Theme.moss,
                     value: Fmt.number(Double(s.feeds) / div),
                     delta: delta(Double(s.feeds) / div, Double(p.feeds) / pdiv) { Fmt.number($0) }),
                Stat(title: perDay ? "Nursing a day" : "Nursing", glyph: "clock", tint: Theme.moss,
                     value: Fmt.duration(s.totalSec / div),
                     delta: delta(s.totalSec / div, p.totalSec / pdiv, minimum: 60) { Fmt.duration($0) })
            )
            Divider()
            row(
                Stat(title: "Average feed", glyph: "hourglass", tint: Theme.moss,
                     value: s.avgFeedSec.map(Fmt.duration) ?? "—",
                     delta: delta(s.avgFeedSec, p.avgFeedSec, minimum: 60) { Fmt.duration($0) }),
                Stat(title: "Average gap", glyph: "arrow.left.and.right", tint: Theme.moss,
                     value: s.avgIntervalSec.map(Fmt.duration) ?? "—",
                     delta: delta(s.avgIntervalSec, p.avgIntervalSec, minimum: 60) { Fmt.duration($0) })
            )
            Divider()
            row(
                Stat(title: perDay ? "Pee a day" : "Pee", glyph: Glyph.pee, tint: Theme.pee,
                     value: Fmt.number(Double(s.pee) / div),
                     delta: delta(Double(s.pee) / div, Double(p.pee) / pdiv) { Fmt.number($0) }),
                Stat(title: perDay ? "Poop a day" : "Poop", glyph: Glyph.poop, tint: Theme.poop,
                     value: Fmt.number(Double(s.poop) / div),
                     delta: delta(Double(s.poop) / div, Double(p.poop) / pdiv) { Fmt.number($0) })
            )
            Divider()
            if !volumes.isEmpty || !previousVolumes.isEmpty {
                let v = volumes, pv = previousVolumes
                row(
                    Stat(title: perDay ? "Bottle a day" : "Bottle", glyph: EventKind.bottle.glyph, tint: Theme.bottle,
                         value: v.bottles == 0 ? "—" : Units.volume(v.bottleML / div),
                         delta: v.bottles == 0 ? nil : volumeDelta(v.bottleML / div, pv.bottleML / pdiv, had: pv.bottles > 0)),
                    Stat(title: perDay ? "Pumped a day" : "Pumped", glyph: EventKind.pump.glyph, tint: Theme.pump,
                         value: v.pumps == 0 ? "—" : Units.volume(v.pumpedML / div),
                         delta: v.pumps == 0 ? nil : volumeDelta(v.pumpedML / div, pv.pumpedML / pdiv, had: pv.pumps > 0))
                )
                Divider()
            }
            if !care.isEmpty || !previousCare.isEmpty {
                let c = care, pc = previousCare
                row(
                    Stat(title: perDay ? "Tummy time a day" : "Tummy time", glyph: EventKind.tummyTime.glyph, tint: Theme.moss,
                         value: c.tummySessions == 0 ? "—" : Fmt.duration(c.tummySec / div),
                         delta: c.tummySessions == 0 || pc.tummySessions == 0 ? nil
                            : delta(c.tummySec / div, pc.tummySec / pdiv, minimum: 60) { Fmt.duration($0) }),
                    // A count for the whole period ("0.3 baths a day" reads oddly), so it is only
                    // compared when both periods cover the same time: not a week so far vs all of last week.
                    Stat(title: c.baths == 1 ? "Bath" : "Baths", glyph: EventKind.bath.glyph, tint: Theme.moss,
                         value: "\(c.baths)",
                         delta: abs(s.days - p.days) > 0.01 ? nil
                            : delta(Double(c.baths), Double(pc.baths), minimum: 1) { Fmt.number($0) })
                )
                Divider()
            }
            if let stretch = s.longestStretchSec {
                HStack {
                    Label {
                        Text("Longest stretch between feeds").foregroundStyle(.secondary)
                    } icon: {
                        Image(systemName: Glyph.stretch).foregroundStyle(Theme.moss)
                    }
                    Spacer()
                    Text(Fmt.duration(stretch)).monospacedDigit()
                }
                .font(.allo(.subheadline))
                .padding(.vertical, 14)
                Divider()
            }
        }
        .padding(.bottom, 12)
    }

    private struct Stat {
        let title: String
        var glyph: String? = nil
        var tint: Color = Theme.ink
        let value: String
        let delta: String?
    }

    private func row(_ a: Stat, _ b: Stat) -> some View {
        HStack(spacing: 0) {
            cell(a)
            Divider().padding(.trailing, 16)
            cell(b)
        }
        .fixedSize(horizontal: false, vertical: true)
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
            Text(stat.delta ?? " ")
                .font(.allo(.caption))
                .foregroundStyle(.tertiary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 14)
        .accessibilityElement(children: .combine)
    }

    /// Volume deltas compare like with like: no delta when the earlier period had none logged.
    private func volumeDelta(_ now: Double, _ before: Double, had: Bool) -> String? {
        guard had else { return nil }
        let d = now - before
        // Less than 1 mL or 0.1 oz reads as the same.
        if abs(d) < (Units.usesMetric ? 1 : Units.ml(fromOunces: 0.05)) { return "Same as \(comparisonName)" }
        return "\(d > 0 ? "+" : "−")\(Units.volume(abs(d))) vs \(comparisonName)"
    }

    private func delta(_ now: Double?, _ before: Double?, minimum: Double = 0.05,
                       format: (Double) -> String) -> String? {
        guard !previous.isEmpty, let now, let before else { return nil }
        let d = now - before
        if abs(d) < minimum { return "Same as \(comparisonName)" }
        return "\(d > 0 ? "+" : "−")\(format(abs(d))) vs \(comparisonName)"
    }
}
