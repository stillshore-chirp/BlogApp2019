Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.consider_all_requests_local = false
  config.force_ssl = true
  config.log_level = :warn
  config.active_record.dump_schema_after_migration = false
  # Rails checks both the private service name and the forwarded public host.
  config.hosts = [ ENV.fetch("BLOG_HOST"), "backend" ]
  raise "Invalid host" unless config.hosts.first.match?(/\A[a-z0-9.-]+\z/i)
  raise "Missing signing key" unless ENV.fetch("SECRET_KEY_BASE", "").bytesize >= 64
  raise "Development authentication forbidden" if ENV["BLOG_LOCAL_LOGIN"].present?
  %w[GOOGLE_CLIENT_ID BLOG_OWNER_SUB BLOG_OWNER_EMAIL].each do |key|
    raise "Configure operator identity" if ENV[key].blank?
  end
end
