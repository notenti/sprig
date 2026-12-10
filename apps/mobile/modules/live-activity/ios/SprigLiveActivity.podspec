Pod::Spec.new do |s|
  s.name           = 'SprigLiveActivity'
  s.version        = '1.0.0'
  s.summary        = 'The nursing Live Activity, started and updated from the app'
  s.author         = ''
  s.homepage       = 'https://github.com/notenti/sprig'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '26.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
