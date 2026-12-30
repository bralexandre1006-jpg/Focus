import CoreText
import UIKit

/// Outils de dessin d'Android refaits avec ceux d'iOS.
final class Cv {
    let c: CGContext
    init(_ c: CGContext) { self.c = c }

    private static func load(_ n: String) -> CTFont? {
        guard let u = Bundle.main.url(forResource: n, withExtension: "ttf"),
              let d = (CTFontManagerCreateFontDescriptorsFromURL(u as CFURL) as? [CTFontDescriptor])?.first else { return nil }
        return CTFontCreateWithFontDescriptor(d, 12, nil)
    }
    private static let f8 = load("jakarta800"), f7 = load("jakarta700")
    private static func font(_ p: Paint) -> CTFont {
        if let f = p.heavy ? f8 : f7 { return CTFontCreateCopyWithAttributes(f, p.size, nil, nil) }
        return UIFont.systemFont(ofSize: p.size, weight: p.heavy ? .heavy : .bold) as CTFont
    }
    static func color(_ v: Col) -> CGColor {
        CGColor(srgbRed: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: CGFloat(v >> 24) / 255)
    }

    func save() { c.saveGState() }
    func restore() { c.restoreGState() }
    func translate(_ x: F, _ y: F) { c.translateBy(x: x, y: y) }
    func scale(_ s: F) { c.scaleBy(x: s, y: s) }
    func rotate(_ d: F, _ cx: F = 0, _ cy: F = 0) { c.translateBy(x: cx, y: cy); c.rotate(by: radians(d)); c.translateBy(x: -cx, y: -cy) }

    private func cg(_ q: Pth) -> CGPath {
        let p = CGMutablePath()
        for s in q.s {
            switch s {
            case let .move(x, y): p.move(to: CGPoint(x: x, y: y))
            case let .line(x, y): p.addLine(to: CGPoint(x: x, y: y))
            case let .cubic(a, b, d, e, x, y): p.addCurve(to: CGPoint(x: x, y: y), control1: CGPoint(x: a, y: b), control2: CGPoint(x: d, y: e))
            case .close: p.closeSubpath()
            case let .oval(r): p.addEllipse(in: r)
            case let .rr(r, k):
                let m = max(0, min(k, min(r.width, r.height) / 2))
                if r.width <= 0 || r.height <= 0 { break }
                if m > 0 { p.addRoundedRect(in: r, cornerWidth: m, cornerHeight: m) } else { p.addRect(r) }
            case let .arc(r, a, w):
                let t = CGAffineTransform(translationX: r.midX, y: r.midY).scaledBy(x: r.width / 2, y: r.height / 2)
                p.addRelativeArc(center: .zero, radius: 1, startAngle: radians(a), delta: radians(w), transform: t)
            }
        }
        return p
    }

    private func shadow(_ p: Paint) {
        guard p.glowR > 0 else { return }
        let m = c.userSpaceToDeviceSpaceTransform, k = sqrt(abs(m.a * m.d - m.b * m.c))
        c.setShadow(offset: .zero, blur: p.glowR * k, color: Cv.color(p.glowC))
    }

