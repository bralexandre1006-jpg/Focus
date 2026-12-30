import ActivityKit
import AVFoundation
import Capacitor
import CoreMotion
import AudioToolbox
import HealthKit
import UIKit
import UserNotifications
import Vision
import WidgetKit

/// Écran principal : déclare les fonctions natives appelées par index.html (mêmes noms que sur Android).
@objc(FocusViewController)
class FocusViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(FocusSteps())
        bridge?.registerPluginInstance(FocusHealth())
        bridge?.registerPluginInstance(FocusOcr())
        bridge?.registerPluginInstance(FocusScanner())
        webView?.scrollView.bounces = false
    }
}

func focusDayFormatter() -> DateFormatter {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f
}

/// Pas du jour (Apple Santé : iPhone + Apple Watch déjà dédoublonnés, sinon capteur de l'iPhone) et minuteur de repos.
@objc(FocusSteps)
class FocusSteps: CAPPlugin, CAPBridgedPlugin {
    let identifier = "FocusSteps"
    let jsName = "StepCounter"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getDailySteps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getSnapshots", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "batteryStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "askBattery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restStart", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restStop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restPreview", returnType: CAPPluginReturnPromise)
    ]

    // Pas un nombre : au démarrage, la page annule toutes les alertes numérotées
    static let restId = "focus.rest"
    private let pedometer = CMPedometer()
    private let store = HKHealthStore()
    private var player: AVAudioPlayer?
    private var live = false
    private var lastTick = Date.distantPast
    private var restEnd = Date.distantPast
    private var restFallback: DispatchWorkItem?

    override func load() {
        #if targetEnvironment(simulator)
        if ProcessInfo.processInfo.arguments.contains("-captures") {
            UNUserNotificationCenter.current().requestAuthorization(options: FocusAlerts.options) { _, _ in }
            FocusPreview.dump()
        }
        if ProcessInfo.processInfo.arguments.contains("-repos") {
            DispatchQueue.main.asyncAfter(deadline: .now() + 4) { RestLive.start(Date().addingTimeInterval(90), "Tirage vertical") }
        }
        #endif
        // La réponse à « autoriser les notifications » arrive après le premier envoi : on reprogramme au retour dans l'app
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            FocusAlerts.replan()
            // Repos fini pendant que l'app dormait : on retire le minuteur de l'écran verrouillé
            if let self = self, self.restEnd.timeIntervalSinceNow < 0.3 { RestLive.stop() }
        }
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": CMPedometer.isStepCountingAvailable() || HKHealthStore.isHealthDataAvailable()])
    }

    @objc func start(_ call: CAPPluginCall) {
        startLive()
        #if targetEnvironment(simulator)
        // La fenêtre d'autorisation d'Apple cacherait les captures
        if ProcessInfo.processInfo.arguments.contains("-captures") { call.resolve(); return }
        if ProcessInfo.processInfo.arguments.contains("-sante") { fillHealth { call.resolve() }; return }
        #endif
        guard HKHealthStore.isHealthDataAvailable(), let type = HKObjectType.quantityType(forIdentifier: .stepCount) else { call.resolve(); return }
        store.requestAuthorization(toShare: nil, read: [type]) { _, _ in call.resolve() }
    }

    #if targetEnvironment(simulator)
    /// Test seulement : écrit 4 321 pas dans Apple Santé, puis Focus doit les relire.
    private func fillHealth(_ done: @escaping () -> Void) {
        guard let s = HKObjectType.quantityType(forIdentifier: .stepCount) else { done(); return }
        store.requestAuthorization(toShare: [s], read: [s]) { [store] _, _ in
            let now = Date(), a = max(Calendar.current.startOfDay(for: now), now.addingTimeInterval(-1800))
            store.save([HKQuantitySample(type: s, quantity: HKQuantity(unit: .count(), doubleValue: 4321), start: a, end: now)]) { ok, e in
                NSLog("Focus test Sante %@ %@", ok ? "ok" : "refus", e?.localizedDescription ?? "")
                done()
            }
        }
    }
    #endif

    private func startLive() {
        guard !live, CMPedometer.isStepCountingAvailable() else { return }
        live = true
        pedometer.startUpdates(from: Date()) { [weak self] data, _ in
            guard data != nil else { return }
            DispatchQueue.main.async {
                guard let self = self, Date().timeIntervalSince(self.lastTick) >= 3 else { return }
                self.lastTick = Date()
                self.notifyListeners("steps", data: [:])
            }
        }
    }

    @objc func getDailySteps(_ call: CAPPluginCall) {
        let n = max(1, min(7, call.getInt("days") ?? 3))
        let cal = Calendar.current
        let today = cal.startOfDay(for: Date())
        guard let start = cal.date(byAdding: .day, value: -(n - 1), to: today) else { call.resolve(["available": false, "days": [String: Any]()]); return }
        let f = focusDayFormatter()
        let group = DispatchGroup()
        let lock = NSLock()
        var days: [String: Int] = [:]
        func keep(_ day: Date, _ v: Int) {
            guard v > 0 else { return }
            lock.lock(); defer { lock.unlock() }
            let k = f.string(from: day)
            days[k] = max(days[k] ?? 0, v)
        }
        if CMPedometer.isStepCountingAvailable() {
            for i in 0..<n {
                guard let a = cal.date(byAdding: .day, value: i, to: start), let b = cal.date(byAdding: .day, value: 1, to: a) else { continue }
                group.enter()
                pedometer.queryPedometerData(from: a, to: min(b, Date())) { data, _ in
                    if let d = data { keep(a, d.numberOfSteps.intValue) }
                    group.leave()
                }
            }
        }
        if HKHealthStore.isHealthDataAvailable(), let type = HKObjectType.quantityType(forIdentifier: .stepCount) {
            group.enter()
            let q = HKStatisticsCollectionQuery(
                quantityType: type,
                quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: nil, options: .strictStartDate),
                options: .cumulativeSum, anchorDate: start, intervalComponents: DateComponents(day: 1))
            q.initialResultsHandler = { _, res, _ in
                res?.enumerateStatistics(from: start, to: Date()) { s, _ in
                    if let v = s.sumQuantity()?.doubleValue(for: .count()) { keep(s.startDate, Int(v.rounded())) }
                }
                group.leave()
            }
            store.execute(q)
        }
        group.notify(queue: .main) { call.resolve(["available": true, "days": days]) }
    }

    @objc func getSnapshots(_ call: CAPPluginCall) { call.resolve(["snapshots": [String: Any]()]) }
    @objc func setWidget(_ call: CAPPluginCall) {
        FocusAlerts.save(call)
        saveWidget(call)
        call.resolve()
    }
    private func saveWidget(_ call: CAPPluginCall) {
        guard let box = FocusStore.box else { return }
        var d: [String: Any] = ["kpp": call.getDouble("kpp") ?? 0.04, "tdTom": call.getBool("tdTom") ?? true]
        for k in ["steps", "stepGoal", "kcal", "kcalGoal", "wk"] { d[k] = Int(call.getDouble(k) ?? 0) }
        for k in ["date", "s7", "k7", "w7d", "accent"] { d[k] = call.getString(k) ?? "" }
        if let old = box.dictionary(forKey: FocusStore.key), NSDictionary(dictionary: old).isEqual(to: d) { return }
        box.set(d, forKey: FocusStore.key)
        WidgetCenter.shared.reloadAllTimelines()
    }
    @objc func setSync(_ call: CAPPluginCall) { call.resolve() }
    @objc func batteryStatus(_ call: CAPPluginCall) { call.resolve(["ignored": true]) }
    @objc func askBattery(_ call: CAPPluginCall) { call.resolve() }

    // MARK: Minuteur de repos

    private func soundFile(_ s: String) -> String? {
        ["bip", "cloche", "gong", "sifflet", "arcade"].contains(s) ? "rest_\(s).wav" : nil
    }

    private func play(_ sound: String) {
        if let file = soundFile(sound), let url = Bundle.main.url(forResource: file, withExtension: nil) {
            // Se mélange à la musique au lieu de la couper
            try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers)
            player = try? AVAudioPlayer(contentsOf: url)
            player?.play()
        } else {
            AudioServicesPlaySystemSound(sound == "vibre" ? kSystemSoundID_Vibrate : 1007)
        }
    }

    @objc func restStart(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        let end = Date(timeIntervalSince1970: (call.getDouble("end") ?? 0) / 1000)
        let label = call.getString("label") ?? "", sound = call.getString("sound") ?? "bip"
        DispatchQueue.main.async {
            self.restFallback?.cancel()
            self.restFallback = nil
            self.restEnd = end
            RestLive.start(end, label)
            center.removePendingNotificationRequests(withIdentifiers: [Self.restId])
            guard end.timeIntervalSinceNow > 0.5 else { call.resolve(); return }
            center.requestAuthorization(options: FocusAlerts.options) { ok, _ in
                DispatchQueue.main.async {
                    // Repos passé ou changé pendant la question
                    guard self.restEnd == end, end.timeIntervalSinceNow > 0.1 else { call.resolve(); return }
                    guard ok else {
                        // Notifications refusées : le son part quand même si l'app est ouverte
                        let w = DispatchWorkItem { [weak self] in self?.play(sound) }
                        self.restFallback = w
                        DispatchQueue.main.asyncAfter(deadline: .now() + end.timeIntervalSinceNow, execute: w)
                        call.resolve()
                        return
                    }
                    let content = UNMutableNotificationContent()
                    content.title = "Repos terminé"
                    content.body = "On repart : \(label)"
                    // « Vibreur » : un son vide, car iOS ne vibre que si la notification a un son
                    if let file = sound == "vibre" ? "rest_vibre.wav" : self.soundFile(sound) { content.sound = UNNotificationSound(named: UNNotificationSoundName(rawValue: file)) } else { content.sound = .default }
                    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: end.timeIntervalSinceNow, repeats: false)
                    center.add(UNNotificationRequest(identifier: Self.restId, content: content, trigger: trigger)) { e in
                        if let e = e { call.reject(e.localizedDescription) } else { call.resolve() }
                    }
                }
            }
        }
    }

    @objc func restStop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            // Fin normale : la page appelle aussi restStop, il ne faut pas effacer l'alerte qui vient de sonner
            if self.restEnd.timeIntervalSinceNow > 0.3 {
                self.restFallback?.cancel()
                UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [Self.restId])
            }
            self.restEnd = .distantPast
            RestLive.stop()
            call.resolve()
        }
    }

    @objc func restPreview(_ call: CAPPluginCall) {
        let sound = call.getString("sound") ?? "bip"
        DispatchQueue.main.async {
            self.play(sound)
            call.resolve()
        }
    }
}

