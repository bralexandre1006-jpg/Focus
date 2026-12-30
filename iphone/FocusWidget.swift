import ActivityKit
import AppIntents
import CoreMotion
import HealthKit
import SwiftUI
import WidgetKit

// MARK: Réglages (appui long sur le widget, puis « Modifier le widget »)

enum StyleChoice: Int, AppEnum {
    case sommet = 10, ticket = 29, cadran = 0, jauge = 1, segments = 8, empreintes = 11, minimal = 12, aiguille = 16, vague = 20, etoiles = 27, lune = 36, courbe = 39
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Style"
    static var caseDisplayRepresentations: [StyleChoice: DisplayRepresentation] = [
        .sommet: "Sommet", .ticket: "Ticket", .cadran: "Cadran", .jauge: "Jauge", .segments: "Segments", .empreintes: "Empreintes",
        .minimal: "Minimal", .aiguille: "Aiguille", .vague: "Vague", .etoiles: "Étoiles", .lune: "Lune", .courbe: "Courbe"
    ]
}

enum DataChoice: Int, AppEnum {
    case steps = 0, meals = 1, both = 2
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Données"
    static var caseDisplayRepresentations: [DataChoice: DisplayRepresentation] = [.steps: "Pas", .meals: "Repas", .both: "Pas + brûlées"]
}

enum ThemeChoice: Int, AppEnum {
    case blanc = 0, couleur, degrade, chrome, cartoon, futuriste, retro, ios, papier, brutal, neon, ligne, terminal, trame, givre, graphite, liquid
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Thème"
    static var caseDisplayRepresentations: [ThemeChoice: DisplayRepresentation] = [
        .blanc: "Blanc", .couleur: "Couleur", .degrade: "Dégradé", .chrome: "Chrome", .cartoon: "Cartoon", .futuriste: "Futuriste", .retro: "Rétro", .ios: "iOS",
        .papier: "Papier", .brutal: "Brutal", .neon: "Néon blanc", .ligne: "Ligne", .terminal: "Terminal", .trame: "Trame", .givre: "Givré", .graphite: "Graphite", .liquid: "Liquid glass"
    ]
}

enum MealChoice: Int, AppEnum {
    case none = 0, big, discreet, under, bar, pill, ring, corner, side
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Calories"
    static var caseDisplayRepresentations: [MealChoice: DisplayRepresentation] = [
        .none: "Aucune", .big: "Gros", .discreet: "Discret", .under: "Sous les pas", .bar: "Barre", .pill: "Pastille", .ring: "Anneau", .corner: "Bas droite", .side: "Côte à côte"
    ]
}

struct FocusSettings: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Widget Focus"
    static var description = IntentDescription("Choisis ce que le widget affiche et son style.")
    @Parameter(title: "Style", default: .sommet) var style: StyleChoice
    @Parameter(title: "Données", default: .both) var metric: DataChoice
    @Parameter(title: "Thème", default: .chrome) var theme: ThemeChoice
    @Parameter(title: "Calories", default: .big) var meals: MealChoice
    @Parameter(title: "Calories à droite", default: false) var right: Bool

    static var parameterSummary: some ParameterSummary {
        When(\FocusSettings.$style, .equalTo, StyleChoice.sommet) {
            Summary {
                \FocusSettings.$style
                \FocusSettings.$metric
                \FocusSettings.$theme
                \FocusSettings.$meals
                \FocusSettings.$right
            }
        } otherwise: {
            Summary {
                \FocusSettings.$style
                \FocusSettings.$metric
                \FocusSettings.$theme
            }
        }
    }
    var look: Look { Look(style: style.rawValue, metric: metric.rawValue, theme: theme.rawValue, meals: meals.rawValue, right: right) }
}

// MARK: Chiffres

struct DayEntry: TimelineEntry { let date: Date, day: Day, look: Look }

/// Pas du jour relus par le widget lui-même : 0 si l'iPhone est verrouillé ou si la lecture est refusée.
enum LiveSteps {
    static func read() async -> Int { max(await health(), await motion()) }

    private static func health() async -> Int {
        guard HKHealthStore.isHealthDataAvailable(), let t = HKObjectType.quantityType(forIdentifier: .stepCount) else { return 0 }
        let store = HKHealthStore(), from = Calendar.current.startOfDay(for: Date())
        return await withCheckedContinuation { c in
            store.execute(HKStatisticsQuery(quantityType: t, quantitySamplePredicate: HKQuery.predicateForSamples(withStart: from, end: nil, options: .strictStartDate), options: .cumulativeSum) { _, s, _ in
                c.resume(returning: Int((s?.sumQuantity()?.doubleValue(for: .count()) ?? 0).rounded()))
            })
        }
    }
    private static func motion() async -> Int {
        guard CMPedometer.isStepCountingAvailable(), CMPedometer.authorizationStatus() == .authorized else { return 0 }
        let p = CMPedometer(), now = Date()
        return await withCheckedContinuation { c in
            p.queryPedometerData(from: Calendar.current.startOfDay(for: now), to: now) { d, _ in _ = p; c.resume(returning: d?.numberOfSteps.intValue ?? 0) }
        }
    }
}

