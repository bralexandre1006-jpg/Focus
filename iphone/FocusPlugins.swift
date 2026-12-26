import AVFoundation
import Capacitor
import CoreMotion
import HealthKit
import UIKit
import UserNotifications
import Vision
import WebKit

/// Écran principal : déclare les fonctions natives appelées par index.html (mêmes noms que sur Android).
@objc(FocusViewController)
class FocusViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(FocusSteps())
        bridge?.registerPluginInstance(FocusHealth())
        bridge?.registerPluginInstance(FocusOcr())
        bridge?.registerPluginInstance(FocusScanner())
        webView?.scrollView.bounces = false
        #if targetEnvironment(simulator)
        // Captures automatiques du workflow : données d'exemple avant la page, puis script après le lancement
        if let seed = ProcessInfo.processInfo.environment["FOCUS_SEED"], !seed.isEmpty {
            webView?.configuration.userContentController.addUserScript(WKUserScript(source: seed, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        if let js = ProcessInfo.processInfo.environment["FOCUS_JS"], !js.isEmpty {
            DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in self?.webView?.evaluateJavaScript(js, completionHandler: nil) }
        }
        #endif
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

    static let restId = "9500"
    private let pedometer = CMPedometer()
    private let store = HKHealthStore()
    private var player: AVAudioPlayer?
    private var live = false

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": CMPedometer.isStepCountingAvailable() || HKHealthStore.isHealthDataAvailable()])
    }

    @objc func start(_ call: CAPPluginCall) {
        startLive()
        #if targetEnvironment(simulator)
        // La fenêtre d'autorisation d'Apple cacherait les captures
        if ProcessInfo.processInfo.environment["FOCUS_SEED"] != nil { call.resolve(); return }
        #endif
        guard HKHealthStore.isHealthDataAvailable(), let type = HKObjectType.quantityType(forIdentifier: .stepCount) else { call.resolve(); return }
        store.requestAuthorization(toShare: nil, read: [type]) { _, _ in call.resolve() }
    }

    private func startLive() {
        guard !live, CMPedometer.isStepCountingAvailable() else { return }
        live = true
        pedometer.startUpdates(from: Date()) { [weak self] data, _ in
            guard data != nil else { return }
            DispatchQueue.main.async { self?.notifyListeners("steps", data: [:]) }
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
    @objc func setWidget(_ call: CAPPluginCall) { call.resolve() }
    @objc func setSync(_ call: CAPPluginCall) { call.resolve() }
    @objc func batteryStatus(_ call: CAPPluginCall) { call.resolve(["ignored": true]) }
    @objc func askBattery(_ call: CAPPluginCall) { call.resolve() }

    // MARK: Minuteur de repos

    private func soundFile(_ s: String) -> String? {
        ["bip", "cloche", "gong", "sifflet", "arcade"].contains(s) ? "rest_\(s).wav" : nil
    }

    @objc func restStart(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [Self.restId])
        let delay = (call.getDouble("end") ?? 0) / 1000 - Date().timeIntervalSince1970
        guard delay > 0.5 else { call.resolve(); return }
        let content = UNMutableNotificationContent()
        content.title = "Repos terminé"
        content.body = "On repart : \(call.getString("label") ?? "")"
        let sound = call.getString("sound") ?? "bip"
        if let file = soundFile(sound) { content.sound = UNNotificationSound(named: UNNotificationSoundName(rawValue: file)) }
        else { content.sound = .default }
        let req = UNNotificationRequest(identifier: Self.restId, content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false))
        center.add(req) { e in if let e = e { call.reject(e.localizedDescription) } else { call.resolve() } }
    }

    @objc func restStop(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [Self.restId])
        center.removeDeliveredNotifications(withIdentifiers: [Self.restId])
        call.resolve()
    }

    @objc func restPreview(_ call: CAPPluginCall) {
        let sound = call.getString("sound") ?? "bip"
        DispatchQueue.main.async {
            if let file = self.soundFile(sound), let url = Bundle.main.url(forResource: file, withExtension: nil) {
                self.player = try? AVAudioPlayer(contentsOf: url)
                self.player?.play()
            } else {
                AudioServicesPlaySystemSound(sound == "vibre" ? kSystemSoundID_Vibrate : 1007)
            }
            call.resolve()
        }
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
