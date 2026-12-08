import SwiftUI
import SwiftData

/// A feed or a diaper, for mixed lists.
enum LogEntry: Identifiable {
    case feed(Feed)
    case diaper(Diaper)

    var id: String {
        switch self {
        case .feed(let f): "feed-\(f.id)"
        case .diaper(let d): "diaper-\(d.id)"
        }
    }

    var date: Date {
        switch self {
        case .feed(let f): f.start
        case .diaper(let d): d.date
        }
    }

    var editTarget: EditTarget? {
        switch self {
        case .feed(let f): f.isActive ? nil : .feed(f)
        case .diaper(let d): .diaper(d)
        }
    }

    @MainActor func delete() {
        switch self {
        case .feed(let f): Tracker.shared.delete(f)
        case .diaper(let d): Tracker.shared.delete(d)
        }
    }

    static func merge(feeds: [Feed], diapers: [Diaper]) -> [LogEntry] {
        (feeds.map(LogEntry.feed) + diapers.map(LogEntry.diaper)).sorted { $0.date > $1.date }
    }
}

enum EditTarget: Identifiable {
    case feed(Feed)
    case diaper(Diaper)
    case newFeed
    case newDiaper(DiaperKind)

    var id: String {
        switch self {
        case .feed(let f): "feed-\(f.id)"
        case .diaper(let d): "diaper-\(d.id)"
        case .newFeed: "new-feed"
        case .newDiaper(let k): "new-diaper-\(k.rawValue)"
        }
    }
}

struct EntryRow: View {
    let entry: LogEntry

    var body: some View {
        HStack(spacing: 14) {
            icon
                .frame(width: 40, height: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.body.weight(.medium))
                if let detail { Text(detail).font(.subheadline).foregroundStyle(.secondary) }
            }
            Spacer()
            Text(entry.date, format: .dateTime.hour().minute())
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .monospacedDigit()
        }
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var icon: some View {
        switch entry {
        case .feed(let feed):
            ZStack {
                Circle().fill(Theme.color(feed.firstSide ?? .left).gradient)
                Text(feed.firstSide?.letter ?? "•")
                    .font(.system(.headline, design: .rounded, weight: .bold))
                    .foregroundStyle(.white)
            }
        case .diaper(let diaper):
            ZStack {
                Circle().fill(Color(.tertiarySystemFill))
                Text(diaper.kind.emoji).font(diaper.kind == .both ? .caption : .title3)
            }
        }
    }

    private var title: String {
        switch entry {
        case .feed(let f): f.isActive ? "Nursing now" : "Nursing · \(Fmt.duration(f.totalSeconds()))"
        case .diaper(let d): d.kind.title
        }
    }

    private var detail: String? {
        switch entry {
        case .feed(let f):
            let first = f.firstSide ?? .left
            let sides = [first, first.other].filter { f.seconds($0) > 0 }
            var text = sides.map { "\($0.letter) \(Fmt.duration(f.seconds($0)))" }.joined(separator: " · ")
            if !f.note.isEmpty { text += " — \(f.note)" }
            return text
        case .diaper(let d):
            return d.note.isEmpty ? nil : d.note
        }
    }
}

/// Short-lived confirmation with an undo action.
struct Toast: Identifiable, Equatable {
    let id = UUID()
    let message: String
    let undo: (@MainActor () -> Void)?

    static func == (a: Toast, b: Toast) -> Bool { a.id == b.id }
}

struct ToastView: View {
    @Binding var toast: Toast?

    var body: some View {
        if let toast {
            HStack(spacing: 16) {
                Text(toast.message).font(.subheadline.weight(.medium))
                if let undo = toast.undo {
                    Button("Undo") {
                        undo()
                        self.toast = nil
                    }
                    .font(.subheadline.weight(.semibold))
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
            .glassEffect(.regular, in: .capsule)
            .padding(.bottom, 12)
            .transition(.move(edge: .bottom).combined(with: .opacity))
            .task(id: toast.id) {
                try? await Task.sleep(for: .seconds(4))
                withAnimation { self.toast = nil }
            }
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
        }
    }
}

/// Grouped card surface used across screens.
struct CardBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(16)
            .background(Color(.secondarySystemGroupedBackground), in: .rect(cornerRadius: 22))
    }
}

extension View {
    func card() -> some View { modifier(CardBackground()) }
}
