import Foundation

// Dessin des widgets, repris de FocusWidget.java : mêmes styles, mêmes thèmes, mêmes numéros.
// Cv, Paint et Pth imitent les outils de dessin d'Android (voir FocusCanvas.swift).

typealias F = CGFloat
typealias Col = UInt32

enum Al { case left, center, right }

enum Shade {
    case lin(F, F, F, F, [Col], [F])
    case rad(F, F, F, [Col], [F])
    /// Dégradé tournant, départ en haut
    case sweep(F, F, [Col], [F])
}

final class Paint {
    var color: Col, line = false, width: F = 1, round = false, square = false
    var shade: Shade?, glowR: F = 0, glowY: F = 0, glowC: Col = 0, dash: [F] = []
    var size: F = 12, heavy = true, spacing: F = 0, align = Al.left
    init(_ c: Col) { color = c }
    func glow(_ r: F, _ c: Col, _ y: F = 0) { glowR = r; glowC = c; glowY = y }
}

struct Pth {
    enum Seg { case move(F, F), line(F, F), cubic(F, F, F, F, F, F), close, oval(CGRect), rr(CGRect, F), arc(CGRect, F, F) }
    var s: [Seg] = []
    mutating func moveTo(_ x: F, _ y: F) { s.append(.move(x, y)) }
    mutating func lineTo(_ x: F, _ y: F) { s.append(.line(x, y)) }
    mutating func cubicTo(_ a: F, _ b: F, _ c: F, _ d: F, _ e: F, _ f: F) { s.append(.cubic(a, b, c, d, e, f)) }
    mutating func close() { s.append(.close) }
    mutating func circle(_ x: F, _ y: F, _ r: F) { s.append(.oval(CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))) }
    mutating func roundRect(_ r: CGRect, _ k: F) { s.append(.rr(r, k)) }
    /// Angles en degrés, sens horaire, comme Path.arcTo
    mutating func arcTo(_ r: CGRect, _ a: F, _ sweep: F) { s.append(.arc(r, a, sweep)) }
    static func poly(_ p: [(F, F)], close c: Bool = true) -> Pth {
        var q = Pth()
        for (i, a) in p.enumerated() { if i == 0 { q.moveTo(a.0, a.1) } else { q.lineTo(a.0, a.1) } }
        if c { q.close() }
        return q
    }
}

/// Chiffres du jour affichés par les widgets.
struct Day {
    var steps = 0, stepGoal = 8000, kcal = 0, kcalGoal = 2000, burnt = 0, burntGoal = 320, dow = 0, workout = 0
    var s7 = [Int](repeating: 0, count: 7), k7 = [Int](repeating: 0, count: 7)
}

struct Look { var style = 10, metric = 2, theme = 3, meals = 1, right = false }

func grouped(_ n: Int) -> String {
    var out = "", d = String(abs(n))
    while d.count > 3 { out = "\u{00A0}" + d.suffix(3) + out; d = String(d.dropLast(3)) }
    return (n < 0 ? "-" : "") + d + out
}
func dec1(_ v: F) -> String { String(format: "%.1f", Double(v)).replacingOccurrences(of: ".", with: ",") }
func compact(_ n: Int) -> String { n < 1000 ? String(n) : n < 10000 ? dec1(F(n) / 1000) + "k" : "\(Int((F(n) / 1000).rounded()))k" }
func alpha(_ c: Col, _ a: F) -> Col { (c & 0xFFFFFF) | (Col((max(0, min(1, a)) * 255).rounded()) << 24) }
func deg(_ r: F) -> F { r * 180 / .pi }
func radians(_ d: F) -> F { d * .pi / 180 }

struct Theme {
    var fg: Col, mut: Col, tr: Col, s0: Col, s1: Col, k0: Col, k1: Col, bg: String
    var outline = false, light = false, ios = false, spacing: F = 0, glow: Col = 0
    /// Fond uni posé derrière, et contour suivant la forme du widget : couleur, épaisseur, pointillé
    var under: Col = 0xFF16161A, edge: Col = 0, edgeW: F = 0, dashed = false
    var base: Col { bg == "retro" ? 0xFF3B2414 : light ? 0xFF000000 : 0xFFFFFFFF }
    func a(_ x: F) -> Col { alpha(base, x) }

    static let names = ["Blanc", "Couleur", "Dégradé", "Chrome", "Cartoon", "Futuriste", "Rétro", "iOS", "Papier", "Brutal", "Néon blanc", "Ligne", "Terminal", "Trame", "Givré", "Graphite", "Liquid glass"]

