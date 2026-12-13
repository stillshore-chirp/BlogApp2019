Rack::Attack.cache.store = ActiveSupport::Cache::MemoryStore.new
Rack::Attack.throttle("login", limit: 10, period: 1.minute) do |req|
  req.ip if req.post? && req.path.match?(%r{\A/api/session(?:\.|/|\z)})
end
Rack::Attack.throttle("writes", limit: 90, period: 1.minute) do |req|
  req.ip if req.post? || req.patch? || req.put? || req.delete?
end
