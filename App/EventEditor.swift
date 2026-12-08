import SwiftUI
import SwiftData

/// Add or edit a bottle, pumping, medicine, temperature, growth, tummy time or bath entry.
/// Typed numbers are kept as text in the display units and converted to metric on save.
struct EventEditor: View {
    let event: Event?

    @Environment(\.dismiss) private var dismiss
    @State private var draft: EventDraft
    @State private var temperature: String
    @State private var weight: String      // kg, or whole pounds
    @State private var weightOunces: String // US only
    @State private var length: String
    @State private var head: String
    @State private var confirmDelete = false
    @State private var saved = 0
    @FocusState private var firstFieldFocused: Bool

    @Query(filter: #Predicate<Event> { $0.kindRaw == "medicine" }, sort: \Event.date, order: .reverse)
    private var medicines: [Event]

    private let metric = Units.usesMetric

    init(event: Event?, draft: EventDraft) {
        self.event = event
        _draft = State(initialValue: draft)
        let metric = Units.usesMetric
        _temperature = State(initialValue: draft.temperatureC.map { Self.text(metric ? $0 : Units.fahrenheit(fromC: $0)) } ?? "")
        if let kg = draft.weightKG {
            if metric {
                _weight = State(initialValue: Self.text(kg))
                _weightOunces = State(initialValue: "")
            } else {
                let oz = Units.pounds(fromKG: kg) * 16
                _weight = State(initialValue: String(Int(oz / 16)))
                _weightOunces = State(initialValue: Self.text(oz.truncatingRemainder(dividingBy: 16)))
            }
        } else {
            _weight = State(initialValue: "")
            _weightOunces = State(initialValue: "")
        }
        _length = State(initialValue: draft.lengthCM.map { Self.text(metric ? $0 : Units.inches(fromCM: $0)) } ?? "")
        _head = State(initialValue: draft.headCM.map { Self.text(metric ? $0 : Units.inches(fromCM: $0)) } ?? "")
    }

    private var kind: EventKind { draft.kind }

    /// A timed bottle being finished: the sheet opened from its Done button.
    private var isFinishingBottle: Bool { kind == .bottle && event?.isRunning == true }

    private var startedLabel: Bool {
        [.pump, .tummyTime].contains(kind) || (kind == .bottle && draft.durationMinutes > 0)
    }

    /// Time the bottle as it happens instead: the amount is set when it's done.
    private var startBottleButton: some View {
        Button {
            Tracker.shared.startBottle(draft.contents)
            saved += 1
            dismiss()
        } label: {
            Label("Start Bottle Timer", systemImage: "timer")
                .frame(maxWidth: .infinity)
        }
        .buttonStyle(.tinted(Theme.bottle))
        .padding(.top, 12)
        .accessibilityHint("Starts timing now. Set the amount when it's done.")
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if kind == .bottle {
                        Picker("Contents", selection: $draft.contents) {
                            ForEach(BottleContents.allCases) { Text($0.title).tag($0) }
                        }
                        .pickerStyle(.segmented)
                    }
                    DatePicker(startedLabel ? "Started" : "Time", selection: $draft.date, in: ...Date.now)
                } footer: {
                    if kind == .bottle && event == nil {
                        startBottleButton
                    }
                }

                fields

                Section("Note") {
                    TextField("Optional", text: $draft.note, axis: .vertical)
                }

                if event != nil {
                    Section {
                        Button("Delete \(kind.title)", role: .destructive) { confirmDelete = true }
                    }
                }
            }
            .navigationTitle(event == nil ? "Add \(kind.title)" : isFinishingBottle ? "Finish Bottle" : "Edit \(kind.title)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", systemImage: "xmark") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", systemImage: "checkmark") {
                        Tracker.shared.saveEvent(event, from: resolved)
                        saved += 1
                        dismiss()
                    }
                    .disabled(!resolved.canSave)
                }
            }
            .confirmationDialog("Delete this entry?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete \(kind.title)", role: .destructive) {
                    if let event { Tracker.shared.delete(event) }
                    dismiss()
                }
            }
        }
        .presentationDetents([.large])
        .sensoryFeedback(.success, trigger: saved)
        .task {
            // Typed values need the keyboard right away; a repeat medicine is already filled in.
            if event == nil, [.temperature, .growth].contains(kind) || (kind == .medicine && draft.name.isEmpty) {
                firstFieldFocused = true
            }
        }
    }

    // MARK: Per-kind fields

    @ViewBuilder private var fields: some View {
        switch kind {
        case .bottle:
            Section {
                VolumeStepper(title: "Fed", ml: $draft.amountML)
                Stepper(value: $draft.durationMinutes, in: 0...90) {
                    LabeledContent("Duration", value: draft.durationMinutes == 0 ? "Not timed" : Fmt.duration(draft.durationSeconds))
                }
            } header: {
                Text("Amount")
            } footer: {
                if isFinishingBottle { Text("The timer is running. Saving stops it at this length.") }
            }
        case .pump:
            Section {
                VolumeStepper(title: "Left", ml: $draft.leftML)
                VolumeStepper(title: "Right", ml: $draft.rightML)
                LabeledContent("Total", value: Units.volume(draft.leftML + draft.rightML))
                Stepper(value: $draft.durationMinutes, in: 0...90) {
                    LabeledContent("Duration", value: Fmt.duration(draft.durationSeconds))
                }
            } header: {
                Text("Amount")
            }
        case .medicine:
            Section {
                TextField("Name", text: $draft.name)
                    .textInputAutocapitalization(.words)
                    .focused($firstFieldFocused)
                TextField("Dose (e.g. 2.5 mL)", text: $draft.dose)
            } footer: {
                if !recentMedicines.isEmpty {
                    recentMedicineButtons
                }
            }
        case .temperature:
            Section {
                NumberField(title: "Reading", unit: Units.temperatureUnit, text: $temperature, focus: $firstFieldFocused)
                Picker("Taken", selection: $draft.method) {
                    ForEach(TemperatureMethod.allCases) { Text($0.title).tag($0) }
                }
            } footer: {
                if resolved.isFeverDraft {
                    Label("Fever: \(Units.temperature(38)) or higher", systemImage: "exclamationmark.circle")
                        .foregroundStyle(Theme.live)
                }
            }
        case .growth:
            Section {
                if metric {
                    NumberField(title: "Weight", unit: "kg", text: $weight, focus: $firstFieldFocused)
                } else {
                    HStack {
                        NumberField(title: "Weight", unit: "lb", text: $weight, focus: $firstFieldFocused)
                        NumberField(title: "", unit: "oz", text: $weightOunces)
                            .frame(maxWidth: 110)
                    }
                }
                NumberField(title: "Length", unit: Units.lengthUnit, text: $length)
                NumberField(title: "Head", unit: Units.lengthUnit, text: $head)
            } footer: {
                Text("Fill in whatever was measured.")
            }
        case .tummyTime:
            Section {
                Stepper(value: $draft.durationMinutes, in: 1...120) {
                    LabeledContent("Duration", value: Fmt.duration(draft.durationSeconds))
                }
            } footer: {
                if event?.isRunning == true { Text("The timer is running. Saving stops it at this length.") }
            }
        case .bath:
            EmptyView()
        }
    }

    /// Medicines given before, newest first, one entry per name.
    private var recentMedicines: [Event] {
        var seen = Set<String>()
        return medicines.filter { seen.insert($0.name.lowercased()).inserted && !$0.name.isEmpty }.prefix(5).map { $0 }
    }

    private var recentMedicineButtons: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(recentMedicines) { med in
                    Button {
                        draft.name = med.name
                        draft.dose = med.dose
                    } label: {
                        Text(med.dose.isEmpty ? med.name : "\(med.name) · \(med.dose)")
                            .font(.allo(.footnote, .medium))
                    }
                    .buttonStyle(LineButtonStyle(tints: [Theme.moss]))
                }
            }
            .padding(.top, 6)
        }
    }

    // MARK: Text to metric

    private var resolved: EventDraft {
        var d = draft
        d.temperatureC = Self.number(temperature).map { metric ? $0 : Units.celsius(fromF: $0) }
        if metric {
            d.weightKG = Self.number(weight)
        } else {
            let lb = Self.number(weight), oz = Self.number(weightOunces)
            d.weightKG = (lb == nil && oz == nil) ? nil : Units.kg(fromPounds: (lb ?? 0) + (oz ?? 0) / 16)
        }
        d.lengthCM = Self.number(length).map { metric ? $0 : Units.cm(fromInches: $0) }
        d.headCM = Self.number(head).map { metric ? $0 : Units.cm(fromInches: $0) }
        return d
    }

    static func number(_ text: String) -> Double? {
        Double(text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: "."))
            .flatMap { $0 > 0 ? $0 : nil }
    }

    static func text(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(0...2)).grouping(.never).locale(Locale(identifier: "en_US_POSIX")))
    }
}

