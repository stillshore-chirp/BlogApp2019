# Compare Rails' public routes to the response schemas used by the UI.
require "json"

paths = JSON.parse($stdin.read).fetch("paths")
documented = paths.flat_map { |path, operations| operations.keys.map { |verb| [ verb.upcase, path ] } }
actual = Rails.application.routes.routes.filter_map do |route|
  path = route.path.spec.to_s.delete_suffix("(.:format)")
  next unless path.start_with?("/api/")

  [ route.verb, path.gsub(/:(\w+)/, '{\1}') ]
end
abort "Rails routes and OpenAPI differ" unless actual.sort == documented.sort
puts "Verified #{actual.size} API operations."
