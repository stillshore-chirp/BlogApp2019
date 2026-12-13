abort "Use a local development database" unless Rails.env.development? &&
  ActiveRecord::Base.connection_db_config.database == "blog_development"
begin
  ActiveRecord::Base.logger = nil
  importer = LegacyImport.new(root: "/migration", owner_id: ENV.fetch("IMPORT_OWNER_ID"))
  result = importer.run(apply: ENV["IMPORT_MODE"] == "apply")
  puts "Import status: #{result}"
rescue LegacyImport::Invalid, ArgumentError, TypeError, KeyError
  abort "Import stopped. Check snapshot format, ownership, references, file availability and destination."
end
