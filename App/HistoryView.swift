import SwiftUI
import SwiftData
import UniformTypeIdentifiers

struct HistoryView: View {
    enum Filter: String, CaseIterable, Identifiable {
        case all = "All", feeds = "Feeds", diapers = "Diapers", pumping = "Pumping", health = "Health", care = "Care"
        var id: String { rawValue }
    }

    @Query(sort: \Feed.start, order: .reverse) private var feeds: [Feed]
    @Query(sort: \Diaper.date, order: .reverse) private var diapers: [Diaper]
    @Query(sort: \Event.date, order: .reverse) private var events: [Event]
    @State private var filter: Filter = .all
    @State private var editing: EditTarget?

    private var sections: [(day: Date, entries: [LogEntry])] {
        let cal = Calendar.current
        let entries = LogEntry.merge(
            feeds: [.all, .feeds].contains(filter) ? feeds : [],
            diapers: [.all, .diapers].contains(filter) ? diapers : [],
            events: events.filter { e in
                switch filter {
                case .all: true
                case .feeds: e.kind == .bottle
                case .diapers: false
                case .pumping: e.kind == .pump
                case .health: [.medicine, .temperature, .growth].contains(e.kind)
                case .care: [.tummyTime, .bath].contains(e.kind)
                }
            }
        )
        let grouped = Dictionary(grouping: entries) { cal.startOfDay(for: $0.date) }
        return grouped.keys.sorted(by: >).map { ($0, grouped[$0]!) }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(sections, id: \.day) { section in
                    Section {
                        ForEach(section.entries) { entry in
                            Button {
                                editing = entry.editTarget
                            } label: {
                                EntryRow(entry: entry)
                            }
                            .buttonStyle(.plain)
                            .listRowBackground(Theme.paper)
                            .listRowInsets(EdgeInsets(top: 10, leading: 20, bottom: 10, trailing: 20))
                            .alignmentGuide(.listRowSeparatorLeading) { _ in 42 }
                            .swipeActions {
                                Button("Delete", systemImage: "trash", role: .destructive) {
                                    withAnimation { entry.delete() }
                                }
                            }
                        }
                    } header: {
                        NavigationLink {
                            DayTimelineView(day: section.day)
                        } label: {
                            DayHeader(day: section.day, entries: section.entries)
                        }
                        .buttonStyle(.plain)
                        .accessibilityHint("Opens the day's timeline")
                    }
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .background(Theme.paper)
            .overlay {
                if sections.isEmpty {
                    ContentUnavailableView {
                        Label {
                            Text("Nothing Logged Yet")
                        } icon: {
                            SprigMark().frame(width: 64, height: 64)
                        }
                    } description: {
                        Text("Everything you log shows up here.")
                    }
                }
            }
            .navigationTitle("History")
            .toolbar {
                SidebarButton()
                ToolbarItem(placement: .topBarTrailing) {
                    Picker("Show", selection: $filter) {
                        ForEach(Filter.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .pickerStyle(.menu)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        ShareLink(
                            item: CSVExport(
                                feeds: feeds.filter { !$0.isActive }.map { $0.record() },
                                notes: Dictionary(uniqueKeysWithValues: feeds.map { ($0.id, $0.note) }),
                                diapers: diapers.map(\.record),
                                diaperNotes: Dictionary(uniqueKeysWithValues: diapers.map { ($0.id, $0.note) }),
                                events: events.map(EventRecord.init)
                            ),
                            preview: SharePreview("Sprig export", image: Image(systemName: "tablecells"))
                        ) {
                            Label("Export CSV", systemImage: "square.and.arrow.up")
                        }
                        ShareLink(
                            item: JSONExport(feeds: feeds, diapers: diapers, events: events),
                            preview: SharePreview("Sprig export", image: Image(systemName: "doc.text"))
                        ) {
                            Label("Export for the new app", systemImage: "square.and.arrow.up.on.square")
                        }
                        #if DEBUG
                        Button("Load Sample Data", systemImage: "wand.and.stars") {
                            SampleData.load(into: Tracker.shared.context)
                        }
                        #endif
                    } label: {
                        Label("More", systemImage: "ellipsis")
                    }
                }
            }
            .sheet(item: $editing) { EditorSheet(target: $0) }
        }
    }
}

private struct DayHeader: View {
    let day: Date
    let entries: [LogEntry]

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(Theme.display(.headline)).foregroundStyle(Theme.ink)
            Spacer()
            DaySummaryText(feeds: counts.feeds, pee: counts.pee, poop: counts.poop)
                .font(.allo(.footnote))
                .foregroundStyle(.secondary)
            Image(systemName: "chevron.right")
                .font(.allo(.caption, .semibold))
                .foregroundStyle(.tertiary)
        }
        .contentShape(.rect)
        .textCase(nil)
        .padding(.top, 8)
    }

    private var title: String {
        let cal = Calendar.current
        if cal.isDateInToday(day) { return "Today" }
        if cal.isDateInYesterday(day) { return "Yesterday" }
        return day.formatted(.dateTime.weekday(.wide).month().day())
    }

    private var counts: (feeds: Int, pee: Int, poop: Int) {
        var feeds = 0, pee = 0, poop = 0
        for entry in entries {
            switch entry {
            case .feed: feeds += 1
            case .diaper(let d):
                if d.pee { pee += 1 }
                if d.poop { poop += 1 }
            case .event(let e):
                if e.kind == .bottle && !e.isRunning { feeds += 1 }
            }
        }
        return (feeds, pee, poop)
    }
}

