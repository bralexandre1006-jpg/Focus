"""Adapte la page web et le projet iOS généré par Capacitor. Usage : prepare.py web|ios"""
import json, os, plistlib, re, shutil, sys, zipfile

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
    # pages propres à Android : montre par Health Connect
    s = s.replace('</head>', '<style>#accWt{display:none!important}</style>\n</head>', 1)
    open(p, 'w', encoding='utf8').write(s)
    json.dump({'appId': 'com.alexandre.focus', 'appName': 'Focus', 'webDir': 'www', 'ios': {'backgroundColor': '#000000', 'contentInset': 'never'}},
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
    if len(sounds) != 5:
        sys.exit(f'sons de repos : {sounds}')

    p = f'{app}/Base.lproj/Main.storyboard'
    s = open(p).read()
    open(p, 'w').write(sub(s, 'customClass="CAPBridgeViewController" customModule="Capacitor"', 'customClass="FocusViewController"'))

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
    open(p, 'w').write(s)


{'web': web, 'ios': ios}[sys.argv[1]]()
