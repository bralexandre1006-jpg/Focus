"""Adapte la page web et le projet iOS généré par Capacitor. Usage : prepare.py web|ios|ia"""
import json, os, plistlib, re, shutil, sys, wave, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def sub(s, a, b):
    if s.count(a) != 1:
        sys.exit(f"prepare.py : {s.count(a)} fois au lieu de 1 : {a[:80]}")
    return s.replace(a, b)


def web():
    p = 'www/index.html'
    s = open(p, encoding='utf8').read()
    # iOS donne directement le total de chaque jour : un pas de plus = on relit ce total
    s = sub(s, "m => onSensorTotal(m.total, m.bootTime)", "() => syncRecording()")
    s = s.replace('Health Connect', 'Apple Santé').replace('Santé Connect', 'Apple Santé').replace("l\\'app Android", "l\\'app")
    s = sub(s, "  ['widget','Widget Android','Pas et calories sur l\\'écran d\\'accueil'],\n", '')
    s = sub(s, 'Google ML Kit', 'AVFoundation (Apple)')
    s = sub(s, "'Capteur + Google'", "'iPhone + Apple Santé'")
    s = sub(s, "Autorise l\\'activité physique", "Autorise Mouvements et forme")
    s = sub(s, "Autorise les notifications et l'activité physique.", "Autorise les notifications et la lecture de tes pas.")
    # nouveautés : rien sur les widgets ni sur Android
    s = sub(s, 'const FEATS = [', "CHANGELOG.forEach(c => { c.items = c.items.filter(t => !/widget|android|mi fitness|montre connect/i.test(t)); });\nconst FEATS = [")
    s = sub(s, 'const FEATS = [', "CHANGELOG[0].items.unshift('Widgets : appui long sur l\\'écran d\\'accueil, puis ajoute « Focus ». 12 styles, 17 thèmes, et une version pour l\\'écran verrouillé', 'Le temps de repos s\\'affiche sur l\\'écran verrouillé et dans l\\'île');\nconst FEATS = [")
    # couleur choisie dans les réglages, pour le minuteur de l'écran verrouillé
    s = sub(s, 'P.StepCounter.setWidget({ steps:', "P.StepCounter.setWidget({ accent: getComputedStyle(document.body).getPropertyValue('--acc').trim(), steps:")
    # un rappel de tous les jours = une seule alerte (iOS en garde 64 au plus)
    s = sub(s, "      daysTo.forEach(dIdx => list.push(", "      if (daysTo.length === 7) list.push({ id: 1000 + ri*10, title:'Focus', body: r.label || 'Remplis ta journée', schedule:{ on:{ hour:h, minute:m } } });\n      else daysTo.forEach(dIdx => list.push(")
    # les sons de l'app se mélangent à la musique au lieu de la couper
    s = sub(s, "    AC ||= new (window", "    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}\n    AC ||= new (window")
    # pages propres à Android : montre par Health Connect ; appui long sans menu ni loupe d'iOS
    s = s.replace('</head>', '<style>#accWt{display:none!important}*{-webkit-touch-callout:none}</style>\n</head>', 1)
    open(p, 'w', encoding='utf8').write(s)
    json.dump({'appId': 'com.alexandre.focus', 'appName': 'Focus', 'webDir': 'www', 'ios': {'backgroundColor': '#000000', 'contentInset': 'never'},
               'plugins': {'Keyboard': {'resize': 'native', 'style': 'DARK'}}},
              open('capacitor.config.json', 'w'), indent=2)


