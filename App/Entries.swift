import SwiftUI
import SwiftData

/// A feed, a diaper or another event, for mixed lists.
enum LogEntry: Identifiable {
    case feed(Feed)
    case diaper(Diaper)
    case event(Event)

    var id: String {
        switch self {
        case .feed(let f): "feed-\(f.id)"
        case .diaper(let d): "diaper-\(d.id)"
        case .event(let e): "event-\(e.id)"
        }
    }

    var date: Date {
        switch self {
        case .feed(let f): f.start
        case .diaper(let d): d.date
        case .event(let e): e.date
        }
    }

    var editTarget: EditTarget? {
        switch self {
        case .feed(let f): f.isActive ? nil : .feed(f)
        case .diaper(let d): .diaper(d)
        case .event(let e): .event(e)
        }
    }

    @MainActor func delete() {
        switch self {
        case .feed(let f): Tracker.shared.delete(f)
        case .diaper(let d): Tracker.shared.delete(d)
        case .event(let e): Tracker.shared.delete(e)
        }
    }

    static func merge(feeds: [Feed], diapers: [Diaper], events: [Event] = []) -> [LogEntry] {
        (feeds.map(LogEntry.feed) + diapers.map(LogEntry.diaper) + events.map(LogEntry.event))
            .sorted { $0.date > $1.date }
    }
}

enum EditTarget: Identifiable {
    case feed(Feed)
    case diaper(Diaper)
    case newFeed
    case newDiaper(DiaperKind)
    case event(Event)
    case newEvent(EventKind, BottleContents? = nil)

    var id: String {
        switch self {
        case .feed(let f): "feed-\(f.id)"
        case .diaper(let d): "diaper-\(d.id)"
        case .newFeed: "new-feed"
        case .newDiaper(let k): "new-diaper-\(k.rawValue)"
        case .event(let e): "event-\(e.id)"
        case .newEvent(let k, let c): "new-\(k.rawValue)-\(c?.rawValue ?? "")"
        }
    }
}

struct EntryRow: View {
    let entry: LogEntry

    var body: some View {
        HStack(spacing: 14) {
            EntryIcon(entry: entry)
                .font(.allo(.body, .semibold))
                .frame(width: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(entry.title)
                if let detail = entry.detail { Text(detail).font(.allo(.subheadline)).foregroundStyle(.secondary) }
            }
            Spacer()
            Text(entry.date, format: .dateTime.hour().minute())
                .font(.allo(.subheadline))
                .foregroundStyle(.secondary)
                .monospacedDigit()
        }
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

/// An entry's glyph: a side letter for nursing, drops and dots for diapers, the kind's symbol otherwise.
struct EntryIcon: View {
    let entry: LogEntry

    var body: some View {
        switch entry {
        case .feed(let feed):
            if feed.isActive {
                Image(systemName: "circle.fill").font(.allo(size: 9)).foregroundStyle(Theme.live)
            } else {
                Cups(feed: feed, size: 15)
            }
        case .diaper(let diaper):
            DiaperGlyph(kind: diaper.kind).font(.allo(.footnote))
        case .event(let event):
            Image(systemName: event.kind.glyph)
                .font(.allo(.subheadline))
                .foregroundStyle(event.isFever ? Theme.live : Theme.color(event.kind))
        }
    }
}

extension LogEntry {
    var title: String {
        switch self {
        case .feed(let f): f.isActive ? "Nursing · \(Fmt.duration(f.totalSeconds()))" : "Nursing, \(Fmt.duration(f.totalSeconds()))"
        case .diaper(let d): d.kind.title
        case .event(let e): e.title
        }
    }

    var detail: String? {
        switch self {
        case .feed(let f):
            let first = f.firstSide ?? .left
            let sides = [first, first.other].filter { f.seconds($0) > 0 }
            var text = sides.map { "\($0.name) \(Fmt.duration(f.seconds($0)))" }.joined(separator: " · ")
            if !f.note.isEmpty { text += " — \(f.note)" }
            return text
        case .diaper(let d):
            var parts: [String] = []
            if let a = d.peeAmount, d.pee { parts.append(d.poop ? "\(a.title) pee" : a.title) }
            if let a = d.poopAmount, d.poop { parts.append(d.pee ? "\(a.title.lowercased()) poop" : a.title) }
            if d.poop {
                let looks = [d.poopColor?.title, d.poopConsistency?.title].compactMap { $0?.lowercased() }
                if !looks.isEmpty {
                    let text = looks.joined(separator: ", ")
                    parts.append(parts.isEmpty ? text.prefix(1).uppercased() + text.dropFirst() : text)
                }
            }
            var text = parts.joined(separator: ", ")
            if !d.note.isEmpty { text += text.isEmpty ? d.note : " — \(d.note)" }
            return text.isEmpty ? nil : text
        case .event(let e):
            return e.detail
        }
    }
}

struct EditorSheet: View {
    let target: EditTarget

    var body: some View {
        switch target {
        case .feed(let f): FeedEditor(feed: f)
        case .newFeed: FeedEditor(feed: nil)
        case .diaper(let d): DiaperEditor(diaper: d, kind: d.kind)
        case .newDiaper(let k): DiaperEditor(diaper: nil, kind: k)
        case .event(let e):
            EventEditor(event: e, draft: {
                var draft = EventDraft(e)
                // A timed bottle has no amount until it's finished: start from the last bottle's.
                if e.kind == .bottle, e.isRunning {
                    draft.amountML = Tracker.shared.lastEvent(.bottle)?.amountML
                        ?? (Units.usesMetric ? 60 : Units.ml(fromOunces: 2))
                }
                return draft
            }())
        case .newEvent(let k, let contents):
            EventEditor(event: nil, draft: {
                var draft = EventDraft(kind: k, after: Tracker.shared.lastEvent(k))
                if let contents { draft.contents = contents }
                return draft
            }())
        }
    }
}
