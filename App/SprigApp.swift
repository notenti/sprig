import SwiftUI
import SwiftData
import AppIntents

@main
struct SprigApp: App {
    init() {
        #if DEBUG
        if CommandLine.arguments.contains("-seedSampleData") {
            SampleData.loadIfEmpty(into: Tracker.shared.context)
        }
        #endif
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .task {
                    Tracker.shared.publishWidgetSnapshot()
                    Tracker.shared.syncLiveActivity()
                }
        }
        .modelContainer(SharedStore.container)
    }
}

struct RootView: View {
    var body: some View {
        TabView {
            Tab("Today", systemImage: "sun.horizon.fill") {
                TodayView()
            }
            Tab("History", systemImage: "list.bullet.rectangle.portrait") {
                HistoryView()
            }
            Tab("Insights", systemImage: "chart.bar.xaxis") {
                InsightsView()
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
    }
}

struct SprigShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: LogDiaperIntent(),
            phrases: [
                "Log a diaper in \(.applicationName)",
                "Log \(\.$kind) in \(.applicationName)",
            ],
            shortTitle: "Log Diaper",
            systemImageName: "drop.fill"
        )
        AppShortcut(
            intent: StartNursingIntent(),
            phrases: [
                "Start nursing in \(.applicationName)",
                "Start nursing on the \(\.$side) in \(.applicationName)",
                "Switch to \(\.$side) in \(.applicationName)",
            ],
            shortTitle: "Start Nursing",
            systemImageName: "timer"
        )
        AppShortcut(
            intent: FinishNursingIntent(),
            phrases: [
                "Stop nursing in \(.applicationName)",
                "Finish nursing in \(.applicationName)",
            ],
            shortTitle: "Finish Nursing",
            systemImageName: "checkmark.circle"
        )
    }
}