    static func get(_ i: Int) -> Theme {
        let W: Col = 0xFFFFFFFF, M: Col = 0x8CFFFFFF, T: Col = 0x1FFFFFFF, N: Col = 0xFF111111
        func t(_ fg: Col, _ mut: Col, _ tr: Col, _ s0: Col, _ s1: Col, _ k0: Col, _ k1: Col, _ bg: String) -> Theme { Theme(fg: fg, mut: mut, tr: tr, s0: s0, s1: s1, k0: k0, k1: k1, bg: bg) }
        var r: Theme
        switch i {
        case 1: r = t(W, M, T, 0xFFD7FF3A, 0xFFD7FF3A, 0xFFFF6B4A, 0xFFFF6B4A, "glass")
        case 2: r = t(W, M, T, 0xFFD7FF3A, 0xFF22D3EE, 0xFFFFB347, 0xFFFF3D7F, "glass")
        case 3: r = t(W, M, T, W, 0xFF7E7E88, 0xFFF2F2F5, 0xFF76767F, "chrome")
        case 4: r = t(W, 0xFF1B1B1F, 0x47000000, 0xFFFFE14D, 0xFFFFE14D, 0xFFFF5E7E, 0xFFFF5E7E, "cartoon"); r.outline = true; r.edge = 0xFF1B1B1F; r.edgeW = 4
        case 5: r = t(0xFFE8FDFF, 0xB300F0FF, 0x2400F0FF, 0xFF00F0FF, 0xFF7C5CFF, 0xFFFF2BD6, 0xFF7C5CFF, "futur"); r.spacing = 0.06; r.glow = 0xCC00F0FF; r.edge = 0x5900F0FF; r.edgeW = 1
        case 6: r = t(0xFF3B2414, 0x9E3B2414, 0x243B2414, 0xFFE8772E, 0xFFF4B942, 0xFFC8413B, 0xFFE8772E, "retro"); r.edge = 0xFF3B2414; r.edgeW = 2.5
        case 7: r = t(W, 0xFF8E8E93, 0x1AFFFFFF, 0xFFB7FF2A, 0xFF5BE12C, 0xFFFF2D55, 0xFFFF6B8B, "ios"); r.ios = true
        case 8: r = t(N, 0x80000000, 0x1A000000, N, N, N, N, "papier"); r.light = true
        case 9: r = t(N, 0x99000000, 0x1F000000, N, N, N, N, "brutal"); r.light = true; r.edge = N; r.edgeW = 4
        case 10: r = t(W, 0x99FFFFFF, 0x1AFFFFFF, W, W, W, W, "neonw"); r.glow = 0xE6FFFFFF; r.edge = W; r.edgeW = 1.5
        case 11: r = t(W, 0x99FFFFFF, 0x24FFFFFF, W, W, W, W, "ligne"); r.edge = 0x8CFFFFFF; r.edgeW = 1.2; r.dashed = true
        case 12: r = t(0xFFF2F2F2, 0x80FFFFFF, 0x1FFFFFFF, 0xFFF2F2F2, 0xFFF2F2F2, 0xFFF2F2F2, 0xFFF2F2F2, "terminal"); r.spacing = 0.08; r.edge = 0x4DFFFFFF; r.edgeW = 1
        case 13: r = t(W, 0x99FFFFFF, 0x24FFFFFF, W, W, W, W, "halftone"); r.edge = 0x38FFFFFF; r.edgeW = 1
        case 14: r = t(W, 0xB3FFFFFF, 0x33FFFFFF, W, W, W, W, "givre"); r.under = 0xFF33343B; r.edge = 0x66FFFFFF; r.edgeW = 1.2
        case 15: r = t(0xFFF4F4F6, 0x80FFFFFF, 0x1AFFFFFF, W, 0xFF9A9AA2, 0xFFE6E6EA, 0xFF8A8A92, "graphite"); r.edge = 0x2EFFFFFF; r.edgeW = 1
        case 16: r = t(W, 0x99FFFFFF, 0x24FFFFFF, W, W, W, W, "liquid"); r.edge = 0x4DFFFFFF; r.edgeW = 1.3
        default: r = t(W, M, T, W, W, W, W, "glass")
        }
        return r
    }
}

struct Metric { var v: Int, g: Int, l: String, u: String, c0: Col, c1: Col, steps: Bool
    var fr: F { max(0, min(1, F(v) / F(g))) } }

func fill(_ c: Col) -> Paint { Paint(c) }
func fill(_ s: Shade) -> Paint { let p = Paint(0xFFFFFFFF); p.shade = s; return p }
func stroke(_ c: Col, _ w: F) -> Paint { let p = Paint(c); p.line = true; p.width = w; return p }
func round(_ p: Paint) -> Paint { p.round = true; return p }
func box(_ cx: F, _ cy: F, _ rx: F, _ ry: F) -> CGRect { CGRect(x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2) }

/// Fond, Cadran et Jauge.
final class Art {
    let x: Cv, look: Look, T: Theme, d: Day, W: F, H: F, dp: F
    var u: F { min(W, H) }
    var pad: F { max(8 * dp, u * 0.1) }

    init(_ x: Cv, _ look: Look, _ d: Day, _ W: F, _ H: F, _ dp: F) {
        self.x = x; self.look = look; self.d = d; self.W = W; self.H = H; self.dp = dp; T = Theme.get(look.theme)
    }

    func font(_ sz: F, _ c: Col, _ heavy: Bool, _ ls: F = 0) -> Paint { let p = Paint(c); p.size = sz; p.heavy = heavy; p.spacing = ls; return p }
    func fit(_ t: String, _ sz: F, _ mw: F, _ heavy: Bool = true) -> F {
        let p = font(sz, 0, heavy)
        while p.size > 5 && x.measure(t, p) > mw { p.size *= 0.95 }
        return p.size
    }
    func text(_ t: String, _ X: F, _ Y: F, _ sz: F, _ c: Col, _ a: Al = .left, _ heavy: Bool = true, _ ls: F = 0) {
        let p = font(sz, c, heavy, ls + T.spacing); p.align = a
        if T.outline && c != T.mut {
            let o = font(sz, 0xFF1B1B1F, heavy, ls + T.spacing); o.align = a; o.line = true; o.round = true; o.width = sz * 0.16
            x.text(t, X, Y, o)
        }
        if T.glow != 0 && c == T.fg { p.glow(sz * 0.35, T.glow) }
        x.text(t, X, Y, p)
    }