let sampleDay = Day(steps: 6211, stepGoal: 9000, kcal: 1640, kcalGoal: 2200, burnt: 248, burntGoal: 360, dow: 4, workout: 1, s7: [7400, 9800, 5100, 8200, 6211, 0, 0], k7: [2100, 1900, 2300, 1750, 1640, 0, 0])

/// Maintenant, puis minuit (journée remise à zéro). Le système relance le calcul toutes les 20 min environ.
func dayPlan(_ look: Look) async -> Timeline<DayEntry> {
    let now = Date(), live = await LiveSteps.read()
    var list = [DayEntry(date: now, day: FocusStore.day(now, live: live), look: look)]
    if let night = Calendar.current.date(byAdding: .day, value: 1, to: Calendar.current.startOfDay(for: now)) { list.append(DayEntry(date: night, day: FocusStore.day(night), look: look)) }
    return Timeline(entries: list, policy: .after(now.addingTimeInterval(20 * 60)))
}

struct SettingsProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date(), day: sampleDay, look: Look()) }
    func snapshot(for s: FocusSettings, in context: Context) async -> DayEntry {
        if context.isPreview { return DayEntry(date: Date(), day: sampleDay, look: s.look) }
        return DayEntry(date: Date(), day: FocusStore.day(Date(), live: await LiveSteps.read()), look: s.look)
    }
    func timeline(for s: FocusSettings, in context: Context) async -> Timeline<DayEntry> { await dayPlan(s.look) }
}

struct SimpleProvider: TimelineProvider {
    func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date(), day: sampleDay, look: Look()) }
    func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
        if context.isPreview { completion(placeholder(in: context)); return }
        Task { completion(DayEntry(date: Date(), day: FocusStore.day(Date(), live: await LiveSteps.read()), look: Look())) }
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) { Task { completion(await dayPlan(Look())) } }
}

// MARK: Écran d'accueil

struct HomeView: View {
    let e: DayEntry
    @Environment(\.displayScale) private var scale

    var body: some View {
        let t = Theme.get(e.look.theme)
        GeometryReader { g in full(Image(uiImage: focusImage(e.look, e.day, g.size, scale: max(2, scale)))).frame(width: g.size.width, height: g.size.height) }
            .overlay {
                if t.edgeW > 0 { ContainerRelativeShape().strokeBorder(Color(cgColor: Cv.color(t.edge)), style: StrokeStyle(lineWidth: t.edgeW, dash: t.dashed ? [5, 4] : [])) }
            }
            .containerBackground(Color(cgColor: Cv.color(t.under)), for: .widget)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(e.day.steps) pas, \(e.day.kcal) kilocalories mangées")
    }
    /// Icônes teintées d'iOS 18 : garde les couleurs du thème, sinon l'image devient un carré uni
    @ViewBuilder private func full(_ i: Image) -> some View {
        if #available(iOS 18.0, *) { i.resizable().widgetAccentedRenderingMode(.fullColor) } else { i.resizable() }
    }
}

struct HomeWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "focus.jour", intent: FocusSettings.self, provider: SettingsProvider()) { HomeView(e: $0) }
            .configurationDisplayName("Ma journée")
            .description("Tes pas et tes calories. 12 styles et 17 thèmes : appui long sur le widget pour le modifier.")
            .supportedFamilies([.systemSmall, .systemMedium])
            .contentMarginsDisabled()
            .containerBackgroundRemovable(false)
    }
}

// MARK: Écran verrouillé

struct LockView: View {
    let e: DayEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let d = e.day, ks = min(1, Double(d.steps) / Double(d.stepGoal)), kk = min(1, Double(d.kcal) / Double(d.kcalGoal))
        Group {
            switch family {
            case .accessoryCircular:
                Gauge(value: ks) { Image(systemName: "figure.walk") } currentValueLabel: { Text(compact(d.steps)) }.gaugeStyle(.accessoryCircular)
            case .accessoryInline:
                Text("\(grouped(d.steps)) pas · \(grouped(d.kcal)) kcal")
            default:
                VStack(alignment: .leading, spacing: 5) {
                    row("figure.walk", grouped(d.steps), " / " + grouped(d.stepGoal), ks)
                    row("flame.fill", grouped(d.kcal), " / " + grouped(d.kcalGoal), kk)
                }
            }
        }
        .containerBackground(.clear, for: .widget)
    }
    private func row(_ icon: String, _ v: String, _ goal: String, _ k: Double) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) { Image(systemName: icon).font(.system(size: 12, weight: .bold)).frame(width: 14); (Text(v).font(.system(size: 15, weight: .heavy)) + Text(goal).font(.system(size: 12, weight: .semibold))).lineLimit(1).minimumScaleFactor(0.7) }
            ProgressView(value: k).progressViewStyle(.linear).widgetAccentable()
        }
    }
}