/// Compte à rebours du repos sur l'écran verrouillé et dans l'île (iOS 17 et plus, comme les widgets).
enum RestLive {
    private static var last: Task<Void, Never>?
    private static var current: String?
    /// Une demande après l'autre, sinon deux minuteurs peuvent s'afficher en même temps
    private static func queue(_ work: @escaping () async -> Void) {
        let before = last
        last = Task { await before?.value; await work() }
    }

    static func start(_ end: Date, _ label: String) {
        guard #available(iOS 17.0, *) else { return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { note("désactivé dans les réglages"); return }
        queue {
            guard end.timeIntervalSinceNow > 1 else { return }
            let content = ActivityContent(state: RestAttributes.ContentState(start: Date(), end: end, label: label), staleDate: end)
            // Un minuteur retiré reste un moment dans la liste du système : seul celui qu'on a créé et pas arrêté est repris
            if let a = Activity<RestAttributes>.activities.first(where: { $0.id == current && $0.activityState == .active }) {
                await a.update(content)
                note("modifié")
                return
            }
            for a in Activity<RestAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            do {
                current = try Activity.request(attributes: RestAttributes(accent: FocusStore.accent), content: content).id
                note("lancé")
            } catch { note("refusé : \(error)") }
        }
    }

    static func stop() {
        guard #available(iOS 17.0, *) else { return }
        queue {
            current = nil
            for a in Activity<RestAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            note("retiré")
        }
    }

