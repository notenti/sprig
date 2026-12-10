import SwiftUI

/// A newborn's day and night rhythm (eat, activity, sleep, then evening cluster feeding) on the
/// day timeline's clock: midnight to midnight, every block as tall as it lasts. A general guide
/// to look at, not a plan to follow: the times are fixed for now, around a 10:30 pm bedtime.
struct RhythmView: View {
    var body: some View {
        NavigationStack {
            TimelineView(.everyMinute) { context in
                RhythmContent(now: context.date)
            }
            .background(Theme.paper)
            .navigationTitle("Rhythm")
            .toolbar { SidebarButton() }
        }
    }
}

// MARK: - The schedule

/// One block of the day, in minutes since midnight.
struct RhythmBlock: Identifiable {
    enum Kind { case feed, clusterFeed, activity, nap, sleep, windDown }

    let kind: Kind
    let start: Int
    let end: Int
    let title: String
    let detail: String
    var id: Int { start }

    /// Eat, activity, sleep from 7 am to 6:30 pm; cluster feeding and a wind-down in the evening;
    /// bed at 10:30 pm with one night feed around 3 am.
    static let day: [RhythmBlock] = {
        var blocks = [
            RhythmBlock(kind: .sleep, start: 0, end: 180, title: "Night sleep",
                        detail: "If baby stirs, wait about 10 min"),
            RhythmBlock(kind: .feed, start: 180, end: 210, title: "Night feed",
                        detail: "One feed, then back down"),
            RhythmBlock(kind: .sleep, start: 210, end: 420, title: "Night sleep",
                        detail: "Change only a dirty or very wet diaper"),
        ]
        for hour in [7, 10, 13, 16] {
            let t = hour * 60
            blocks += [
                RhythmBlock(kind: .feed, start: t, end: t + 30, title: "Full feed",
                            detail: "Then a fresh diaper"),
                RhythmBlock(kind: .activity, start: t + 30, end: t + 60, title: "Activity",
                            detail: "Tummy time"),
                RhythmBlock(kind: .nap, start: t + 60, end: t + 150, title: "Nap",
                            detail: "45 min to 1½ h"),
            ]
        }
        blocks += [
            RhythmBlock(kind: .clusterFeed, start: 19 * 60, end: 21 * 60 + 30, title: "Cluster feeding",
                        detail: "A feed every 30–45 min, diaper check midway"),
            RhythmBlock(kind: .windDown, start: 21 * 60 + 30, end: 22 * 60 + 30, title: "Wind-down",
                        detail: "Bath, diaper, tummy time, book, last feed"),
            RhythmBlock(kind: .sleep, start: 22 * 60 + 30, end: 24 * 60, title: "Bed",
                        detail: "Aim for 4–6 h stretches"),
        ]
        return blocks
    }()

}

// MARK: - Content

private struct RhythmContent: View {
    let now: Date

