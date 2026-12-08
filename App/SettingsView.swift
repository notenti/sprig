import SwiftUI

struct SettingsView: View {
    @AppStorage(SprigSettings.widgetAsksAmountKey, store: SprigSettings.defaults)
    private var widgetAsksAmount = false
    @AppStorage(Units.key, store: SprigSettings.defaults)
    private var unitSystem: UnitSystem = .automatic
    @AppStorage(SprigSettings.todayKindsKey, store: SprigSettings.defaults)
    private var todayKinds = SprigSettings.defaultTodayKinds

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
                    ForEach(SprigSettings.todayOptionalKinds) { kind in
                        Toggle(isOn: binding(kind)) {
                            HStack(spacing: 12) {
                                // A fixed column so the names line up whatever the glyph's width.
                                Image(systemName: kind.glyph)
                                    .foregroundStyle(Theme.color(kind))
                                    .frame(width: 26)
                                Text(kind.title)
                            }
                        }
                    }
                } header: {
                    Text("Show on Today")
                        .font(.allo(.footnote, .medium))
                        .foregroundStyle(.secondary)
                        .textCase(nil)
                } footer: {
                    Text("Feed and Diaper are always there. Hidden ones are still in the + menu, and show on Today on a day you log them.")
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

    private func binding(_ kind: EventKind) -> Binding<Bool> {
        Binding {
            SprigSettings.todayKinds(todayKinds).contains(kind)
        } set: { on in
            var kinds = SprigSettings.todayKinds(todayKinds)
            if on { kinds.insert(kind) } else { kinds.remove(kind) }
            todayKinds = SprigSettings.todayKindsRaw(kinds)
        }
    }
}