    private static func note(_ t: String) {
        #if targetEnvironment(simulator)
        let u = URL.documentsDirectory.appendingPathComponent("minuteur.log"), old = (try? String(contentsOf: u, encoding: .utf8)) ?? ""
        try? (old + "\(Date()) \(t), groupe \(FocusStore.group ?? "absent")\n").write(to: u, atomically: true, encoding: .utf8)
        #endif
    }
}

/// Deux alertes par jour au plus (13 h et 20 h), comme sur Android : protéines, pas et pesée qui manquent encore.
/// iOS ne réveille pas l'app à heure fixe : le texte est préparé à chaque changement dans Focus.
enum FocusAlerts {
    static var options: UNAuthorizationOptions {
        #if targetEnvironment(simulator)
        // Accord provisoire, sans fenêtre : les alertes peuvent être vérifiées pendant les captures
        if ProcessInfo.processInfo.arguments.contains("-captures") { return [.alert, .sound, .badge, .provisional] }
        #endif
        return [.alert, .sound, .badge]
    }
    static let hours = [13, 20]
    static let daysAhead = 3
    private static let key = "focus.alerts"

    static func save(_ call: CAPPluginCall) {
        var d: [String: Any] = [
            "on": call.getBool("alerts") ?? true,
            "date": call.getString("date") ?? "",
            "weighed": call.getBool("weighed") ?? false
        ]
        for k in ["steps", "stepGoal", "prot", "protGoal"] { d[k] = Int(call.getDouble(k) ?? 0) }
        UserDefaults.standard.set(d, forKey: key)
        replan()
    }

