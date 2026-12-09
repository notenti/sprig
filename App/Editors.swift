import SwiftUI

/// Add or edit a finished nursing feed as clock times: started, switched sides, ended.
/// Each side's time is the span between them, so the sides always add up to the feed.
struct FeedEditor: View {
    let feed: Feed?

    @Environment(\.dismiss) private var dismiss
    @State private var start: Date
    @State private var firstSide: Side
    @State private var firstSeconds: TimeInterval
    @State private var secondSeconds: TimeInterval
    @State private var bothSides: Bool
    @State private var note: String
    @State private var timesEdited = false
    @State private var confirmDelete = false

    init(feed: Feed?) {
        self.feed = feed
        let first = feed?.firstSide ?? Tracker.shared.suggestedSide
        _firstSide = State(initialValue: first)
        _note = State(initialValue: feed?.note ?? "")
        if let feed {
            let a = feed.seconds(first), b = feed.seconds(first.other)
            _start = State(initialValue: feed.start)
            _firstSeconds = State(initialValue: a)
            _secondSeconds = State(initialValue: b)
            _bothSides = State(initialValue: b > 0)
        } else {
            // Logged afterwards: it ended now, about a typical feed ago, split between the sides.
            let now = Self.wholeMinute(.now)
            _start = State(initialValue: now.addingTimeInterval(-24 * 60))
            _firstSeconds = State(initialValue: 12 * 60)
            _secondSeconds = State(initialValue: 12 * 60)
            _bothSides = State(initialValue: true)
        }
    }

    private var switched: Date { start.addingTimeInterval(firstSeconds) }
    private var ended: Date { switched.addingTimeInterval(bothSides ? secondSeconds : 0) }
    private var total: TimeInterval { firstSeconds + (bothSides ? secondSeconds : 0) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DatePicker("Started", selection: startBinding, in: ...Date.now)
                    Picker("First side", selection: $firstSide) {
                        ForEach(Side.allCases) { Text($0.name).tag($0) }
                    }
                    .pickerStyle(.segmented)
                }

                Section {
                    if bothSides {
                        timeRow("Switched to \(firstSide.other.name)", side: firstSide, seconds: firstSeconds,
                                selection: switchedBinding, from: start)
                        timeRow("Ended", side: firstSide.other, seconds: secondSeconds,
                                selection: endedBinding, from: switched)
                        Button("One side only", systemImage: "minus.circle") {
                            // Keep the feed's start and end; the first side gets all of it.
                            firstSeconds += secondSeconds
                            secondSeconds = 0
                            bothSides = false
                            timesEdited = true
                        }
                    } else {
                        timeRow("Ended", side: firstSide, seconds: firstSeconds,
                                selection: endedBinding, from: start)
                        Button("Add switch to \(firstSide.other.name)", systemImage: "arrow.left.arrow.right") {
                            addSwitch()
                        }
                    }
                } footer: {
                    Text("\(Fmt.duration(total)) in all")
                }

                Section("Note") {
                    TextField("Optional", text: $note, axis: .vertical)
                }