/// All data as a CSV file, built only when the user actually shares it.
struct CSVExport: Transferable {
    let feeds: [FeedRecord]
    let notes: [UUID: String]
    let diapers: [DiaperRecord]
    let diaperNotes: [UUID: String]
    var events: [EventRecord] = []

    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: .commaSeparatedText) { export in
            Data(export.csv.utf8)
        }
        .suggestedFileName("sprig-export.csv")
    }

    var csv: String {
        let iso = ISO8601DateFormatter()
        iso.timeZone = .current
        func esc(_ s: String) -> String { "\"\(s.replacingOccurrences(of: "\"", with: "\"\""))\"" }
        // Event columns come last so older imports of the first nine columns keep working.
        var rows = ["type,start,end,left_minutes,right_minutes,first_side,pee,poop,note,"
                    + "amount_ml,left_ml,right_ml,contents,medicine,dose,temperature_c,method,weight_kg,length_cm,head_cm,"
                    + "poop_color,poop_consistency"]
        func n(_ v: Double?) -> String { v.map { String(format: "%.2f", $0) } ?? "" }
        for f in feeds {
            rows.append([
                "feed", iso.string(from: f.start), iso.string(from: f.end),
                String(format: "%.1f", f.seconds(.left) / 60), String(format: "%.1f", f.seconds(.right) / 60),
                f.firstSide?.rawValue ?? "", "", "", esc(notes[f.id] ?? ""),
            ].joined(separator: ","))
        }
        for d in diapers {
            rows.append([
                "diaper", iso.string(from: d.date), "", "", "", "",
                d.pee ? "1" : "0", d.poop ? "1" : "0", esc(diaperNotes[d.id] ?? ""),
                "", "", "", "", "", "", "", "", "", "", "", d.poopColor, d.poopConsistency,
            ].joined(separator: ","))
        }
        for e in events {
            let end = e.durationSeconds.map { iso.string(from: e.date.addingTimeInterval($0)) } ?? ""
            rows.append([
                e.kind, iso.string(from: e.date), end, "", "", "", "", "", esc(e.note),
                n(e.amountML), n(e.leftML), n(e.rightML), e.contents, esc(e.name), esc(e.dose),
                n(e.temperatureC), e.method, n(e.weightKG), n(e.lengthCM), n(e.headCM),
            ].joined(separator: ","))
        }
        return rows.joined(separator: "\n")
    }
}

/// A plain copy of an event for export, so the file can be built off the main actor.
struct EventRecord: Sendable {
    var kind, note, contents, name, dose, method: String
    var date: Date
    var amountML, leftML, rightML, durationSeconds, temperatureC, weightKG, lengthCM, headCM: Double?

    init(_ e: Event) {
        kind = e.kindRaw; note = e.note; contents = e.contentsRaw ?? ""; name = e.name; dose = e.dose
        method = e.methodRaw ?? ""; date = e.date
        amountML = e.amountML; leftML = e.leftML; rightML = e.rightML; durationSeconds = e.durationSeconds
        temperatureC = e.temperatureC; weightKG = e.weightKG; lengthCM = e.lengthCM; headCM = e.headCM
    }
}