    static func number(_ v: Int) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.groupingSeparator = " "
        f.usesGroupingSeparator = true
        return f.string(from: NSNumber(value: v)) ?? "\(v)"
    }

    /// Ce qui manque encore. `today` faux : jour à venir, rien n'est noté.
    static func missing(_ d: [String: Any], today: Bool) -> [String] {
        func n(_ k: String) -> Int { d[k] as? Int ?? 0 }
        let prot = n("prot"), protGoal = n("protGoal"), steps = n("steps"), stepGoal = n("stepGoal")
        var l: [String] = []
        if today {
            if protGoal > prot { l.append("Protéines : encore \(protGoal - prot) g") }
            if stepGoal > steps { l.append("Pas : encore \(number(stepGoal - steps)) au dernier relevé") }
            if !(d["weighed"] as? Bool ?? false) { l.append("Poids : pas encore noté") }
        } else {
            if protGoal > 0 { l.append("Protéines : objectif \(protGoal) g") }
            if stepGoal > 0 { l.append("Pas : objectif \(number(stepGoal))") }
            l.append("Poids : à noter")
        }
        return l
    }

    static func requests(_ d: [String: Any], now: Date) -> [UNNotificationRequest] {
        guard d["on"] as? Bool ?? true else { return [] }
        let cal = Calendar.current, f = focusDayFormatter()
        var out: [UNNotificationRequest] = []
        for i in 0...daysAhead {
            guard let day = cal.date(byAdding: .day, value: i, to: cal.startOfDay(for: now)) else { continue }
            let lines = missing(d, today: f.string(from: day) == d["date"] as? String)
            if lines.isEmpty { continue }
            for (slot, h) in hours.enumerated() {
                guard let at = cal.date(bySettingHour: h, minute: 0, second: 0, of: day), at > now else { continue }
                let c = UNMutableNotificationContent()
                c.title = slot == 0 ? "Il te reste à faire aujourd'hui" : "Avant la fin de la journée"
                c.body = lines.joined(separator: "\n")
                c.sound = .default
                let t = UNCalendarNotificationTrigger(dateMatching: cal.dateComponents([.year, .month, .day, .hour, .minute], from: at), repeats: false)
                out.append(UNNotificationRequest(identifier: "focus.alert.\(i).\(slot)", content: c, trigger: t))
            }
        }
        return out
    }

    static func replan() {
        guard let d = UserDefaults.standard.dictionary(forKey: key) else { return }
        let center = UNUserNotificationCenter.current(), list = requests(d, now: Date())
        let keep = Set(list.map { $0.identifier })
        let all = (0...daysAhead).flatMap { i in hours.indices.map { "focus.alert.\(i).\($0)" } }
        center.removePendingNotificationRequests(withIdentifiers: all.filter { !keep.contains($0) })
        list.forEach { center.add($0) }
    }
}