                if feed != nil {
                    Section {
                        Button("Delete Feed", role: .destructive) { confirmDelete = true }
                    }
                }
            }
            .navigationTitle(feed == nil ? "Add Feed" : "Edit Feed")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", systemImage: "xmark") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", systemImage: "checkmark") { save() }
                        .disabled(total < 60)
                }
            }
            .confirmationDialog("Delete this feed?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete Feed", role: .destructive) {
                    if let feed { Tracker.shared.delete(feed) }
                    dismiss()
                }
            }
        }
        .presentationDetents([.large])
    }

    /// A clock time with the side it closes and that side's length beneath, in the side's color.
    private func timeRow(_ title: String, side: Side, seconds: TimeInterval,
                         selection: Binding<Date>, from earliest: Date) -> some View {
        DatePicker(selection: selection, in: earliest...max(earliest, .now), displayedComponents: .hourAndMinute) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                Text("\(side.name) \(Fmt.duration(seconds))")
                    .font(.allo(.footnote))
                    .monospacedDigit()
                    .foregroundStyle(Theme.color(side))
            }
        }
    }

    // MARK: Times to lengths

    /// Moving the start keeps the later times where they were, unless that would leave the first
    /// side empty or the feed over 6 hours (say, moved to another day); then the lengths move with it.
    private var startBinding: Binding<Date> {
        Binding {
            start
        } set: { picked in
            let new = Self.wholeMinute(picked)
            let keepSwitch = Self.wholeMinute(switched), keepEnd = Self.wholeMinute(ended)
            start = new
            timesEdited = true
            let first = keepSwitch.timeIntervalSince(new)
            if first >= 60, keepEnd.timeIntervalSince(new) <= 6 * 3600 {
                firstSeconds = first
                if bothSides { secondSeconds = keepEnd.timeIntervalSince(keepSwitch) }
            }
        }
    }

    /// Moving the switch keeps the end where it was.
    private var switchedBinding: Binding<Date> {
        Binding {
            switched
        } set: { new in
            let keepEnd = Self.wholeMinute(ended)
            snapStart()
            firstSeconds = max(0, Self.wholeMinute(new).timeIntervalSince(start))
            secondSeconds = max(0, keepEnd.timeIntervalSince(switched))
            timesEdited = true
        }
    }

    private var endedBinding: Binding<Date> {
        Binding {
            ended
        } set: { picked in
            snapStart()
            let new = Self.wholeMinute(picked)
            if bothSides {
                secondSeconds = max(0, new.timeIntervalSince(switched))
            } else {
                firstSeconds = max(0, new.timeIntervalSince(start))
            }
            timesEdited = true
        }
    }

    /// The pickers set whole minutes, so an edit snaps every time to the minute: otherwise
    /// 10:21:40 to 10:31 would read as 9m. Untouched feeds keep their exact seconds.
    private func snapStart() {
        let keepSwitch = Self.wholeMinute(switched)
        start = Self.wholeMinute(start)
        firstSeconds = max(0, keepSwitch.timeIntervalSince(start))
        secondSeconds = (secondSeconds / 60).rounded() * 60
    }

    static func wholeMinute(_ date: Date) -> Date {
        Date(timeIntervalSinceReferenceDate: (date.timeIntervalSinceReferenceDate / 60).rounded(.down) * 60)
    }

    /// Splits a one-sided feed at its middle minute.
    private func addSwitch() {
        let half = ((firstSeconds / 2) / 60).rounded() * 60
        secondSeconds = firstSeconds - half
        firstSeconds = half
        bothSides = true
        timesEdited = true
    }

    private func save() {
        // Only the note changed: leave the recorded sides (with any pauses or extra switches) alone.
        if let feed, !timesEdited, firstSide == feed.firstSide {
            Tracker.shared.updateNote(feed, note: note)
        } else {
            Tracker.shared.saveFeed(
                feed,
                start: start,
                firstSide: firstSide,
                left: firstSide == .left ? firstSeconds : (bothSides ? secondSeconds : 0),
                right: firstSide == .right ? firstSeconds : (bothSides ? secondSeconds : 0),
                note: note
            )
        }
        dismiss()
    }
}

struct DiaperEditor: View {
    let diaper: Diaper?

    @Environment(\.dismiss) private var dismiss
    @State private var kind: DiaperKind
    @State private var date: Date
    @State private var note: String
    @State private var peeAmount: DiaperAmount
    @State private var poopAmount: DiaperAmount
    @State private var poopColor: PoopColor?
    @State private var poopConsistency: PoopConsistency?
    @State private var saved = 0