    private var dayStart: Date { Calendar.current.startOfDay(for: now) }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    RhythmCanvas(dayStart: dayStart, now: now)
                        .padding(.horizontal, 20)
                    notes
                        .padding(.horizontal, 20)
                        .padding(.bottom, 32)
                }
            }
            .onAppear {
                let hour = Calendar.current.component(.hour, from: now)
                proxy.scrollTo(RhythmCanvas.hourID(max(hour - 2, 0)), anchor: .top)
            }
        }
    }

    private var notes: some View {
        VStack(alignment: .leading, spacing: 8) {
            Rectangle().fill(Theme.hairline).frame(height: 1)
                .padding(.bottom, 12)
            Text("Good to know")
                .font(.allo(.headline))
            ForEach([
                "Times are an example around a 10:30 pm bedtime.",
                "The aim is to move night feeds into the day and evening, so most eating happens by day and most sleep at night.",
                "Expect 8 to 12 diapers a day. Change a dirty one promptly, day or night.",
                "This is one pediatrician’s approach from about 1 month. Check it with your own pediatrician.",
            ], id: \.self) { line in
                Text(line)
                    .font(.allo(.subheadline))
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

// MARK: - Canvas

/// The blocks on the day timeline's hour scale. Bars are always to scale; when rows crowd, the
/// row moves down and a short line ties it back to its start on the rail.
private struct RhythmCanvas: View {
    let dayStart: Date
    let now: Date

    @ScaledMetric(relativeTo: .body) private var hourHeight: CGFloat = DayClock.hourHeight
    @ScaledMetric(relativeTo: .body) private var shortRow: CGFloat = 34
    @ScaledMetric(relativeTo: .body) private var rowHeight: CGFloat = 48
    @ScaledMetric(relativeTo: .body) private var titleLine: CGFloat = 22
    @ScaledMetric(relativeTo: .body) private var iconSlot: CGFloat = 24
    @ScaledMetric(relativeTo: .caption) private var gutter: CGFloat = 44

    private var railX: CGFloat { gutter + 12 }
    private var textX: CGFloat { railX + 18 }
    private static let barWidth: CGFloat = 8

    @Environment(\.dynamicTypeSize) private var typeSize

    /// Each row's measured height: a detail that wraps makes its row taller.
    @State private var heights: [Int: CGFloat] = [:]

    static func hourID(_ h: Int) -> String { "rhythm-hour-\(h)" }

    private var nowMinute: Double { now.timeIntervalSince(dayStart) / 60 }

    struct Row: Identifiable {
        let block: RhythmBlock
        let anchor: CGFloat
        let top: CGFloat
        var id: Int { block.id }
    }

    private func y(_ minutes: Double) -> CGFloat { CGFloat(minutes) / 60 * hourHeight }

    private func height(_ block: RhythmBlock) -> CGFloat { max(heights[block.id] ?? rowHeight, rowHeight) }

    private func rows() -> [Row] {
        var floor: CGFloat = -.infinity
        return RhythmBlock.day.map { block in
            let anchor = y(Double(block.start))
            let top = max(anchor - shortRow / 2, floor)
            floor = top + height(block) + 2
            return Row(block: block, anchor: anchor, top: top)
        }
    }

    var body: some View {
        let rows = rows()
        let height = max(y(24 * 60), rows.last.map { $0.top + self.height($0.block) } ?? 0) + 12

        ZStack(alignment: .topLeading) {
            VStack(spacing: 0) {
                ForEach(0..<24, id: \.self) { h in
                    Color.clear.frame(height: hourHeight).id(Self.hourID(h))
                }
            }

            Canvas { g, size in draw(in: &g, size: size, rows: rows) }
                .accessibilityHidden(true)

            ForEach(0...24, id: \.self) { h in
                Text(DayClock.hourLabel(h))
                    .font(.allo(.caption, .medium))
                    .foregroundStyle(.secondary)
                    .monospacedDigit()
                    .frame(width: gutter, alignment: .trailing)
                    .offset(y: y(Double(h * 60)) - 8)
                    .opacity(abs(y(Double(h * 60)) - y(nowMinute)) < 14 ? 0 : 1)
                    .accessibilityHidden(true)
            }

            ForEach(rows) { row in
                rowView(row.block)
                    .frame(maxWidth: .infinity, minHeight: rowHeight, alignment: .leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { heights[row.id] = $0 }
                    .padding(.leading, textX - 4)
                    .offset(y: row.top)
            }

            Text(now, format: .dateTime.hour().minute())
                .font(.allo(.caption, .bold))
                .monospacedDigit()
                .foregroundStyle(Theme.live)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(width: gutter, alignment: .trailing)
                .background(Theme.paper)
                .offset(y: y(nowMinute) - 8)
                .accessibilityLabel("Now")
        }
        .frame(maxWidth: .infinity, minHeight: height, alignment: .topLeading)
    }

    private func rowView(_ block: RhythmBlock) -> some View {
        let start = Calendar.current.date(byAdding: .minute, value: block.start, to: dayStart) ?? dayStart
        // Icon and time stay level with the title; the detail wraps under it as far as it needs.
        return HStack(alignment: .top, spacing: 8) {
            icon(block.kind)
                .frame(width: iconSlot, height: titleLine)
            VStack(alignment: .leading, spacing: 1) {
                Text(block.title)
                    .font(.allo(.body, .semibold))
                if typeSize.isAccessibilitySize { time(start) }
                Text(block.detail)
                    .font(.allo(.footnote))
                    .foregroundStyle(.secondary)
            }
            .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 4)
            if !typeSize.isAccessibilitySize {
                time(start)
                    .fixedSize()
                    .frame(height: titleLine)
            }
        }
        .padding(.horizontal, 4)
        .padding(.trailing, 4)
        .padding(.vertical, 5)
        .accessibilityElement(children: .combine)
    }

    private func time(_ date: Date) -> some View {
        Text(date, format: .dateTime.hour().minute())
            .font(.allo(.footnote))
            .monospacedDigit()
            .foregroundStyle(.secondary)
    }

    @ViewBuilder private func icon(_ kind: RhythmBlock.Kind) -> some View {
        switch kind {
        case .feed, .clusterFeed:
            Cups(left: 1, right: 1, size: 13, tint: Theme.ink)
        case .activity:
            Image(systemName: EventKind.tummyTime.glyph).font(.allo(.subheadline))
        case .nap:
            Image(systemName: "zzz").font(.allo(.subheadline))
        case .sleep:
            Image(systemName: Glyph.stretch).font(.allo(.subheadline))
        case .windDown:
            Image(systemName: EventKind.bath.glyph).font(.allo(.subheadline))
        }
    }

    // MARK: Drawing

    private func draw(in g: inout GraphicsContext, size: CGSize, rows: [Row]) {
        let x = railX
        let dayEnd = y(24 * 60)
        let nowY = y(nowMinute)

        for (a, b) in DayClock.night {
            let top = y(Double(a * 60)), bottom = y(Double(b * 60))
            let rect = CGRect(x: x - 14, y: top, width: size.width - x + 14, height: bottom - top)
            g.fill(Path(roundedRect: rect, cornerRadius: 6), with: .color(Theme.wash.opacity(0.45)))
        }

        g.fill(Path(CGRect(x: x - 0.75, y: 0, width: 1.5, height: dayEnd)), with: .color(Theme.hairline))

        // Each row's tick; a row pushed down by the one above gets a short line back to its start.
        for row in rows {
            let rowY = row.top + shortRow / 2
            var tick = Path()
            tick.move(to: CGPoint(x: x + 4, y: row.anchor))
            if rowY - row.anchor > 1 {
                tick.addLine(to: CGPoint(x: x + 10, y: rowY))
            }
            tick.addLine(to: CGPoint(x: x + 14, y: rowY))
            g.stroke(tick, with: .color(Theme.ink.opacity(0.35)), style: StrokeStyle(lineWidth: 1.5, lineCap: .round))
        }

        // Every block as tall as it lasts.
        let w = Self.barWidth
        for row in rows {
            let b = row.block
            let top = y(Double(b.start)), bottom = y(Double(b.end))
            let rect = CGRect(x: x - w / 2, y: top + 1, width: w, height: max(bottom - top - 2, 3))
            switch b.kind {
            case .feed:
                g.fill(Path(roundedRect: rect, cornerRadius: 3), with: .color(Theme.ink))
            case .clusterFeed:
                // A short feed every 40 minutes over a pale span.
                g.fill(Path(roundedRect: rect, cornerRadius: 3), with: .color(Theme.ink.opacity(0.15)))
                for m in stride(from: b.start, to: b.end, by: 40) {
                    let feed = CGRect(x: x - w / 2, y: y(Double(m)) + 1, width: w, height: y(15) - 2)
                    g.fill(Path(roundedRect: feed, cornerRadius: 3), with: .color(Theme.ink))
                }
            case .activity, .windDown:
                g.fill(Path(roundedRect: rect, cornerRadius: 3), with: .color(Theme.ink.opacity(0.4)))
            case .nap, .sleep:
                g.fill(Path(roundedRect: rect, cornerRadius: 3), with: .color(Theme.stone))
            }
        }

        // Now.
        g.fill(Path(roundedRect: CGRect(x: gutter + 2, y: nowY - 1, width: x - gutter + 6, height: 2), cornerRadius: 1),
               with: .color(Theme.live))
    }
}