/// Pesées lues dans Apple Santé, en lecture seule.
@objc(FocusHealth)
class FocusHealth: CAPPlugin, CAPBridgedPlugin {
    let identifier = "FocusHealth"
    let jsName = "Health"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readWeights", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise)
    ]
    private let store = HKHealthStore()
    private var mass: HKQuantityType? { HKObjectType.quantityType(forIdentifier: .bodyMass) }

    /// iOS ne dit jamais si la lecture a été refusée : « granted » veut dire que la question a déjà été posée.
    @objc func status(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable(), let t = mass else { call.resolve(["available": false, "granted": false, "steps": false]); return }
        store.getRequestStatusForAuthorization(toShare: [], read: [t]) { s, _ in
            call.resolve(["available": true, "granted": s == .unnecessary, "steps": false])
        }
    }

    @objc func request(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable(), let t = mass else { call.reject("indisponible"); return }
        store.requestAuthorization(toShare: nil, read: [t]) { ok, e in
            if let e = e { call.reject(e.localizedDescription) } else { call.resolve(["granted": ok]) }
        }
    }

    @objc func readWeights(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable(), let t = mass else { call.reject("indisponible"); return }
        let since = call.getDouble("since") ?? 0
        let from = since > 0 ? Date(timeIntervalSince1970: since / 1000) : Date().addingTimeInterval(-60 * 86400)
        let q = HKSampleQuery(sampleType: t, predicate: HKQuery.predicateForSamples(withStart: from, end: nil, options: []), limit: 500,
                              sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)]) { _, res, e in
            if let e = e { call.reject(e.localizedDescription); return }
            let items: [[String: Any]] = (res as? [HKQuantitySample] ?? []).map {
                ["t": $0.startDate.timeIntervalSince1970 * 1000, "src": $0.sourceRevision.source.name, "kg": $0.quantity.doubleValue(for: .gramUnit(with: .kilo))]
            }
            call.resolve(["items": items])
        }
        store.execute(q)
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let u = URL(string: "x-apple-health://") else { call.reject("introuvable"); return }
            UIApplication.shared.open(u, options: [:]) { ok in ok ? call.resolve() : call.reject("introuvable") }
        }
    }
}

/// Lecture du tableau nutritionnel en photo. Même format de sortie que ML Kit : pixels, origine en haut à gauche.
@objc(FocusOcr)
class FocusOcr: CAPPlugin, CAPBridgedPlugin {
    let identifier = "FocusOcr"
    let jsName = "Ocr"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise)]

    @objc func recognize(_ call: CAPPluginCall) {
        guard var b64 = call.getString("base64") else { call.reject("no image"); return }
        if b64.hasPrefix("data:"), let i = b64.firstIndex(of: ",") { b64 = String(b64[b64.index(after: i)...]) }
        guard let data = Data(base64Encoded: b64, options: .ignoreUnknownCharacters), let img = UIImage(data: data)?.cgImage else { call.reject("bad image"); return }
        let w = CGFloat(img.width), h = CGFloat(img.height)
        DispatchQueue.global(qos: .userInitiated).async {
            let req = VNRecognizeTextRequest()
            req.recognitionLevel = .accurate
            req.recognitionLanguages = ["fr-FR", "en-US"]
            req.usesLanguageCorrection = false
            do { try VNImageRequestHandler(cgImage: img, options: [:]).perform([req]) } catch { call.reject(error.localizedDescription); return }
            var text: [String] = []
            var lines: [[String: Any]] = []
            for o in req.results ?? [] {
                guard let t = o.topCandidates(1).first?.string else { continue }
                let r = o.boundingBox
                text.append(t)
                lines.append(["t": t, "x": Int(r.minX * w), "y": Int((1 - r.maxY) * h), "r": Int(r.maxX * w), "b": Int((1 - r.minY) * h)])
            }
            call.resolve(["text": text.joined(separator: "\n"), "lines": lines])
        }
    }
}