    init(diaper: Diaper?, kind: DiaperKind) {
        self.diaper = diaper
        _kind = State(initialValue: kind)
        _date = State(initialValue: diaper?.date ?? .now)
        _note = State(initialValue: diaper?.note ?? "")
        _peeAmount = State(initialValue: diaper?.peeAmount ?? .medium)
        _poopAmount = State(initialValue: diaper?.poopAmount ?? .medium)
        _poopColor = State(initialValue: diaper?.poopColor)
        _poopConsistency = State(initialValue: diaper?.poopConsistency)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Type", selection: $kind) {
                        ForEach(DiaperKind.allCases) { Text($0.shortTitle).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    DatePicker("Time", selection: $date, in: ...Date.now)
                }
                if kind.hasPee {
                    Section("Pee") {
                        AmountPicker(title: "Amount", amount: $peeAmount)
                    }
                }
                if kind.hasPoop {
                    Section {
                        AmountPicker(title: "Amount", amount: $poopAmount)
                        PoopColorPicker(color: $poopColor)
                        Picker("Consistency", selection: $poopConsistency) {
                            Text("Not set").tag(PoopConsistency?.none)
                            ForEach(PoopConsistency.allCases) { Text($0.title).tag(Optional($0)) }
                        }
                        .pickerStyle(.menu)
                    } header: {
                        Text("Poop")
                    } footer: {
                        if poopColor?.isWarning == true {
                            Text("Red, white or pale poop is worth a call to your pediatrician. So is black poop after the first few days.")
                        }
                    }
                }
                Section("Note") {
                    TextField("Optional (rash, …)", text: $note, axis: .vertical)
                }
                if let diaper {
                    Section {
                        Button("Delete Diaper", role: .destructive) {
                            Tracker.shared.delete(diaper)
                            dismiss()
                        }
                    }
                }
            }
            .navigationTitle(diaper == nil ? "Add Diaper" : "Edit Diaper")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", systemImage: "xmark") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", systemImage: "checkmark") {
                        Tracker.shared.saveDiaper(diaper, kind: kind, date: date, note: note,
                                                  peeAmount: peeAmount, poopAmount: poopAmount,
                                                  poopColor: poopColor, poopConsistency: poopConsistency)
                        saved += 1
                        dismiss()
                    }
                }
            }
        }
        .presentationDetents([.large])
        .sensoryFeedback(.success, trigger: saved)
    }
}

/// Small / Medium / Large for one part of a diaper.
private struct AmountPicker: View {
    let title: String
    @Binding var amount: DiaperAmount

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.allo(.subheadline, .medium))
            Picker(title, selection: $amount) {
                ForEach(DiaperAmount.allCases) { Text($0.title).tag($0) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
        }
        .padding(.vertical, 2)
    }
}

/// A row of swatches; tapping the chosen one again clears it.
private struct PoopColorPicker: View {
    @Binding var color: PoopColor?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("Color").font(.allo(.subheadline, .medium))
                Spacer()
                Text(color?.title ?? "Not set").font(.allo(.subheadline)).foregroundStyle(.secondary)
            }
            HStack(spacing: 0) {
                ForEach(PoopColor.allCases) { c in
                    Button {
                        color = color == c ? nil : c
                    } label: {
                        Circle()
                            .fill(c.swatch)
                            .overlay(Circle().strokeBorder(Theme.ink.opacity(0.15), lineWidth: 1))
                            .overlay {
                                if color == c {
                                    Image(systemName: "checkmark")
                                        .font(.system(size: 12, weight: .bold))
                                        .foregroundStyle(c.isLight ? Color.black : Color.white)
                                }
                            }
                            .frame(width: 30, height: 30)
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(c.title)
                    .accessibilityAddTraits(color == c ? .isSelected : [])
                }
            }
        }
        .padding(.top, 2)
    }
}

extension PoopColor {
    /// The real-world color, the same in light and dark mode.
    var swatch: Color {
        switch self {
        case .yellow: Color(red: 0.85, green: 0.66, blue: 0.17)
        case .green: Color(red: 0.45, green: 0.53, blue: 0.22)
        case .brown: Color(red: 0.48, green: 0.32, blue: 0.19)
        case .black: Color(red: 0.13, green: 0.11, blue: 0.10)
        case .red: Color(red: 0.70, green: 0.25, blue: 0.18)
        case .white: Color(red: 0.93, green: 0.90, blue: 0.84)
        }
    }
    var isLight: Bool { self == .yellow || self == .white }
}
