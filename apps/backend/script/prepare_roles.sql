-- Run only against the dedicated Compose database, via the local admin socket.
BEGIN;
DO $$
DECLARE
  target text;
BEGIN
  IF current_database() NOT IN ('blog_development', 'blog_test', 'blog_production') THEN
    RAISE EXCEPTION 'Unexpected preparation target';
  END IF;

  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'blog_migrate') THEN
    CREATE ROLE blog_migrate NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'blog_app') THEN
    CREATE ROLE blog_app LOGIN;
  END IF;
  IF EXISTS (
    SELECT FROM pg_roles r WHERE rolname IN ('blog_app', 'blog_migrate')
      AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls
           OR EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid))
  ) THEN
    RAISE EXCEPTION 'Unexpected role capabilities';
  END IF;

  -- Upgrade only the tables created by the previous launcher. Ownership of
  -- sequences owned by columns follows their tables.
  FOR target IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tableowner = 'blog'
      AND tablename IN ('schema_migrations', 'ar_internal_metadata', 'articles', 'bookmarks', 'comments',
                        'images', 'likes', 'login_receipts', 'relationships', 'sessions',
                        'taggings', 'tags', 'users')
  LOOP
    EXECUTE format('ALTER TABLE public.%I OWNER TO blog_migrate', target);
  END LOOP;
END $$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO blog_migrate;
GRANT USAGE ON SCHEMA public TO blog_app;
COMMIT;
