class RequestCounter < ApplicationRecord
  def self.increment_window(key, expires_in:)
    # Rack::Attack includes the period in its key. Store only a keyed digest.
    bucket = OpenSSL::HMAC.hexdigest("SHA256", Rails.application.secret_key_base, key)
    where(expires_at: ...Time.current).delete_all
    upsert({ bucket:, hits: 1, expires_at: expires_in.seconds.from_now },
      unique_by: :bucket, on_duplicate: Arel.sql("hits = request_counters.hits + 1"),
      returning: %w[hits]).rows.first.first
  end
end
