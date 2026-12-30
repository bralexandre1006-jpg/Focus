# Ajoute au projet l'extension FocusWidget (widgets, écran verrouillé, minuteur de repos).
require 'xcodeproj'
pr = Xcodeproj::Project.open('ios/App/App.xcodeproj')
app = pr.targets.find { |t| t.name == 'App' } or abort 'cible App introuvable'
g = pr.main_group.new_group('FocusWidget', 'FocusWidget')
ref = {}
Dir.children('ios/App/FocusWidget').sort.each { |n| ref[n] = g.new_file(n) }
shared = %w[FocusArt.swift FocusCanvas.swift FocusShared.swift]
fonts = ref.keys.grep(/ttf$/)

w = pr.new_target(:app_extension, 'FocusWidget', :ios, '17.0', nil, :swift)
w.add_file_references(ref.values_at('FocusWidget.swift', *shared))
w.add_resources(ref.values_at(*fonts))
w.add_system_frameworks(%w[WidgetKit SwiftUI])
base = app.build_configurations.first.build_settings
w.build_configurations.each do |c|
  c.build_settings.merge!(
    'PRODUCT_BUNDLE_IDENTIFIER' => 'com.alexandre.focus.widget', 'PRODUCT_NAME' => '$(TARGET_NAME)', 'INFOPLIST_FILE' => 'FocusWidget/Info.plist', 'GENERATE_INFOPLIST_FILE' => 'NO',
    'CODE_SIGN_ENTITLEMENTS' => 'App/App.entitlements', 'CODE_SIGN_STYLE' => 'Automatic', 'SWIFT_VERSION' => '5.0', 'TARGETED_DEVICE_FAMILY' => '1', 'SKIP_INSTALL' => 'YES', 'APPLICATION_EXTENSION_API_ONLY' => 'YES',
    'IPHONEOS_DEPLOYMENT_TARGET' => '17.0', 'MARKETING_VERSION' => base['MARKETING_VERSION'] || '1.0', 'CURRENT_PROJECT_VERSION' => base['CURRENT_PROJECT_VERSION'] || '1',
    'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks'])
end

app.add_file_references(ref.values_at(*shared))
app.add_resources(ref.values_at(*fonts))
app.add_dependency(w)
ph = app.new_copy_files_build_phase('Extensions')
ph.symbol_dst_subfolder_spec = :plug_ins
ph.add_file_reference(w.product_reference, true).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
pr.save
