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
            #if DEBUG
            if CommandLine.arguments.contains("-accessoryGallery") {
                AccessoryGallery()
            } else if CommandLine.arguments.contains("-insightsPreview") {
                InsightsView().modelContainer(SampleData.previewContainer)
            } else if CommandLine.arguments.contains("-todayPreview") {
                TodayView()
                    .modelContainer(SampleData.previewContainer)
                    .tint(Theme.moss)
                    .foregroundStyle(Theme.ink)
                    .font(.allo(.body))
            } else if CommandLine.arguments.contains("-historyPreview") {
                HistoryView()
                    .modelContainer(SampleData.previewContainer)
                    .tint(Theme.moss)
                    .foregroundStyle(Theme.ink)
                    .font(.allo(.body))
            } else if CommandLine.arguments.contains("-dayPreview") {
                NavigationStack { DayTimelineView() }
                    .modelContainer(SampleData.previewContainer)
                    .tint(Theme.moss)
                    .foregroundStyle(Theme.ink)
                    .font(.allo(.body))
            } else if CommandLine.arguments.contains("-rhythmPreview") {
                RhythmView()
                    .tint(Theme.moss)
                    .foregroundStyle(Theme.ink)
                    .font(.allo(.body))
            } else if CommandLine.arguments.contains("-growthPreview") {
                GrowthView(previewProfile: GrowthProfile(birth: .now.addingTimeInterval(-72 * 86_400), sex: .girl))
                    .modelContainer(GrowthPreview.container)
            } else {
                RootView()
                    .task {
                        Tracker.shared.publishWidgetSnapshot()
                        Tracker.shared.syncLiveActivity()
                    }
            }
            #else
            RootView()
                .task {
                    Tracker.shared.publishWidgetSnapshot()
                    Tracker.shared.syncLiveActivity()
                }
            #endif
        }
        .modelContainer(SharedStore.container)
    }

    /// Navigation titles and segmented controls in Allo, in Sprig's ink color.
    private static func styleNavigationBars() {
        let ink = UIColor(Theme.ink)
        let bar = UINavigationBar.appearance()
        bar.largeTitleTextAttributes = [.font: Allo.uiFont(.largeTitle, size: 34, .bold), .foregroundColor: ink]
        bar.titleTextAttributes = [.font: Allo.uiFont(.headline, size: 17, .semibold), .foregroundColor: ink]
        let segments = UISegmentedControl.appearance()
        segments.setTitleTextAttributes([.font: Allo.uiFont(.subheadline, size: 14, .medium)], for: .normal)
        segments.setTitleTextAttributes([.font: Allo.uiFont(.subheadline, size: 14, .semibold)], for: .selected)
    }
}

struct RootView: View {
    var body: some View {
        SidebarContainer()
            .tint(Theme.moss)
            .foregroundStyle(Theme.ink)
            .font(.allo(.body))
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