struct LockWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "focus.verrou", provider: SimpleProvider()) { LockView(e: $0) }
            .configurationDisplayName("Écran verrouillé")
            .description("Tes pas et tes calories sans déverrouiller.")
            .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: Minuteur de repos

struct Logo: Shape {
    func path(in r: CGRect) -> Path {
        // Même tracé que le logo de l'app (cadre 500 x 635)
        let k = min(r.width / 500, r.height / 635), ox = r.midX - 522 * k, oy = r.midY - 490.5 * k
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + x * k, y: oy + y * k) }
        var q = Path()
        q.move(to: p(305, 427)); q.addLine(to: p(772, 173)); q.addLine(to: p(772, 290)); q.addCurve(to: p(655, 427), control1: p(772, 365), control2: p(720, 427)); q.closeSubpath()
        q.move(to: p(272, 495)); q.addLine(to: p(772, 495)); q.addLine(to: p(692, 578)); q.addCurve(to: p(532, 612), control1: p(648, 622), control2: p(588, 642))
        q.addLine(to: p(532, 808)); q.addCurve(to: p(455, 665), control1: p(522, 760), control2: p(498, 705)); q.closeSubpath()
        return q
    }
}

struct RestWidget: Widget {
    private func tint(_ hex: String) -> Color {
        guard hex.count == 7, let v = UInt32(hex.dropFirst(), radix: 16) else { return Color(cgColor: Cv.color(0xFFD7FF3A)) }
        return Color(cgColor: Cv.color(0xFF000000 | v))
    }
    private func clock(_ c: ActivityViewContext<RestAttributes>, _ size: CGFloat) -> some View {
        let end = max(c.state.end, c.state.start.addingTimeInterval(1))
        return Group { if c.isStale { Text("0:00") } else { Text(timerInterval: c.state.start...end, countsDown: true, showsHours: false) } }
            .font(.system(size: size, weight: .heavy, design: .rounded)).monospacedDigit().multilineTextAlignment(.trailing)
    }
    private func bar(_ c: ActivityViewContext<RestAttributes>) -> some View {
        let end = max(c.state.end, c.state.start.addingTimeInterval(1))
        return Group { if c.isStale { ProgressView(value: 1) } else { ProgressView(timerInterval: c.state.start...end, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() }) } }
            .progressViewStyle(.linear).tint(tint(c.attributes.accent))
    }
    private func title(_ c: ActivityViewContext<RestAttributes>) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(c.isStale ? "Repos terminé" : "Repos").font(.system(size: 17, weight: .heavy)).foregroundStyle(.white)
            if !c.state.label.isEmpty { Text(c.state.label).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.6)).lineLimit(1) }
        }
    }

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RestAttributes.self) { c in
            VStack(spacing: 12) {
                HStack(spacing: 14) {
                    Logo().fill(tint(c.attributes.accent)).frame(width: 27, height: 33)
                    title(c)
                    Spacer(minLength: 8)
                    clock(c, 38).foregroundStyle(.white).frame(maxWidth: 130, alignment: .trailing)
                }
                bar(c)
            }
            .padding(18)
            .activityBackgroundTint(Color(red: 0.05, green: 0.05, blue: 0.065))
            .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { HStack(spacing: 10) { Logo().fill(tint(c.attributes.accent)).frame(width: 22, height: 27); Text(c.isStale ? "Terminé" : "Repos").font(.system(size: 17, weight: .heavy)).foregroundStyle(.white).fixedSize() }.padding(.leading, 4) }
                DynamicIslandExpandedRegion(.trailing) { clock(c, 34).foregroundStyle(.white).frame(maxWidth: 110, alignment: .trailing).padding(.trailing, 4) }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 8) {
                        if !c.state.label.isEmpty { Text(c.state.label).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white.opacity(0.6)).lineLimit(1) }
                        bar(c)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Logo().fill(tint(c.attributes.accent)).frame(width: 15, height: 18).padding(.leading, 3)
            } compactTrailing: {
                clock(c, 15).foregroundStyle(tint(c.attributes.accent)).frame(width: 44, alignment: .trailing)
            } minimal: {
                Logo().fill(tint(c.attributes.accent)).frame(width: 13, height: 16)
            }
            .keylineTint(tint(c.attributes.accent))
        }
    }
}

@main
struct FocusWidgets: WidgetBundle {
    var body: some Widget {
        HomeWidget()
        LockWidget()
        RestWidget()
    }
}
