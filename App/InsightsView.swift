import SwiftUI
import SwiftData

struct InsightsView: View {
    @Query(sort: \Feed.start) private var feeds: [Feed]
    @Query(sort: \Diaper.date) private var diapers: [Diaper]

    @State private var period: Period = .week
    @State private var anchor: Date = .now

    var body: some View {
        NavigationStack {
            Group {
                if feeds.isEmpty && diapers.isEmpty {
                    ContentUnavailableView {
                        Label("No Data Yet", systemImage: "chart.bar.xaxis")
                    } description: {
                        Text("Charts appear once you log a few feeds and diapers.")
                    } actions: {
                        #if DEBUG
                        Button("Load Sample Data") { SampleData.load(into: Tracker.shared.context) }
                            .buttonStyle(.glassProminent)
                        #endif
                    }
                } else {
                    content
                }
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Insights")
        }
    }

    private var content: some View {
        let now = Date.now
        let interval = period.interval(containing: anchor)
        let previous = period.interval(containing: period.shift(anchor, by: -1))
        // Only turn the feeds and diapers near the visible periods into records.
        let window = DateInterval(start: previous.start.addingTimeInterval(-86_400), end: interval.end)
        let feedRecords = feeds
            .filter { $0.start < window.end && ($0.end ?? now) > window.start }
            .map { $0.record(now: now) }
        let diaperRecords = diapers
            .filter { $0.date >= window.start && $0.date < window.end }
            .map(\.record)
        let summary = Stats.summary(interval, feeds: feedRecords, diapers: diaperRecords, now: now)
        let previousSummary = Stats.summary(previous, feeds: feedRecords, diapers: diaperRecords, now: now)

        return ScrollView {
            VStack(spacing: 16) {
                Picker("Period", selection: $period.animation(.snappy)) {
                    ForEach(Period.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                PeriodNavigator(period: period, interval: interval, anchor: $anchor)

                SummaryGrid(period: period, summary: summary, previous: previousSummary)

                if period == .day {
                    DayTimelineCard(day: interval, feeds: feedRecords, diapers: diaperRecords)
                    HourlyCard(
                        title: "By hour",
                        subtitle: nil,
                        buckets: Stats.hours(interval, feeds: feedRecords, diapers: diaperRecords),
                        averaged: false
                    )
                } else {
                    DailyFeedingCard(
                        period: period, interval: interval,
                        buckets: Stats.days(interval, feeds: feedRecords, diapers: diaperRecords)
                    )
                    DailyDiaperCard(
                        period: period, interval: interval,
                        buckets: Stats.days(interval, feeds: feedRecords, diapers: diaperRecords)
                    )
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
            .padding(.horizontal)
            .padding(.bottom, 24)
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
            .labelStyle(.iconOnly)
            .buttonStyle(.glass)
            .buttonBorderShape(.circle)

            Spacer()

            VStack(spacing: 2) {
                Text(period.title(for: interval))
                    .font(.headline)
                    .contentTransition(.numericText())
                if !isCurrent {
                    Button("Jump to now") { withAnimation(.snappy) { anchor = .now } }
                        .font(.caption)
                }
            }

            Spacer()

            Button("Next", systemImage: "chevron.right") {
                withAnimation(.snappy) { anchor = period.shift(anchor, by: 1) }
            }
            .labelStyle(.iconOnly)
            .buttonStyle(.glass)
            .buttonBorderShape(.circle)
            .disabled(isCurrent)
        }
    }
}

private struct SummaryGrid: View {
    let period: Period
    let summary: Summary
    let previous: Summary

    var body: some View {
        let perDay = period != .day
        let s = summary, p = previous
        let div = perDay ? s.days : 1
        let pdiv = perDay ? p.days : 1

        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
            StatTile(
                title: perDay ? "Feeds / day" : "Feeds",
                value: Fmt.number(Double(s.feeds) / div),
                delta: delta(Double(s.feeds) / div, Double(p.feeds) / pdiv) { Fmt.number($0) },
                tint: Theme.feed
            )
            StatTile(
                title: perDay ? "Nursing / day" : "Nursing",
                value: Fmt.duration(s.totalSec / div),
                delta: delta(s.totalSec / div, p.totalSec / pdiv, minimum: 60) { Fmt.duration($0) },
                tint: Theme.left
            )
            StatTile(
                title: "Avg feed",
                value: s.avgFeedSec.map(Fmt.duration) ?? "—",
                delta: delta(s.avgFeedSec, p.avgFeedSec, minimum: 60) { Fmt.duration($0) },
                tint: Theme.right
            )
            StatTile(
                title: "Avg time between",
                value: s.avgIntervalSec.map(Fmt.duration) ?? "—",
                delta: delta(s.avgIntervalSec, p.avgIntervalSec, minimum: 60) { Fmt.duration($0) },
                tint: Theme.right
            )
            StatTile(
                title: perDay ? "Pee / day" : "Pee",
                value: Fmt.number(Double(s.pee) / div),
                delta: delta(Double(s.pee) / div, Double(p.pee) / pdiv) { Fmt.number($0) },
                tint: Theme.pee
            )
            StatTile(
                title: perDay ? "Poop / day" : "Poop",
                value: Fmt.number(Double(s.poop) / div),
                delta: delta(Double(s.poop) / div, Double(p.poop) / pdiv) { Fmt.number($0) },
                tint: Theme.poop
            )
        }

        if let stretch = s.longestStretchSec {
            HStack {
                Label("Longest stretch between feeds", systemImage: "moon.zzz.fill")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Spacer()
                Text(Fmt.duration(stretch)).font(.subheadline.weight(.semibold)).monospacedDigit()
            }
            .card()
        }
    }

    private func delta(_ now: Double?, _ before: Double?, minimum: Double = 0.05,
                       format: (Double) -> String) -> String? {
        guard !previous.isEmpty, let now, let before else { return nil }
        let d = now - before
        if abs(d) < minimum { return "Same as \(period.previousName)" }
        return "\(d > 0 ? "▲" : "▼") \(format(abs(d))) vs \(period.previousName)"
    }
}

private struct StatTile: View {
    let title: String
    let value: String
    let delta: String?
    let tint: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Circle().fill(tint).frame(width: 7, height: 7)
                Text(title).font(.caption.weight(.medium)).foregroundStyle(.secondary)
            }
            Text(value)
                .font(.system(.title2, design: .rounded, weight: .semibold))
                .monospacedDigit()
                .contentTransition(.numericText())
            Text(delta ?? " ")
                .font(.caption2)
                .foregroundStyle(.tertiary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Color(.secondarySystemGroupedBackground), in: .rect(cornerRadius: 18))
    }
}
