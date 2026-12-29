# Ajoute au projet la cible de test ParcoursTests et son schéma « Parcours ». L'app publiée n'est pas touchée.
require 'xcodeproj'
pr = Xcodeproj::Project.open('ios/App/App.xcodeproj')
app = pr.targets.find { |t| t.name == 'App' } or abort 'cible App introuvable'
t = pr.new_target(:ui_test_bundle, 'ParcoursTests', :ios, '16.4', nil, :swift)
t.add_file_references([pr.main_group.new_file(File.expand_path('ParcoursTests.swift', __dir__))])
t.add_dependency(app)
t.build_configurations.each do |c|
  c.build_settings.merge!('TEST_TARGET_NAME' => 'App', 'PRODUCT_BUNDLE_IDENTIFIER' => 'com.alexandre.focus.parcours', 'GENERATE_INFOPLIST_FILE' => 'YES',
                          'SWIFT_VERSION' => '5.0', 'PRODUCT_NAME' => '$(TARGET_NAME)', 'TARGETED_DEVICE_FAMILY' => '1')
end
pr.save
s = Xcodeproj::XCScheme.new
s.add_build_target(app)
s.add_test_target(t)
s.set_launch_target(app)
s.save_as(pr.path, 'Parcours', true)