    func background() {
        let all = CGRect(x: 0, y: 0, width: W, height: H)
        x.rect(all, fill(T.under))
        switch T.bg {
        case "cartoon":
            x.rect(all, fill(.lin(0, 0, 0, H, [0xFF8B6CFF, 0xFF6A4BFF], [0, 1])))
            x.save(); x.rotate(deg(-0.3), W * 0.28, H * 0.16); x.oval(CGRect(x: W * 0.06, y: H * 0.09, width: W * 0.44, height: H * 0.14), fill(0x2EFFFFFF)); x.restore()
            for i in 0..<14 { x.circle((F(i) * 97 * dp).truncatingRemainder(dividingBy: W), (F(i) * 53 * dp).truncatingRemainder(dividingBy: H), u * 0.025, fill(0x14FFFFFF)) }
        case "brutal": x.rect(all, fill(0xFFFFFFFF))
        case "futur":
            x.rect(all, fill(.lin(0, 0, W, H, [0xFF040A18, 0xFF0A041C], [0, 1])))
            let g = stroke(0x1200F0FF, 1), gs = u / 8
            var q = gs / 2
            while q < W { x.line(q, 0, q, H, g); q += gs }
            q = gs / 2
            while q < H { x.line(0, q, W, q, g); q += gs }
            x.rect(CGRect(x: 0, y: H * 0.6, width: W, height: H * 0.4), fill(.lin(0, 0, 0, H, [0x0000F0FF, 0x1400F0FF], [0, 1])))
            // Repères des coins, décalés pour rester dans l'arrondi du widget
            let L = u * 0.13, m = pad * 0.5, c = stroke(0xFF00F0FF, 2 * dp); c.square = true; c.glow(6 * dp, 0xFF00F0FF)
            for k in [(m, m, 1, 1), (W - m, m, -1, 1), (m, H - m, 1, -1), (W - m, H - m, -1, -1)] as [(F, F, F, F)] {
                x.path(.poly([(k.0, k.1 + k.3 * L), (k.0, k.1), (k.0 + k.2 * L, k.1)], close: false), c)
            }
        case "retro":
            x.rect(all, fill(0xFFF3E6CC))
            let bw = u * 0.035
            for (i, c) in ([0xFFC8413B, 0xFFE8772E, 0xFFF4B942] as [Col]).enumerated() { x.rect(CGRect(x: 0, y: H - bw * F(3 - i), width: W, height: bw * 0.8), fill(c)) }
        case "papier": x.rect(all, fill(.lin(0, 0, 0, H, [0xFFFAFAF8, 0xFFECECEA], [0, 1])))
        case "neonw": x.rect(all, fill(0xFF050505))
        case "ligne": x.rect(all, fill(0xFF0B0B0F))
        case "terminal":
            x.rect(all, fill(0xFF000000))
            var y: F = 0
            while y < H { x.rect(CGRect(x: 0, y: y, width: W, height: dp), fill(0x0BFFFFFF)); y += 3 * dp }
        case "halftone":
            x.rect(all, fill(0xFF000000))
            let g = u / 14
            var yy = g / 2
            while yy < H {
                var xx = g / 2
                while xx < W { let k = (xx / W + yy / H) / 2; x.circle(xx, yy, g * 0.42 * k * k, fill(0x29FFFFFF)); xx += g }
                yy += g
            }
        case "givre":
            x.rect(all, fill(.lin(0, 0, W, H, [0x38FFFFFF, 0x14FFFFFF], [0, 1])))
            x.rect(CGRect(x: 0, y: 0, width: W, height: H * 0.5), fill(.lin(0, 0, 0, H * 0.5, [0x2EFFFFFF, 0x00FFFFFF], [0, 1])))
        case "graphite": x.rect(all, fill(.lin(0, 0, W * 0.4, H, [0xFF3C3C42, 0xFF121214], [0, 1])))
        case "ios": x.rect(all, fill(0xFF1C1C1E))
        case "liquid": x.rect(CGRect(x: 0, y: 0, width: W, height: H * 0.45), fill(.lin(0, 0, 0, H * 0.45, [0x17FFFFFF, 0x00FFFFFF], [0, 1])))
        case "chrome":
            x.rect(all, fill(.lin(0, 0, W * 0.3, H, [0xFF2E2E34, 0xFF08080A], [0, 1])))
            x.rect(all, fill(.rad(W * 0.15, H * 0.05, u * 0.9, [0x16FFFFFF, 0x00FFFFFF], [0, 1])))
            x.rect(CGRect(x: 0, y: 0, width: W, height: H * 0.45), fill(.lin(0, 0, 0, H * 0.45, [0x0FFFFFFF, 0x00FFFFFF], [0, 1])))
        default: x.rect(all, fill(0xFF1D1D20))
        }
    }

