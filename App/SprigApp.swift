import SwiftUI
import SwiftData
import AppIntents

@main
struct SprigApp: App {
    init() {
        Self.styleNavigationBars()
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

    /// Large and inline navigation titles in New York serif, in Sprig's ink color.
    private static func styleNavigationBars() {
        func serif(_ style: UIFont.TextStyle, _ weight: UIFont.Weight) -> UIFont {
            let base = UIFont.preferredFont(forTextStyle: style)
            let descriptor = (base.fontDescriptor.withDesign(.serif) ?? base.fontDescriptor)
                .addingAttributes([.traits: [UIFontDescriptor.TraitKey.weight: weight]])
            return UIFont(descriptor: descriptor, size: 0)
        }
        let ink = UIColor(Theme.ink)
        let bar = UINavigationBar.appearance()
        bar.largeTitleTextAttributes = [.font: serif(.largeTitle, .bold), .foregroundColor: ink]
        bar.titleTextAttributes = [.font: serif(.headline, .semibold), .foregroundColor: ink]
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
        .tint(Theme.moss)
        .foregroundStyle(Theme.ink)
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
