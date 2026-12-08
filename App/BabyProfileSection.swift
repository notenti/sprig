import SwiftUI

/// Birth date and sex, used only for the WHO percentiles on Growth.
struct BabyProfileSection: View {
    @AppStorage(BabyProfile.birthDateKey, store: SprigSettings.defaults) private var birth: Double = 0
    @AppStorage(BabyProfile.sexKey, store: SprigSettings.defaults) private var sex: String = ""

    var body: some View {
        Section {
            if birth > 0 {
                DatePicker("Birth date", selection: birthDate, in: ...Date.now, displayedComponents: .date)
            } else {
                Button("Add Birth Date") {
                    birth = Calendar.current.startOfDay(for: .now).timeIntervalSinceReferenceDate
                }
            }
            Picker("Sex", selection: $sex) {
                Text("Not set").tag("")
                ForEach(BabySex.allCases) { Text($0.title).tag($0.rawValue) }
            }
        } header: {
            Text("Baby")
                .font(.allo(.footnote, .medium))
                .foregroundStyle(.secondary)
                .textCase(nil)
        } footer: {
            Text("Used only to compare growth with the WHO charts. Stays on this iPhone.")
                .font(.allo(.footnote))
                .foregroundStyle(.secondary)
        }
    }

    private var birthDate: Binding<Date> {
        Binding(
            get: { Date(timeIntervalSinceReferenceDate: birth) },
            set: { birth = Calendar.current.startOfDay(for: $0).timeIntervalSinceReferenceDate }
        )
    }
}
