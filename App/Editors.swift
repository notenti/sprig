import SwiftUI

struct FeedEditor: View {
    let feed: Feed?

    @Environment(\.dismiss) private var dismiss
    @State private var start: Date
    @State private var firstSide: Side
    @State private var leftMinutes: Int
    @State private var rightMinutes: Int
    @State private var note: String
    @State private var confirmDelete = false

    init(feed: Feed?) {
        self.feed = feed
        _start = State(initialValue: feed?.start ?? Date.now.addingTimeInterval(-25 * 60))
        _firstSide = State(initialValue: feed?.firstSide ?? Tracker.shared.suggestedSide)
        _leftMinutes = State(initialValue: Int(((feed?.seconds(.left) ?? 0) / 60).rounded()))
        _rightMinutes = State(initialValue: Int(((feed?.seconds(.right) ?? 0) / 60).rounded()))
        _note = State(initialValue: feed?.note ?? "")
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DatePicker("Started", selection: $start, in: ...Date.now)
                    Picker("First side", selection: $firstSide) {
                        ForEach(Side.allCases) { Text($0.name).tag($0) }
                    }
                    .pickerStyle(.segmented)
                }

                Section {
                    MinuteStepper(side: .left, minutes: $leftMinutes)
                    MinuteStepper(side: .right, minutes: $rightMinutes)
                    LabeledContent("Total", value: Fmt.duration(Double(leftMinutes + rightMinutes) * 60))
                } header: {
                    Text("Time on each side")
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
                        .disabled(leftMinutes + rightMinutes == 0)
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

    private func save() {
        Tracker.shared.saveFeed(
            feed,
            start: start,
            firstSide: firstSide,
            left: Double(leftMinutes) * 60,
            right: Double(rightMinutes) * 60,
            note: note
        )
        dismiss()
    }
}

private struct MinuteStepper: View {
    let side: Side
    @Binding var minutes: Int

    var body: some View {
        Stepper(value: $minutes, in: 0...180) {
            HStack {
                Text(side.name)
                Spacer()
                Text("\(minutes) min")
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                    .contentTransition(.numericText())
            }
        }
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
    @State private var saved = 0

    init(diaper: Diaper?, kind: DiaperKind) {
        self.diaper = diaper
        _kind = State(initialValue: kind)
        _date = State(initialValue: diaper?.date ?? .now)
        _note = State(initialValue: diaper?.note ?? "")
        _peeAmount = State(initialValue: diaper?.peeAmount ?? .medium)
        _poopAmount = State(initialValue: diaper?.poopAmount ?? .medium)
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
                Section("Amount") {
                    if kind.hasPee { AmountPicker(title: "Pee", tint: Theme.pee, amount: $peeAmount) }
                    if kind.hasPoop { AmountPicker(title: "Poop", tint: Theme.poop, amount: $poopAmount) }
                }
                Section("Note") {
                    TextField("Optional (color, rash, …)", text: $note, axis: .vertical)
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
                                                  peeAmount: peeAmount, poopAmount: poopAmount)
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

/// Small / Medium / Large for one part of a diaper, labeled with its glyph.
private struct AmountPicker: View {
    let title: String
    let tint: Color
    @Binding var amount: DiaperAmount

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).foregroundStyle(tint).font(.allo(.subheadline, .medium))
            Picker(title, selection: $amount) {
                ForEach(DiaperAmount.allCases) { Text($0.title).tag($0) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
        }
        .padding(.vertical, 2)
    }
}