    func icon(_ steps: Bool, _ cx: F, _ cy: F, _ sz: F, _ c: Col, _ lw: F = 2) {
        x.save(); x.translate(cx - sz / 2, cy - sz / 2); x.scale(sz / 24)
        let p = round(stroke(c, lw))
        var q = Pth()
        if steps {
            q.moveTo(3, 15.5); q.cubicTo(3, 12, 5, 11, 7.5, 11); q.lineTo(10, 8.5); q.cubicTo(11, 7.5, 12.5, 8, 13, 9); q.lineTo(14.5, 11.5)
            q.cubicTo(17, 12.5, 21, 13.5, 21, 16); q.lineTo(21, 17.5); q.lineTo(3, 17.5); q.close()
            q.moveTo(8, 14); q.lineTo(10, 14); q.moveTo(11, 12.5); q.lineTo(12.5, 12.5)
        } else {
            q.moveTo(12, 21); q.cubicTo(7.5, 21, 5, 18, 5, 14.5); q.cubicTo(5, 10.5, 9, 8.5, 9.5, 4); q.cubicTo(12.5, 6, 14, 8.5, 14, 11)
            q.cubicTo(15, 10, 15.5, 9, 15.5, 8); q.cubicTo(17.8, 9.8, 19, 12.3, 19, 14.5); q.cubicTo(19, 18, 16.5, 21, 12, 21); q.close()
        }
        x.path(q, p); x.restore()
    }
    func chip(_ steps: Bool, _ cx: F, _ cy: F, _ r: F, _ c: Col) {
        x.circle(cx, cy, r, fill(.lin(cx, cy - r, cx, cy + r, [T.a(0.16), T.a(0.03)], [0, 1])))
        x.circle(cx, cy, r, stroke(T.a(0.25), max(1, dp * 0.9)))
        icon(steps, cx, cy, r * 1.15, c)
    }
    func ticks(_ cx: F, _ cy: F, _ r: F, _ n: Int, _ len: F, _ c: Col, _ frac: F) {
        for i in 0..<n {
            let t = -F.pi / 2 + F(i) * .pi * 2 / F(n), big = i % 5 == 0, L = big ? len * 1.7 : len
            let p = stroke(F(i) / F(n) < frac ? c : T.a(0.18), max(1, dp * (big ? 1.3 : 0.8)))
            x.line(cx + cos(t) * r, cy + sin(t) * r, cx + cos(t) * (r - L), cy + sin(t) * (r - L), p)
        }
    }
    func label(_ m: Metric, _ X: F, _ Y: F, _ sz: F, _ a: Al, _ ls: F) {
        let isz = sz * 1.35, tw = x.measure(m.l, font(sz, T.mut, false, ls + T.spacing)) + isz * 1.15, x0 = a == .center ? X - tw / 2 : X
        icon(m.steps, x0 + isz / 2, Y - sz * 0.36, isz, T.mut)
        text(m.l, x0 + isz * 1.15, Y, sz, T.mut, .left, false, ls)
    }
    func ring(_ cx: F, _ cy: F, _ r: F, _ sw: F, _ m: Metric) {
        if T.outline { x.circle(cx, cy, r, stroke(0xFF1B1B1F, sw + 5 * dp)) }
        x.circle(cx, cy, r, stroke(T.ios ? alpha(m.c0, 0.25) : T.tr, sw))
        let a = m.fr
        if a <= 0 { return }
        let p = round(stroke(m.c0, sw))
        if m.c0 != m.c1 { p.shade = .sweep(cx, cy, [m.c1, m.c0, m.c0], [0, max(0.05, a), 1]) }
        if !T.ios && !T.outline { p.glow(sw * 1.1, alpha(m.c0, 0.6)) }
        x.arc(box(cx, cy, r, r), -90, max(2.3, a * 360), false, p)
        let e = radians(-90 + a * 360)
        x.circle(cx + cos(e) * r, cy + sin(e) * r, sw * 0.22, fill(T.fg))
    }
    func gauge(_ cx: F, _ cy: F, _ r: F, _ sw: F, _ m: Metric) {
        let a = m.fr
        for i in 0...24 {
            let th = F.pi * 0.75 + F.pi * 1.5 * F(i) / 24, r0 = r - sw * 1.65, r1 = r - sw * 1.65 - (i % 6 == 0 ? sw * 0.45 : 0)
            let t = round(stroke(F(i) / 24 <= a ? T.a(0.45) : T.a(0.14), max(1, sw * 0.12)))
            x.line(cx + cos(th) * r0, cy + sin(th) * r0, cx + cos(th) * r1, cy + sin(th) * r1, t)
        }
        x.arc(box(cx, cy, r, r), 135, 270, false, round(stroke(T.tr, sw)))
        if a > 0 {
            let p = round(stroke(m.c0, sw))
            if look.theme == 2 { p.shade = .lin(cx - r, cy, cx + r, cy, [m.c0, m.c1], [0, 1]) }
            p.glow(sw, alpha(m.c0, 0.53)); x.arc(box(cx, cy, r, r), 135, 270 * max(0.02, a), false, p)
        }
        let e = radians(135 + 270 * a), ex = cx + cos(e) * r, ey = cy + sin(e) * r
        x.circle(ex, ey, sw * 0.62, fill(T.fg)); x.circle(ex, ey, sw * 0.3, fill(m.c0 == T.fg ? T.under : m.c0))
    }

    func one(_ X: F, _ Y: F, _ w: F, _ h: F, _ m: Metric, _ small: Bool) {
        let wide = w > h * 1.45, big = small ? compact(m.v) : grouped(m.v), pc = "\(Int((F(m.v) * 100 / F(m.g)).rounded()))%"
        if look.style == 0 {
            if wide {
                let r = h * 0.4, cx = X + r, cy = Y + h / 2; chip(m.steps, cx, cy, r, m.c0)
                let rx = X + w - h * 0.42, rr = h * 0.34, sw = rr * 0.2; ring(rx, cy, rr, sw, m)
                text(pc, rx, cy + rr * 0.16, rr * 0.44, T.fg, .center)
                let tx = cx + r + pad * 0.6, s = fit(grouped(m.v), h * 0.4, rx - rr - sw - tx - pad * 0.4)
                text(grouped(m.v), tx, cy + s * 0.08, s, T.fg); let gt = "/ \(grouped(m.g)) \(m.u)"; text(gt, tx, cy + s * 0.08 + h * 0.2, fit(gt, max(8 * dp, h * 0.13), rx - rr - sw - tx - pad * 0.4, false), T.mut, .left, false)
            } else {
                let cx = X + w / 2, cy = Y + h / 2, r0 = min(w, h) / 2, tl = r0 * 0.09; ticks(cx, cy, r0, 60, tl, m.c0, m.fr)
                let rr = r0 - tl * 1.7 - r0 * 0.12, sw = max(2 * dp, r0 * 0.075); ring(cx, cy, rr, sw, m)
                let iw = (rr - sw) * 1.7
                if small { let s = fit(big, rr * 0.62, iw); text(big, cx, cy + s * 0.36, s, T.fg, .center); return }
                icon(m.steps, cx, cy - rr * 0.42, rr * 0.3, m.c0)
                let s = fit(big, rr * 0.46, iw); text(big, cx, cy + s * 0.24, s, T.fg, .center)
                text(m.steps ? dec1(F(m.v) * 0.00075) + " km" : pc + " de " + grouped(m.g), cx, cy + s * 0.24 + rr * 0.28, rr * 0.14, T.mut, .center, false)
            }
        } else if wide {
            let r = h * 0.4, sw = r * 0.2, cx = X + r + sw, cy = Y + h * 0.55; gauge(cx, cy, r, sw, m); text(pc, cx, cy + r * 0.16, r * 0.38, T.fg, .center)
            let tx = cx + r + sw + pad * 0.5, s = fit(grouped(m.v), h * 0.36, X + w - tx)
            text(grouped(m.v), tx, Y + h / 2 + s * 0.1, s, T.fg); label(m, tx, Y + h / 2 + s * 0.1 + h * 0.17, max(9 * dp, h * 0.12), .left, 0.1)
        } else {
            let r = min(w, h * 1.08) / 2 - pad * 0.5, sw = r * 0.15, cx = X + w / 2, cy = Y + h * 0.52; gauge(cx, cy, r, sw, m)
            let s = fit(big, r * (small ? 0.5 : 0.42), r * 1.35); text(big, cx, cy + s * 0.3, s, T.fg, .center)
            if !small { label(m, cx, cy + r * 0.62, r * 0.15, .center, 0.14) }
        }
    }

