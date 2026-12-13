require "ipaddr"

class BlogRateLimits
  # The only supported cache operation is Rack::Attack's fixed-window increment.
  def increment(key, amount, expires_in:)
    raise ArgumentError unless amount == 1
    RequestCounter.increment_window(key, expires_in:)
  end

  def self.client(request)
    # Next.js replaces this private header only in the trusted ingress configuration.
    return "local" unless ENV["BLOG_TRUST_PROXY"] == "1"

    IPAddr.new(request.get_header("HTTP_X_BLOG_CLIENT_IP").to_s).native.to_s
  rescue IPAddr::InvalidAddressError
    "unknown"
  end
end

Rack::Attack.cache.store = BlogRateLimits.new
Rack::Attack.throttle("login", limit: 10, period: 1.minute) do |req|
  BlogRateLimits.client(req) if req.post? && req.path.match?(%r{\A/api/session(?:\.|/|\z)})
end
Rack::Attack.throttle("writes", limit: 90, period: 1.minute) do |req|
  BlogRateLimits.client(req) if req.post? || req.patch? || req.put? || req.delete?
end
