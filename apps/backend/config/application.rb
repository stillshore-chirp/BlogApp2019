require_relative "boot"
require "rails"
require "active_support/core_ext/numeric/time"
require "active_model/railtie"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"
require "action_dispatch"
require "nokogiri"
Bundler.require(*Rails.groups)

module Blog
  class Application < Rails::Application
    config.load_defaults 8.1
    config.time_zone = "Tokyo"
    config.session_store :cookie_store, key: "_blog_session", httponly: true,
      same_site: :lax, secure: Rails.env.production?, expire_after: 12.hours
    config.action_controller.forgery_protection_origin_check = true
    config.action_controller.allow_forgery_protection = true
    config.filter_parameters += %i[password secret token credential cookie authorization email
      sub name body content title profile description image tag_list tags q archive confirmation transfer_key]
    config.active_record.verbose_query_logs = false
    config.active_record.dump_schema_after_migration = false if ENV["BLOG_READ_ONLY"] == "1"
    config.logger = ActiveSupport::TaggedLogging.logger($stdout)
    config.log_level = :warn
    config.log_tags = [ :request_id ]
    config.action_dispatch.default_headers.merge!(
      "Content-Security-Policy" => "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      "Referrer-Policy" => "no-referrer",
      "X-Content-Type-Options" => "nosniff"
    )
    config.middleware.use Rack::Attack
  end
end