    func draw() {
        background()
        if look.style > 1 { Design(self).draw(); return }
        let both = look.metric == 2, small = u < 95 * dp, p2 = T.edgeW > 2 ? pad + 3 * dp : pad
        let ms = Metric(v: d.steps, g: max(1, d.stepGoal), l: "PAS", u: "pas", c0: T.s0, c1: T.s1, steps: true)
        let mk = Metric(v: both ? d.burnt : d.kcal, g: max(1, both ? d.burntGoal : d.kcalGoal), l: both ? "BRÛLÉES" : "KCAL", u: "kcal", c0: T.k0, c1: T.k1, steps: false)
        let iw = W - p2 * 2, ih = H - p2 * 2
        if !both { one(p2, p2, iw, ih, look.metric == 1 ? mk : ms, small); return }
        if look.style == 0 && W < H * 1.45 {
            let cx = W / 2, cy = H / 2, r0 = u / 2 - pad * 0.55, tl = r0 * 0.08
            ticks(cx, cy, r0, 60, tl, ms.c0, ms.fr)
            let r1 = r0 - tl * 1.7 - r0 * 0.1, sw = max(2 * dp, r0 * 0.07); ring(cx, cy, r1, sw, mk)
            let t = grouped(d.steps), s = fit(t, r1 * 0.44, (r1 - sw) * 1.7)
            icon(true, cx, cy - r1 * 0.44, r1 * 0.28, ms.c0); text(t, cx, cy + s * 0.22, s, T.fg, .center)
            let kt = grouped(d.burnt) + " kcal", ks = r1 * 0.14, tw = x.measure(kt, font(ks, 0, false, T.spacing)) + ks * 1.5
            icon(false, cx - tw / 2 + ks * 0.6, cy + s * 0.22 + r1 * 0.3 - ks * 0.36, ks * 1.3, mk.c0)
            text(kt, cx - tw / 2 + ks * 1.5, cy + s * 0.22 + r1 * 0.3, ks, T.mut, .left, false)
            return
        }
        let side = W > H * 1.15, g = pad * 0.7, aw = side ? (iw - g) / 2 : iw, ah = side ? ih : (ih - g) / 2, sm = small || min(aw, ah) < 70 * dp
        if side { x.line(p2 + aw + g / 2, p2 + ih * 0.15, p2 + aw + g / 2, p2 + ih * 0.85, stroke(T.a(0.08), max(1, dp))) }
        one(p2, p2, aw, ah, ms, sm); one(side ? p2 + aw + g : p2, side ? p2 : p2 + ah + g, aw, ah, mk, sm)
    }
}

/// Styles dessinés sur un carré de 170, agrandi à la taille du widget.
final class Design {
    let A: Art, x: Cv, T: Theme, d: Day, kc: Bool
    let W: F = 170, H: F = 170
    let v: Int, g: Int, f: F, w7: [Int], fg: Col, mut: Col, inv: Col, pct: String, lbl: String, unit: String, sub: String, wk: String

    init(_ A: Art) {
        self.A = A; x = A.x; T = A.T; d = A.d; kc = A.look.metric == 1
        v = kc ? d.kcal : d.steps; g = max(1, kc ? d.kcalGoal : d.stepGoal); f = max(0, min(1, F(v) / F(g))); w7 = kc ? d.k7 : d.s7
        fg = T.fg; mut = T.mut; inv = T.light ? 0xFFFFFFFF : 0xFF0B0B0F
        pct = "\(Int((f * 100).rounded())) %"; lbl = kc ? "KCAL" : "PAS"; unit = kc ? "kcal" : "pas"
        sub = kc ? "/ " + grouped(g) : dec1(F(v) * 0.00075) + " km"
        wk = d.workout == 1 ? "Faite" : d.workout == 2 ? "Jour de repos" : d.workout == 3 ? "Jour off" : "Pas encore faite"
    }

