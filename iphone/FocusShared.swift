import ActivityKit
import Foundation

/// Chiffres partagés entre Focus et ses widgets.
enum FocusStore {
    /// L'outil d'installation (Sideloadly, AltStore) peut renommer le groupe : le vrai nom est lu dans le profil de l'app installée.
    static let group: String? = {
        let wanted = "group.com.alexandre.focus"
        var names = [wanted]
        if let u = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let raw = try? Data(contentsOf: u),
           let a = raw.range(of: Data("<?xml".utf8)), let b = raw.range(of: Data("</plist>".utf8), in: a.lowerBound..<raw.endIndex),
           let d = try? PropertyListSerialization.propertyList(from: raw.subdata(in: a.lowerBound..<b.upperBound), format: nil) as? [String: Any],
           let e = d["Entitlements"] as? [String: Any], let g = e["com.apple.security.application-groups"] as? [String] {
            names += g.filter { $0.contains("com.alexandre.focus") }.sorted() + g.sorted()
        }
        return names.first { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) != nil }
    }()
    static var box: UserDefaults? { group.flatMap { UserDefaults(suiteName: $0) } }
    static let key = "focus.widget"

    static func dayKey(_ d: Date, _ format: String = "yyyy-MM-dd") -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = format
        return f.string(from: d)
    }

    static var accent: String { box?.dictionary(forKey: key)?["accent"] as? String ?? "" }

    /// `live` : pas relus par le widget, l'app peut être fermée depuis longtemps.
    static func day(_ now: Date, live: Int = 0) -> Day {
        let p = box?.dictionary(forKey: key) ?? [:], cal = Calendar.current
        func n(_ k: String, _ d: Int = 0) -> Int { p[k] as? Int ?? d }
        func week(_ k: String) -> [Int] { let v = (p[k] as? String ?? "").split(separator: ",").map { Int($0) ?? 0 }; return (0..<7).map { $0 < v.count ? v[$0] : 0 } }
        let fresh = p["date"] as? String == dayKey(now), kpp = p["kpp"] as? Double ?? 0.04
        var d = Day()
        d.dow = (cal.component(.weekday, from: now) + 5) % 7
        d.stepGoal = max(1, n("stepGoal", 8000)); d.steps = max(fresh ? n("steps") : 0, live)
        d.kcal = fresh ? n("kcal") : 0; d.kcalGoal = max(1, n("kcalGoal", 2000)) + max(0, Int((Double(d.steps - d.stepGoal) * kpp).rounded()))
        d.burnt = Int((Double(d.steps) * kpp).rounded()); d.burntGoal = max(1, Int((Double(d.stepGoal) * kpp).rounded()))
        d.workout = fresh ? n("wk") : (p["tdTom"] as? Bool ?? true) ? 0 : 2
        if let mon = cal.date(byAdding: .day, value: -d.dow, to: now), p["w7d"] as? String == dayKey(mon) { d.s7 = week("s7"); d.k7 = week("k7") }
        d.s7[d.dow] = d.steps; d.k7[d.dow] = d.kcal
        return d
    }
}

/// Minuteur de repos sur l'écran verrouillé et dans l'île.
struct RestAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable { var start: Date, end: Date, label: String }
    var accent: String
}
