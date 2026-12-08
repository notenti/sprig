import SwiftUI

struct SettingsView: View {
    @AppStorage(SprigSettings.widgetAsksAmountKey, store: SprigSettings.defaults)
    private var widgetAsksAmount = false
    @AppStorage(Units.key, store: SprigSettings.defaults)
    private var unitSystem: UnitSystem = .automatic

    var body: some View {
        NavigationStack {
            Form {
                BabyProfileSection()
                Section {
                    Picker("Units", selection: $unitSystem) {
                        ForEach(UnitSystem.allCases) { Text($0.title).tag($0) }
                    }
                } footer: {
                    Text(unitSystem == .automatic
                         ? "Following this iPhone's region: \(Units.usesMetric ? "mL, kg, cm and °C" : "oz, lb, inches and °F")."
                         : "Bottles, weights and temperatures show in \(Units.usesMetric ? "mL, kg, cm and °C" : "oz, lb, inches and °F").")
                    .font(.allo(.footnote))
                    .foregroundStyle(.secondary)
                }
                Section {
                    Toggle("Ask for amount", isOn: $widgetAsksAmount)
                } header: {
                    Text("Widgets and Control Center")
                        .font(.allo(.footnote, .medium))
                        .foregroundStyle(.secondary)
                        .textCase(nil)
                } footer: {
                    Text(widgetAsksAmount
                         ? "Tapping Pee or Poop opens Sprig so you can set the time and pick small, medium or large."
                         : "Tapping Pee or Poop logs it right away, with no amount. Turn this on to pick the time and amount first.")
                    .font(.allo(.footnote))
                    .foregroundStyle(.secondary)
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.paper)
            .navigationTitle("Settings")
            .toolbar { SidebarButton() }
        }
    }
}
