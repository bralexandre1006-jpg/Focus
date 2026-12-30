import XCTest

/// Premier lancement comme un vrai utilisateur : inscription, autorisations d'Apple, puis pas lus dans Apple Santé.
final class ParcoursTests: XCTestCase {
    let app = XCUIApplication()
    let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    var n = 0

    func photo(_ name: String) {
        guard let dir = ProcessInfo.processInfo.environment["PHOTOS"] else { return }
        n += 1
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: String(format: "%@/%02d-%@.png", dir, n, name)))
    }

    func tap(_ label: String, _ wait: TimeInterval = 15) {
        let b = app.webViews.buttons[label].firstMatch
        if !b.waitForExistence(timeout: wait) { photo("introuvable"); print(app.debugDescription); XCTFail("bouton introuvable : \(label)"); return }
        b.tap()
        sleep(1)
    }

    func fill(_ hint: String, _ text: String) {
        let f = app.webViews.textFields.matching(NSPredicate(format: "placeholderValue == %@", hint)).firstMatch
        XCTAssertTrue(f.waitForExistence(timeout: 10), "champ \(hint)")
        f.tap()
        f.typeText(text)
    }

    /// Fenêtres d'Apple : notifications, puis feuille Santé
    func allow(_ timeout: TimeInterval) -> (alert: Bool, health: Bool) {
        var alert = false, health = false
        let end = Date().addingTimeInterval(timeout)
        while Date() < end && !(alert && health) {
            let ok = system.alerts.buttons.matching(NSPredicate(format: "label IN {'Allow', 'Autoriser', 'OK'}")).firstMatch
            if ok.exists { photo("fenetre-notifications"); ok.tap(); alert = true; sleep(1); continue }
            let all = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Turn On All' OR label BEGINSWITH 'Tout activer'")).firstMatch
            if all.exists {
                all.tap(); sleep(1); photo("feuille-sante")
                // Le bouton peut ignorer un appui donné pendant l'animation : on insiste jusqu'à ce que la feuille parte
                let sheet = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Turn O' OR label BEGINSWITH 'Tout ' OR label IN {'Health Access', 'Accès à Santé'}")).firstMatch
                for _ in 0..<6 where sheet.exists {
                    let b = app.buttons.matching(NSPredicate(format: "label IN {'Allow', 'Autoriser'}")).allElementsBoundByIndex.last { $0.frame.minY > 400 }
                    print("bouton Santé", b?.debugDescription.prefix(200) ?? "absent")
                    b?.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
                    sleep(3)
                }
                health = !sheet.exists; photo("apres-sante"); continue
            }
            usleep(500_000)
        }
        return (alert, health)
    }

    func testPremierLancement() {
        continueAfterFailure = true
        app.launchArguments = ["-sante"]
        app.launch()
        // Le logo de lancement couvre d'abord la page : on insiste jusqu'à ce que l'inscription avance
        tap("Commencer", 40)
        for _ in 0..<12 where !app.webViews.buttons["Continuer"].exists { sleep(2); app.webViews.buttons["Commencer"].firstMatch.tap(); sleep(1) }
        for _ in 0..<3 { tap("Continuer") }
        photo("inscription")
        fill("Alex", "Alex"); fill("178", "178"); fill("75,0", "75"); fill("70,0", "70")
        photo("inscription-remplie")
        tap("Continuer")
        photo("jours")
        tap("Continuer")
        photo("autorisations")
        app.webViews.buttons["Autoriser"].firstMatch.tap()
        let r = allow(40)
        XCTAssertTrue(r.alert, "fenêtre des notifications")
        XCTAssertTrue(r.health, "feuille Apple Santé")
        if !r.health { photo("sans-sante"); print(app.debugDescription) }
        tap("C'est parti")
        sleep(6)
        photo("accueil")
        let steps = app.webViews.staticTexts.matching(NSPredicate(format: "label MATCHES %@", "4\\s?321.*")).firstMatch
        XCTAssertTrue(steps.waitForExistence(timeout: 20), "4 321 pas venus d'Apple Santé")
        photo("pas")
        XCUIDevice.shared.press(.home)
        sleep(2)
        app.activate()
        sleep(3)
        photo("retour-dans-app")
        XCTAssertTrue(steps.exists, "pas toujours là au retour")
    }

    /// Pose le widget « Ma journée » sur l'écran d'accueil, comme avec le doigt.
    func testWidget() {
        continueAfterFailure = true
        XCUIDevice.shared.press(.home); sleep(2)
        XCUIDevice.shared.press(.home); sleep(2)
        let name = { (l: [String]) in self.system.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", l)).firstMatch }
        system.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)).press(forDuration: 2.5)
        sleep(1)
        let edit = system.buttons.matching(NSPredicate(format: "label IN {'Edit', 'Modifier'}")).firstMatch
        if edit.waitForExistence(timeout: 8) { edit.tap(); sleep(1) }
        photo("accueil-iphone-modifier")
        let add = name(["Add Widget", "Ajouter un widget"])
        guard add.waitForExistence(timeout: 8) else { print(system.debugDescription); XCTFail("menu des widgets introuvable"); return }
        add.tap(); sleep(3)
        let search = system.searchFields.firstMatch
        if search.waitForExistence(timeout: 10) { search.tap(); search.typeText("Focus"); sleep(3) }
        photo("galerie")
        // « Focus » est aussi une fonction d'Apple : on prend l'app, dans la liste des résultats
        let hit = system.cells.matching(NSPredicate(format: "label CONTAINS 'Focus'")).allElementsBoundByIndex.last ?? system.staticTexts["Focus"].firstMatch
        XCTAssertTrue(hit.exists, "Focus absent de la galerie")
        if hit.exists { hit.tap(); sleep(4) }
        photo("galerie-focus")
        XCTAssertTrue(system.staticTexts["Ma journée"].firstMatch.waitForExistence(timeout: 10), "widget Ma journée absent")
        system.swipeLeft(); sleep(2); photo("galerie-focus-large"); system.swipeRight(); sleep(2)
        let put = system.buttons.matching(NSPredicate(format: "label CONTAINS 'Add Widget' OR label CONTAINS 'Ajouter le widget'")).allElementsBoundByIndex.last
        XCTAssertNotNil(put, "bouton d'ajout"); put?.tap(); sleep(3)
        XCUIDevice.shared.press(.home); sleep(6)
        photo("widget-pose")
    }

    /// Minuteur de repos : île, île ouverte, puis écran verrouillé.
    func testMinuteur() {
        continueAfterFailure = true
        let app = XCUIApplication(bundleIdentifier: "com.alexandre.focus")
        app.launchArguments = ["-repos"]
        app.launch(); sleep(9)
        XCUIDevice.shared.press(.home); sleep(9)
        photo("minuteur-ile")
        system.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.035)).press(forDuration: 1.2); sleep(1)
        photo("minuteur-ile-ouverte")
        XCUIDevice.shared.press(.home); sleep(4)
        photo("minuteur-ile-refermee")
        let lock = NSSelectorFromString("pressLockButton")
        if XCUIDevice.shared.responds(to: lock) {
            XCUIDevice.shared.perform(lock); sleep(2)
            XCUIDevice.shared.press(.home); sleep(2)
            photo("minuteur-verrouille")
            sleep(75); XCUIDevice.shared.press(.home); sleep(2)
            photo("minuteur-fini")
        }
    }
}