/// Scan de code-barres. Même réponse que le module ML Kit d'Android.
@objc(FocusScanner)
class FocusScanner: CAPPlugin, CAPBridgedPlugin {
    let identifier = "FocusScanner"
    let jsName = "BarcodeScanner"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isGoogleBarcodeScannerModuleAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise)
    ]

    @objc func isGoogleBarcodeScannerModuleAvailable(_ call: CAPPluginCall) { call.resolve(["available": true]) }

    @objc func scan(_ call: CAPPluginCall) {
        AVCaptureDevice.requestAccess(for: .video) { ok in
            DispatchQueue.main.async {
                guard ok else { call.reject("Caméra refusée"); return }
                let vc = ScanController()
                vc.done = { code in
                    if let c = code { call.resolve(["barcodes": [["rawValue": c]]]) } else { call.reject("scan canceled") }
                }
                vc.modalPresentationStyle = .fullScreen
                guard vc.prepare() else { call.reject("Caméra indisponible"); return }
                self.bridge?.viewController?.present(vc, animated: true)
            }
        }
    }
}

class ScanController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    var done: ((String?) -> Void)?
    private let session = AVCaptureSession()
    private let queue = DispatchQueue(label: "focus.scan")
    private var preview: AVCaptureVideoPreviewLayer?

    func prepare() -> Bool {
        guard let cam = AVCaptureDevice.default(for: .video), let input = try? AVCaptureDeviceInput(device: cam), session.canAddInput(input) else { return false }
        session.addInput(input)
        // Code-barres tenu près du téléphone : mise au point proche et léger zoom, pour ne pas avoir à le coller à l'objectif
        if (try? cam.lockForConfiguration()) != nil {
            if cam.isAutoFocusRangeRestrictionSupported { cam.autoFocusRangeRestriction = .near }
            cam.videoZoomFactor = min(1.6, cam.activeFormat.videoMaxZoomFactor)
            cam.unlockForConfiguration()
        }
        let out = AVCaptureMetadataOutput()
        guard session.canAddOutput(out) else { return false }
        session.addOutput(out)
        out.setMetadataObjectsDelegate(self, queue: .main)
        out.metadataObjectTypes = [AVMetadataObject.ObjectType.ean13, .ean8, .upce].filter { out.availableMetadataObjectTypes.contains($0) }
        return true
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let p = AVCaptureVideoPreviewLayer(session: session)
        p.videoGravity = .resizeAspectFill
        view.layer.addSublayer(p)
        preview = p
        let b = UIButton(type: .system)
        b.setTitle("Annuler", for: .normal)
        b.setTitleColor(.white, for: .normal)
        b.titleLabel?.font = .systemFont(ofSize: 17, weight: .bold)
        b.backgroundColor = UIColor(white: 0, alpha: 0.6)
        b.layer.cornerRadius = 24
        b.translatesAutoresizingMaskIntoConstraints = false
        b.addTarget(self, action: #selector(cancel), for: .touchUpInside)
        view.addSubview(b)
        NSLayoutConstraint.activate([
            b.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            b.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -20),
            b.widthAnchor.constraint(equalToConstant: 150),
            b.heightAnchor.constraint(equalToConstant: 48)
        ])
        queue.async { self.session.startRunning() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview?.frame = view.bounds
    }

    @objc private func cancel() { finish(nil) }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
        if let c = (objects.first as? AVMetadataMachineReadableCodeObject)?.stringValue { finish(c) }
    }

    private func finish(_ code: String?) {
        guard let d = done else { return }
        done = nil
        queue.async { self.session.stopRunning() }
        dismiss(animated: true) { d(code) }
    }
}