def ios():
    app = 'ios/App/App'
    shutil.copy(f'{HERE}/FocusPlugins.swift', app)
    shutil.copy(f'{HERE}/App.entitlements', app)
    shutil.copy(f'{HERE}/AppIcon.png', f'{app}/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
    with zipfile.ZipFile(f'{ROOT}/icones-focus.zip') as z:
        for n in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'):
            open(f'{app}/Assets.xcassets/Splash.imageset/{n}', 'wb').write(z.read('splash.png'))
    sounds = []
    with zipfile.ZipFile(f'{ROOT}/widget-res.zip') as z:
        for n in z.namelist():
            if re.fullmatch(r'res/raw/rest_\w+\.wav', n):
                sounds.append(os.path.basename(n))
                open(f'{app}/{sounds[-1]}', 'wb').write(z.read(n))
    wdg = 'ios/App/FocusWidget'
    os.makedirs(wdg, exist_ok=True)
    for n in ('FocusArt.swift', 'FocusCanvas.swift', 'FocusShared.swift', 'FocusWidget.swift'):
        shutil.copy(f'{HERE}/{n}', wdg)
    with zipfile.ZipFile(f'{ROOT}/widget-res.zip') as z:
        for n in ('jakarta700.ttf', 'jakarta800.ttf'):
            open(f'{wdg}/{n}', 'wb').write(z.read(f'assets/fonts/{n}'))
    plistlib.dump({
        'CFBundleDevelopmentRegion': 'fr', 'CFBundleDisplayName': 'Focus', 'CFBundleExecutable': '$(EXECUTABLE_NAME)', 'CFBundleIdentifier': '$(PRODUCT_BUNDLE_IDENTIFIER)',
        'CFBundleInfoDictionaryVersion': '6.0', 'CFBundleName': '$(PRODUCT_NAME)', 'CFBundlePackageType': 'XPC!',
        'CFBundleShortVersionString': '$(MARKETING_VERSION)', 'CFBundleVersion': '$(CURRENT_PROJECT_VERSION)',
        'NSExtension': {'NSExtensionPointIdentifier': 'com.apple.widgetkit-extension'},
        'NSMotionUsageDescription': 'Focus compte tes pas de la journée.',
        'NSHealthShareUsageDescription': 'Focus lit tes pas dans Apple Santé pour ses widgets.',
    }, open(f'{wdg}/Info.plist', 'wb'))
    if len(sounds) != 5:
        sys.exit(f'sons de repos : {sounds}')
    with wave.open(f'{app}/rest_vibre.wav', 'wb') as w:
        w.setparams((1, 2, 22050, 0, 'NONE', ''))
        w.writeframes(b'\0' * 22050)
    sounds.append('rest_vibre.wav')

    p = f'{app}/Base.lproj/Main.storyboard'
    s = open(p).read()
    open(p, 'w').write(sub(s, 'customClass="CAPBridgeViewController" customModule="Capacitor"', 'customClass="FocusViewController"'))

    # Capacitor crée la fenêtre ici et ignore le storyboard : sans ça, aucun module de Focus n'est chargé
    p = f'{app}/SceneDelegate.swift'
    s = open(p).read()
    open(p, 'w').write(sub(s, 'rootViewController = CAPBridgeViewController()', 'rootViewController = FocusViewController()'))

    p = f'{app}/Info.plist'
    d = plistlib.load(open(p, 'rb'))
    d.update({
        'CFBundleDevelopmentRegion': 'fr',
        'UIStatusBarStyle': 'UIStatusBarStyleLightContent',
        'UIRequiredDeviceCapabilities': ['arm64'],
        'UISupportedInterfaceOrientations': ['UIInterfaceOrientationPortrait'],
        'UIFileSharingEnabled': True,
        'LSSupportsOpeningDocumentsInPlace': True,
        'ITSAppUsesNonExemptEncryption': False,
        'NSSupportsLiveActivities': True,
        'NSMotionUsageDescription': "Focus compte tes pas de la journée.",
        'NSHealthShareUsageDescription': "Focus lit tes pas et tes pesées dans Apple Santé pour remplir ta journée.",
        'NSCameraUsageDescription': "Focus utilise l'appareil photo pour scanner les codes-barres et les tableaux nutritionnels.",
        'NSPhotoLibraryUsageDescription': "Focus peut utiliser une photo que tu choisis.",
        'NSPhotoLibraryAddUsageDescription': "Focus peut enregistrer l'image de ton bilan.",
    })
    plistlib.dump(d, open(p, 'wb'))

    p = 'ios/App/App.xcodeproj/project.pbxproj'
    s = open(p).read()
    files = [('FocusPlugins.swift', 'sourcecode.swift', 'Sources')] + [(n, 'audio.wav', 'Resources') for n in sorted(sounds)]
    for i, (n, kind, phase) in enumerate(files):
        ref, bld = f'F0C0500000000000000000{i:02X}', f'F0C0600000000000000000{i:02X}'
        s = sub(s, '/* End PBXFileReference section */', f'\t\t{ref} /* {n} */ = {{isa = PBXFileReference; lastKnownFileType = {kind}; path = {n}; sourceTree = "<group>"; }};\n/* End PBXFileReference section */')
        s = sub(s, '/* End PBXBuildFile section */', f'\t\t{bld} /* {n} in {phase} */ = {{isa = PBXBuildFile; fileRef = {ref} /* {n} */; }};\n/* End PBXBuildFile section */')
        s = sub(s, '\t\t\t\t504EC3071FED79650016851F /* AppDelegate.swift */,\n', f'\t\t\t\t504EC3071FED79650016851F /* AppDelegate.swift */,\n\t\t\t\t{ref} /* {n} */,\n')
        head = 'isa = PBX%sBuildPhase;\n\t\t\tbuildActionMask = 2147483647;\n\t\t\tfiles = (\n' % phase
        s = sub(s, head, head + f'\t\t\t\t{bld} /* {n} in {phase} */,\n')
    if s.count('INFOPLIST_FILE = App/Info.plist;') != 2:
        sys.exit('INFOPLIST_FILE introuvable')
    s = s.replace('INFOPLIST_FILE = App/Info.plist;', 'CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n\t\t\t\tINFOPLIST_FILE = App/Info.plist;')
    s = s.replace('TARGETED_DEVICE_FAMILY = "1,2";', 'TARGETED_DEVICE_FAMILY = 1;')
    # couleurs et mises en page de Focus : iOS 16.4 au moins
    s, n = re.subn(r'IPHONEOS_DEPLOYMENT_TARGET = [\d.]+;', 'IPHONEOS_DEPLOYMENT_TARGET = 16.4;', s)
    if not n:
        sys.exit('IPHONEOS_DEPLOYMENT_TARGET introuvable')
    open(p, 'w').write(s)


def ia():
    # Mêmes clés que l'APK, prises dans les GitHub Secrets
    p = 'ios/App/App/public/index.html'
    s = open(p, encoding='utf8').read()
    for k in ('GEMINI_KEY', 'ANTHROPIC_KEY'):
        if os.environ.get(k):
            s = sub(s, f'__{k}__', os.environ[k])
    open(p, 'w', encoding='utf8').write(s)


{'web': web, 'ios': ios, 'ia': ia}[sys.argv[1]]()
