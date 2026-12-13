BEGIN;
GRANT SELECT ON schema_migrations, ar_internal_metadata TO blog_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON articles, tags, taggings, request_counters TO blog_app;
GRANT SELECT, INSERT, DELETE ON bookmarks, comments, images, likes, login_receipts, relationships, sessions TO blog_app;
GRANT SELECT, INSERT, UPDATE (username, profile, image_id, updated_at) ON users TO blog_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO blog_app;
COMMIT;