    func a(_ k: F) -> Col { T.a(k) }
    func glow(_ p: Paint, _ b: F) -> Paint { p.glow(b, alpha(fg, 0.7)); return p }
    @discardableResult
    func t(_ s: String, _ X: F, _ Y: F, _ sz: F, _ c: Col, _ al: Al = .center, _ heavy: Bool = true, _ ls: F = 0, _ maxW: F = 0) -> F {
        let p = Paint(c); p.size = sz; p.heavy = heavy; p.align = al; p.spacing = ls / sz
        while maxW > 0 && p.size > 4 && x.measure(s, p) > maxW { p.size *= 0.94; p.spacing = ls / p.size }
        x.text(s, X, Y, p); return p.size
    }
    func tl(_ s: String, _ X: F, _ Y: F, _ sz: F, _ c: Col, _ heavy: Bool) { t(s, X, Y, sz, c, .left, heavy, 0, W - X - 10) }
    func tw(_ s: String, _ sz: F, _ heavy: Bool) -> F { let p = Paint(0); p.size = sz; p.heavy = heavy; return x.measure(s, p) }
    func rr(_ l: F, _ t: F, _ w: F, _ h: F, _ r: F, _ p: Paint) { x.rr(CGRect(x: l, y: t, width: w, height: h), r, p) }
    func halo(_ s: String, _ X: F, _ Y: F, _ sz: F, _ c: Col, _ heavy: Bool) {
        let o = Paint(T.light || T.bg == "retro" ? 0xD9FFFFFF : 0xD90B0B0F); o.size = sz; o.heavy = heavy; o.line = true; o.round = true; o.width = sz * 0.22
        x.text(s, X, Y, o); t(s, X, Y, sz, c, .left, heavy)
    }
    func flame(_ cx: F, _ cy: F, _ sz: F, _ c: Col) {
        x.save(); x.translate(cx - sz / 2, cy - sz / 2); x.scale(sz / 24)
        var q = Pth(); q.moveTo(12, 3); q.cubicTo(13, 7, 18, 9, 18, 14); q.arcTo(CGRect(x: 6, y: 8, width: 12, height: 12), 0, 180)
        q.cubicTo(6, 11, 8, 9, 9, 8); q.cubicTo(9, 10, 10, 11, 11, 11); q.cubicTo(11, 8, 10, 6, 12, 3); q.close()
        x.path(q, round(stroke(c, 2.2))); x.restore()
    }

    func draw() {
        // Grand widget : le paysage de « Sommet » occupe toute la largeur, les autres styles se placent à côté du détail du jour
        let s = min(A.W, A.H), k = s / 170, wide = A.W > A.H * 1.45
        x.save()
        if wide && A.look.style != 10 {
            x.translate(A.H * 0.02, 0); x.scale(k); shape(); x.restore()
            x.save(); x.translate(A.H * 1.06, 0); x.scale(k); side((A.W - A.H * 1.06) / k); x.restore()
            return
        }
        if !wide { x.translate((A.W - s) / 2, (A.H - s) / 2) }
        x.scale(k)
        if A.look.style == 10 { sommet(wide ? A.W / k : W) } else { shape() }
        x.restore()
    }

    /// À droite du grand widget : pas, calories mangées et séance.
    func side(_ w: F) {
        let r = w - 16, rows: [(String, String, F)] = [("Pas", grouped(d.steps) + " / " + grouped(d.stepGoal), F(d.steps) / F(max(1, d.stepGoal))), ("Calories", grouped(d.kcal) + " / " + grouped(d.kcalGoal), F(d.kcal) / F(max(1, d.kcalGoal)))]
        for (i, q) in rows.enumerated() {
            let y = 38 + F(i) * 42, n = tw(q.0, 11, false)
            t(q.0, 0, y, 11, mut, .left, false); t(q.1, r, y, 12.5, fg, .right, true, 0, r - n - 8)
            rr(0, y + 8, r, 5, 2.5, fill(a(0.13))); if q.2 > 0 { rr(0, y + 8, max(5, r * min(1, q.2)), 5, 2.5, fill(fg)) }
        }
        let n = tw("Séance", 11, false); t("Séance", 0, 130, 11, mut, .left, false); t(wk, r, 130, 12.5, fg, .right, true, 0, r - n - 8)
    }

