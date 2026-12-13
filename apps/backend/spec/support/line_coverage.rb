require "coverage"
Coverage.start(lines: true)

RSpec.configure do |config|
  config.after(:suite) do
    Rails.application.eager_load!
    root = Rails.root.join("app").to_s + "/"
    lines = Coverage.result.filter_map do |path, data|
      data.fetch(:lines).compact if path.start_with?(root)
    end.flatten
    abort "Application coverage missing" if lines.empty?
    ratio = lines.count(&:positive?) * 100.0 / lines.size
    puts format("Application line coverage %.2f%%", ratio)
    raise "Line coverage below 80%" if ratio < 80
  end
end
