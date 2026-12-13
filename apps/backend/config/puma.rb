threads 1, Integer(ENV.fetch("RAILS_MAX_THREADS", 5))
port Integer(ENV.fetch("PORT", 3001))
environment ENV.fetch("RAILS_ENV", "development")
