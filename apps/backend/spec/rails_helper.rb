ENV["RAILS_ENV"] = "test"
abort "Test database must be isolated" if ENV.key?("DATABASE_URL")
require_relative "support/line_coverage"
require_relative "../config/environment"
require "rspec/rails"

abort "Unexpected test database" unless Rails.env.test? && ActiveRecord::Base.connection_db_config.database == "blog_test"

RSpec.configure do |config|
  config.use_transactional_fixtures = true
  config.before do
    Rack::Attack.cache.store.clear
  end
  config.around do |example|
    saved = ENV.to_h.slice("GOOGLE_CLIENT_ID", "BLOG_OWNER_SUB", "BLOG_OWNER_EMAIL", "BLOG_LOCAL_LOGIN")
    ENV.delete("BLOG_LOCAL_LOGIN")
    ENV.update("GOOGLE_CLIENT_ID" => "example-client", "BLOG_OWNER_SUB" => "operator-subject",
      "BLOG_OWNER_EMAIL" => "operator@example.invalid")
    example.run
  ensure
    %w[GOOGLE_CLIENT_ID BLOG_OWNER_SUB BLOG_OWNER_EMAIL BLOG_LOCAL_LOGIN].each { |key| ENV.delete(key) }
    ENV.update(saved)
  end
end
