# Run as the same database role as the web service, including on an existing volume.
db = ApplicationRecord.connection
restricted = db.select_value(<<~SQL)
  SELECT current_user = 'blog_app'
    AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
    AND NOT has_schema_privilege('public', 'CREATE')
    AND NOT has_database_privilege(current_database(), 'CREATE')
    AND NOT has_column_privilege('users', 'operator', 'UPDATE')
    AND NOT has_table_privilege('schema_migrations', 'INSERT')
    AND NOT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user)
    AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'blog_migrate' AND rolcanlogin)
    AND has_table_privilege('articles', 'INSERT')
    AND has_table_privilege('comments', 'INSERT')
    AND has_table_privilege('request_counters', 'UPDATE')
    AND has_sequence_privilege('articles_id_seq', 'USAGE')
  FROM pg_roles WHERE rolname = current_user
SQL
abort "Unexpected runtime permissions" unless restricted
puts "Runtime database role verified."