    func shape() {
        let cx = W / 2, cy = H / 2, ti = d.dow
        switch A.look.style {
        case 8: // Segments
            let r = W * 0.38, on = f * 20
            for i in 0..<20 {
                let q = -90 + (F(i) + 0.5) * 18, c = i < Int(on) ? fg : F(i) < on ? a(0.55) : a(0.1)
                x.arc(box(cx, cy, r, r), q - 6.48, 12.96, false, round(stroke(c, 9)))
            }
            A.icon(true && !kc, cx, cy - 22, 16, a(0.7)); t(grouped(v), cx, cy + 10, 27, fg, .center, true, 0, W * 0.6); t("/ " + grouped(g), cx, cy + 27, 11, mut, .center, false)
        case 11: // Empreintes
            let on = Int((f * 10).rounded())
            for i in 0..<10 {
                let q = F(i) / 9, o = i % 2 == 1, px = W * (0.16 + 0.68 * q), py = H * (0.78 - 0.2 * sin(q * .pi)) + (o ? -7 : 7)
                x.save(); x.translate(px, py); x.rotate(deg(.pi / 2 - 0.5 * cos(q * .pi) + (o ? 0.12 : -0.12)))
                let p = fill(i < on ? fg : a(0.12)); if i == on - 1 { _ = glow(p, 10) }
                x.oval(box(0, 0, 3.4, 5.6), p); x.oval(box(0, -8.6, 2.4, 2.6), p); x.restore()
            }
            t(grouped(v), cx, H * 0.36, 32, fg, .center, true, 0, W * 0.9); t(lbl + " · " + pct, cx, H * 0.36 + 17, 10, mut, .center, true, 2)
        case 12: // Minimal
            let p: F = 18, ly = H - p - 14
            t("AUJOURD'HUI", p, p + 8, 10, mut, .left, true, 2.5); t(grouped(v), p - 2, H * 0.62, 46, fg, .left, true, -2, W - 2 * p)
            x.line(p, ly, W - p, ly, stroke(a(0.15), 1.2)); if f > 0 { x.line(p, ly, p + (W - 2 * p) * f, ly, round(stroke(fg, 2.4))) }
            tl(unit, p, H - p + 2, 11, mut, false); t(sub, W - p, H - p + 2, 11, mut, .right, false)
        case 16: // Aiguille
            let gy = H * 0.6, r = W * 0.36
            for i in 0...40 {
                let q = F.pi * (1 + F(i) / 40), s = i % 5 != 0, L: F = s ? 5 : 10
                x.line(cx + cos(q) * r, gy + sin(q) * r, cx + cos(q) * (r - L), gy + sin(q) * (r - L), stroke(F(i) / 40 <= f ? fg : a(0.12), s ? 1.2 : 2.2))
            }
            let q = F.pi * (1 + f); x.line(cx, gy, cx + cos(q) * r * 0.8, gy + sin(q) * r * 0.8, glow(round(stroke(fg, 2.5)), 6))
            x.circle(cx, gy, 5, fill(fg)); t(grouped(v), cx, H * 0.86, 22, fg, .center, true, 0, W * 0.9)
            t("0", cx - r, gy + 14, 9, mut); t(compact(g), cx + r, gy + 14, 9, mut)
        case 20: // Vague
            let r = W * 0.38, lv = cy + r - 2 * r * f
            var circ = Pth(); circ.circle(cx, cy, r)
            func wave(_ o: F) -> Pth {
                var w = Pth(); w.moveTo(0, H)
                for i in 0...85 { w.lineTo(F(i) * 2, lv + sin(F(i) * 2 / W * 9 + o) * 4) }
                w.lineTo(W, H); w.close(); return w
            }
            x.save(); x.clip(circ); x.rect(CGRect(x: 0, y: 0, width: W, height: H), fill(a(0.05))); x.path(wave(0), fill(a(0.3))); x.path(wave(1.6), fill(fg)); x.restore()
            x.circle(cx, cy, r, stroke(a(0.35), 1.5))
            t(grouped(v), cx, cy + 6, 24, fg); t(pct, cx, cy + 22, 10, fg)
            x.save(); x.clip(circ); x.clip(wave(1.6)); t(grouped(v), cx, cy + 6, 24, inv); t(pct, cx, cy + 22, 10, inv); x.restore()
        case 27: // Étoiles
            let P: [(F, F)] = [(0.18, 0.7), (0.3, 0.48), (0.46, 0.58), (0.58, 0.32), (0.72, 0.44), (0.84, 0.22), (0.7, 0.75), (0.88, 0.62)].map { ($0.0 * W, $0.1 * H) }
            let on = Int((f * 8).rounded())
            for i in 1..<8 { x.line(P[i - 1].0, P[i - 1].1, P[i].0, P[i].1, stroke(i < on ? a(0.7) : a(0.1), 1.2)) }
            for i in 0..<8 { let p = fill(i < on ? fg : a(0.2)); if i < on { _ = glow(p, 6) }; x.circle(P[i].0, P[i].1, i < on ? 3.4 : 2.4, p) }
            t(grouped(v), 16, 30, 20, fg, .left, true, 0, 110); tl("\(on)/8 étoiles", 16, 44, 10, mut, false)
        case 36: // Lune
            let my = H * 0.42, R = W * 0.25; x.circle(cx, my, R, fill(a(0.07)))
            var c0 = Pth(); c0.circle(cx, my, R)
            x.save(); x.clip(c0)
            let ex = R * (1 - 2 * f)
            var lit = Pth(); lit.arcTo(box(cx, my, R, R), -90, 180); lit.arcTo(box(cx, my, max(0.5, abs(ex)), R), 90, ex > 0 ? -180 : 180); lit.close()
            x.path(lit, fill(.rad(cx - R * 0.3, my - R * 0.3, R, [fg, a(0.75)], [0, 1])))
            x.circle(cx + 0.3 * R, my - 0.2 * R, 0.16 * R, fill(0x1F000000)); x.circle(cx - 0.1 * R, my + 0.3 * R, 0.1 * R, fill(0x1F000000)); x.circle(cx + 0.1 * R, my + 0.05 * R, 0.07 * R, fill(0x1F000000)); x.restore()
            x.circle(cx, my, R, stroke(a(0.2), 1))
            t(grouped(v), cx, H - 26, 22, fg, .center, true, 0, W * 0.9); t(f >= 1 ? "PLEINE LUNE" : "LUNE À " + pct, cx, H - 12, 9, mut, .center, true, 2, W * 0.9)
        case 39: // Courbe de la semaine
            let p: F = 18, top: F = 52, bot: F = H - 28, m: F = F(max(g, w7.max() ?? 0)) * 1.1, gy: F = bot - (bot - top) * F(g) / m, dx: F = (W - 2 * p) / 6
            tl(grouped(v), p, 32, 20, fg, true)
            let ds = stroke(a(0.25), 1); ds.dash = [2, 3]; x.line(p, gy, W - p, gy, ds)
            var P: [(F, F)] = []
            for i in 0...ti { let y: F = bot - (bot - top) * F(w7[i]) / m; P.append((p + F(i) * dx, y)) }
            let area: [(F, F)] = P + [(P[ti].0, bot), (p, bot)]
            x.path(.poly(area), fill(.lin(0, top, 0, bot, [a(0.22), a(0)], [0, 1])))
            if ti > 0 { x.path(.poly(P, close: false), glow(round(stroke(fg, 2.4)), 6)) }
            for i in 0...ti { x.circle(P[i].0, P[i].1, i == ti ? 4.5 : 2.5, fill(i == ti ? fg : a(0.4))) }
            for (i, c) in "LMMJVSD".enumerated() { t(String(c), p + F(i) * dx, H - 12, 9, i == ti ? fg : mut) }
        default: // Ticket
            let p: F = 18, ds = stroke(a(0.25), 1); ds.dash = [3, 3]
            t("TICKET DU JOUR", cx, 30, 9, mut, .center, true, 2.5); x.line(p, 42, W - p, 42, ds); x.line(p, H - 46, W - p, H - 46, ds)
            let rows = kc ? [("Kcal", grouped(v)), ("Objectif", sub), ("Séance", wk)] : [("Pas", grouped(v)), ("Distance", sub), ("Calories mangées", grouped(d.kcal)), ("Séance", wk)]
            for (i, r) in rows.enumerated() { let y = kc ? 64 + F(i) * 18 : 60 + F(i) * 15.5; tl(r.0, p, y, 10.5, mut, false); t(r.1, W - p, y, 10.5, fg, .right) }
            t("TOTAL  " + grouped(v), cx, H - 22, 13, fg, .center, true, 1, W * 0.9)
        }
    }