    private func pour(_ s: Shade) {
        let all: CGGradientDrawingOptions = [.drawsBeforeStartLocation, .drawsAfterEndLocation]
        func g(_ cols: [Col], _ at: [F]) -> CGGradient? { CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: cols.map(Cv.color) as CFArray, locations: at) }
        switch s {
        case let .lin(x0, y0, x1, y1, cols, at): if let q = g(cols, at) { c.drawLinearGradient(q, start: CGPoint(x: x0, y: y0), end: CGPoint(x: x1, y: y1), options: all) }
        case let .rad(x, y, r, cols, at): if let q = g(cols, at) { c.drawRadialGradient(q, startCenter: CGPoint(x: x, y: y), startRadius: 0, endCenter: CGPoint(x: x, y: y), endRadius: r, options: all) }
        case let .sweep(x, y, cols, at):
            if #available(iOS 17.0, *), let q = g(cols, at) { c.drawConicGradient(q, center: CGPoint(x: x, y: y), angle: -.pi / 2) }
            else { c.setFillColor(Cv.color(cols.last ?? 0)); c.fill(c.boundingBoxOfClipPath) }
        }
    }

    func path(_ q: Pth, _ p: Paint) {
        c.saveGState(); defer { c.restoreGState() }
        shadow(p)
        c.setLineWidth(p.width); c.setLineCap(p.round ? .round : p.square ? .square : .butt); c.setLineJoin(p.round ? .round : .miter)
        if !p.dash.isEmpty { c.setLineDash(phase: 0, lengths: p.dash) }
        guard let s = p.shade else {
            c.addPath(cg(q))
            if p.line { c.setStrokeColor(Cv.color(p.color)); c.strokePath() } else { c.setFillColor(Cv.color(p.color)); c.fillPath() }
            return
        }
        // L'ombre doit suivre la forme dégradée, pas le rectangle du dégradé
        if p.glowR > 0 { c.beginTransparencyLayer(auxiliaryInfo: nil) }
        c.saveGState()
        c.addPath(cg(q)); if p.line { c.replacePathWithStrokedPath() }
        c.clip(); pour(s)
        c.restoreGState()
        if p.glowR > 0 { c.endTransparencyLayer() }
    }
    func clip(_ q: Pth) { c.addPath(cg(q)); c.clip() }
    func circle(_ x: F, _ y: F, _ r: F, _ p: Paint) { var q = Pth(); q.circle(x, y, r); path(q, p) }
    func oval(_ r: CGRect, _ p: Paint) { var q = Pth(); q.s.append(.oval(r)); path(q, p) }
    func rect(_ r: CGRect, _ p: Paint) { rr(r, 0, p) }
    func rr(_ r: CGRect, _ k: F, _ p: Paint) { var q = Pth(); q.roundRect(r, k); path(q, p) }
    func line(_ a: F, _ b: F, _ x: F, _ y: F, _ p: Paint) { path(.poly([(a, b), (x, y)], close: false), p) }
    func arc(_ r: CGRect, _ a: F, _ s: F, _ pie: Bool, _ p: Paint) { var q = Pth(); q.arcTo(r, a, s); path(q, p) }

    private func ctLine(_ s: String, _ p: Paint) -> CTLine {
        CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: [
            NSAttributedString.Key(kCTFontAttributeName as String): Cv.font(p),
            NSAttributedString.Key(kCTKernAttributeName as String): p.spacing * p.size,
            NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true
        ]))
    }
    func measure(_ s: String, _ p: Paint) -> F { CGFloat(CTLineGetTypographicBounds(ctLine(s, p), nil, nil, nil)) }
    func text(_ s: String, _ x: F, _ y: F, _ p: Paint) {
        let l = ctLine(s, p), w = CGFloat(CTLineGetTypographicBounds(l, nil, nil, nil))
        c.saveGState(); defer { c.restoreGState() }
        shadow(p)
        c.setFillColor(Cv.color(p.color)); c.setStrokeColor(Cv.color(p.color)); c.setLineWidth(p.width); c.setLineJoin(.round)
        c.setTextDrawingMode(p.line ? .stroke : .fill)
        c.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
        c.textPosition = CGPoint(x: p.align == .left ? x : p.align == .right ? x - w : x - w / 2, y: y)
        CTLineDraw(l, c)
    }
}

func focusImage(_ look: Look, _ day: Day, _ size: CGSize, scale: CGFloat) -> UIImage {
    let f = UIGraphicsImageRendererFormat()
    f.scale = scale; f.opaque = true; f.preferredRange = .standard
    let s = CGSize(width: max(20, size.width), height: max(20, size.height))
    return UIGraphicsImageRenderer(size: s, format: f).image { Art(Cv($0.cgContext), look, day, s.width, s.height, 1).draw() }
}

#if targetEnvironment(simulator)
/// Test seulement : photographie chaque style et chaque thème dans Documents/widgets.
enum FocusPreview {
    static func dump() {
        let dir = URL.documentsDirectory.appendingPathComponent("widgets"), day = Day(steps: 6211, stepGoal: 9000, kcal: 1640, kcalGoal: 2200, burnt: 248, burntGoal: 360, dow: 4, workout: 1, s7: [7400, 9800, 5100, 8200, 6211, 0, 0], k7: [2100, 1900, 2300, 1750, 1640, 0, 0])
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let small = CGSize(width: 170, height: 170), wide = CGSize(width: 364, height: 170), styles = [10, 29, 0, 1, 8, 11, 12, 16, 20, 27, 36, 39]
        func sheet(_ name: String, _ looks: [Look]) {
            let rows = CGFloat((looks.count + 1) / 2), f = UIGraphicsImageRendererFormat(); f.scale = 1
            let img = UIGraphicsImageRenderer(size: CGSize(width: 1132, height: rows * 182 + 12), format: f).image { r in
                UIColor(red: 0.29, green: 0.35, blue: 0.47, alpha: 1).setFill(); r.fill(CGRect(x: 0, y: 0, width: 1132, height: rows * 182 + 12))
                for (i, l) in looks.enumerated() {
                    let x = 12 + CGFloat(i % 2) * 560, y = 12 + CGFloat(i / 2) * 182
                    focusImage(l, day, small, scale: 2).draw(in: CGRect(origin: CGPoint(x: x, y: y), size: small)); focusImage(l, day, wide, scale: 2).draw(in: CGRect(origin: CGPoint(x: x + 182, y: y), size: wide))
                }
            }
            try? img.pngData()?.write(to: dir.appendingPathComponent(name))
        }
        sheet("styles.png", styles.map { Look(style: $0) })
        sheet("themes.png", (0..<17).map { Look(style: [10, 29, 0, 39, 1][$0 % 5], theme: $0) })
    }
}
#endif