private extension EventDraft {
    var isFeverDraft: Bool { (temperatureC ?? 0) >= 38 }
}

/// A decimal field with its unit after it.
private struct NumberField: View {
    let title: String
    let unit: String
    @Binding var text: String
    var focus: FocusState<Bool>.Binding?

    var body: some View {
        HStack {
            if !title.isEmpty { Text(title) }
            if let focus {
                field.focused(focus)
            } else {
                field
            }
            Text(unit).foregroundStyle(.secondary)
        }
    }

    private var field: some View {
        TextField("0", text: $text)
            .keyboardType(.decimalPad)
            .multilineTextAlignment(.trailing)
            .monospacedDigit()
    }
}

/// Steps a volume by 10 mL or half an ounce, showing it in the chosen units.
private struct VolumeStepper: View {
    let title: String
    @Binding var ml: Double

    var body: some View {
        Stepper {
            HStack {
                Text(title)
                Spacer()
                Text(Units.volume(ml))
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                    .contentTransition(.numericText())
            }
        } onIncrement: {
            ml = snapped(ml + Units.volumeStepML)
        } onDecrement: {
            ml = max(0, snapped(ml - Units.volumeStepML))
        }
    }

    /// Keeps values on the step grid, so 2 oz stays 2 oz rather than drifting by rounding.
    private func snapped(_ value: Double) -> Double {
        let step = Units.volumeStepML
        return (value / step).rounded() * step
    }
}