    /// Montagne : le trait avance vers le drapeau avec les pas du jour.
    func sommet(_ W: F) {
        let P: [(F, F)] = [(-0.02, 0.9), (0.16, 0.64), (0.28, 0.72), (0.46, 0.36), (0.57, 0.48), (0.7, 0.26), (0.84, 0.54), (1.02, 0.86)].map { ($0.0 * W, $0.1 * H) }
        let ground: [(F, F)] = P + [(W + 4, H + 4), (-4, H + 4)]
        x.path(.poly(ground), fill(.lin(0, H * 0.26, 0, H, [a(0.13), a(0.04)], [0, 1])))
        x.path(.poly([(W * 0.3, H + 4), (W * 0.62, H * 0.58), (W * 0.78, H * 0.7), (W + 4, H * 0.62), (W + 4, H + 4)]), fill(a(0.04)))
        x.path(.poly(P, close: false), round(stroke(a(0.22), 2)))
        let peak = 5
        var L: F = 0, lens: [F] = [0]
        for i in 1...peak { L += hypot(P[i].0 - P[i - 1].0, P[i].1 - P[i - 1].1); lens.append(L) }
        let goal = L * f
        var e = P[0], done = [P[0]]
        for i in 1...peak {
            if goal >= lens[i] { e = P[i]; done.append(e); continue }
            let q = (goal - lens[i - 1]) / (lens[i] - lens[i - 1])
            e = (P[i - 1].0 + (P[i].0 - P[i - 1].0) * q, P[i - 1].1 + (P[i].1 - P[i - 1].1) * q); done.append(e); break
        }
        x.path(.poly(done, close: false), glow(round(stroke(fg, 3)), 8)); x.circle(e.0, e.1, 5, fill(fg))
        let k = P[peak]; x.line(k.0, k.1, k.0, k.1 - 16, stroke(fg, 1.5)); x.path(.poly([(k.0, k.1 - 16), (k.0 + 10, k.1 - 12), (k.0, k.1 - 8)]), fill(fg))
        let kv = A.look.meals
        if kc || kv != 8 { t(grouped(v), 16, 34, 24, fg, .left, true, 0, W * 0.6); t(unit + " · " + sub, 16, 49, 10.5, mut, .left, false) }
        if !kc && kv > 0 { meals(kv, W) }
    }

    /// Calories mangées sur « Sommet », selon la disposition choisie.
    func meals(_ kv: Int, _ W: F) {
        let n = grouped(d.kcal), gl = "/ " + grouped(d.kcalGoal) + " kcal", q = min(1, F(d.kcal) / F(max(1, d.kcalGoal))), by = H - 16
        let bw: F
        switch kv {
        case 1: bw = tw(n, 20, true) + 4 + tw(gl, 10.5, false)
        case 2: bw = 17 + tw(n, 13, true) + 3 + tw(gl, 10, false)
        case 5: bw = tw(n + " kcal", 12, true) + 30
        case 6: bw = 35 + max(tw(n, 15, true), tw(gl, 9, false))
        default: bw = -1
        }
        let o: F = A.look.right && bw > 0 ? W - 32 - bw : 0
        switch kv {
        case 1: t(n, 16 + o, by, 20, fg, .left); t(gl, 20 + o + tw(n, 20, true), by, 10.5, mut, .left, false)
        case 2: flame(23 + o, by - 5, 13, mut); t(n, 33 + o, by, 13, fg, .left); t(gl, 36 + o + tw(n, 13, true), by, 10, mut, .left, false)
        case 3: flame(21, 61, 11, fg); t(n + " kcal", 30, 65, 9.5, fg, .left, true, 0, W * 0.46 - 28)
        case 4:
            let w = W - 32; rr(16, by - 2, w, 5, 2.5, fill(a(0.12))); rr(16, by - 2, max(5, w * q), 5, 2.5, fill(fg))
            t(n, 16, by - 9, 14, fg, .left); t(gl, 19 + tw(n, 14, true), by - 9, 9.5, mut, .left, false)
        case 5:
            let s = n + " kcal", w = tw(s, 12, true) + 34, lt = T.light || T.bg == "retro"
            rr(12 + o, by - 17, w, 24, 12, fill(lt ? 0xE6FFFFFF : 0xBF141418)); rr(12 + o, by - 17, w, 24, 12, stroke(a(0.14), 1))
            flame(25 + o, by - 5, 12, fg); t(s, 34 + o, by - 1, 12, fg, .left)
        case 6:
            let cx = 30 + o, cy = by - 12; x.circle(cx, cy, 13, stroke(a(0.14), 3.5)); x.arc(box(cx, cy, 13, 13), -90, max(1, q * 360), false, round(stroke(fg, 3.5))); flame(cx, cy, 12, fg)
            t(n, cx + 21, cy + 1, 15, fg, .left); t(gl, cx + 21, cy + 13, 9, mut, .left, false)
        case 7:
            t("kcal", W - 16, by, 10, mut, .right, false); t(n, W - 20 - tw("kcal", 10, false), by, 18, fg, .right)
            t("\(Int((q * 100).rounded())) % de " + grouped(d.kcalGoal), W - 16, by - 21, 9, mut, .right, false)
        default:
            halo(grouped(v), 16, 34, 22, fg, true); halo("pas", 16, 48, 10, mut, false); x.rect(CGRect(x: W * 0.5, y: 18, width: 1, height: 34), fill(a(0.18)))
            halo(n, W * 0.5 + 9, 34, 22, fg, true); halo(gl, W * 0.5 + 9, 48, 10, mut, false)
        }
    }
}
