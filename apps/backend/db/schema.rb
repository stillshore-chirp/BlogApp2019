# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_13_131000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "articles", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "image_id"
    t.string "title", limit: 100, null: false
    t.text "body", null: false
    t.boolean "update_note", default: false, null: false
    t.integer "lock_version", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.uuid "transfer_key", default: -> { "gen_random_uuid()" }, null: false
    t.string "publication", default: "published", null: false
    t.boolean "published_once", default: true, null: false
    t.text "pending_tags", default: [], null: false, array: true
    t.uuid "creation_id"
    t.index ["created_at", "id"], name: "index_articles_on_created_at_and_id"
    t.index ["creation_id"], name: "index_articles_on_creation_id", unique: true
    t.index ["image_id"], name: "index_articles_on_image_id"
    t.index ["transfer_key"], name: "index_articles_on_transfer_key", unique: true
    t.index ["user_id"], name: "index_articles_on_user_id"
    t.check_constraint "publication::text = ANY (ARRAY['published'::character varying::text, 'private'::character varying::text, 'draft'::character varying::text])", name: "valid_publication"
  end

  create_table "bookmarks", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "article_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["article_id"], name: "index_bookmarks_on_article_id"
    t.index ["user_id", "article_id"], name: "index_bookmarks_on_user_id_and_article_id", unique: true
    t.index ["user_id"], name: "index_bookmarks_on_user_id"
  end

  create_table "comments", force: :cascade do |t|
    t.bigint "article_id", null: false
    t.bigint "user_id", null: false
    t.text "content", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["article_id", "created_at"], name: "index_comments_on_article_id_and_created_at"
    t.index ["article_id"], name: "index_comments_on_article_id"
    t.index ["user_id"], name: "index_comments_on_user_id"
  end

  create_table "images", force: :cascade do |t|
    t.binary "data", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.check_constraint "octet_length(data) >= 1 AND octet_length(data) <= 2097152", name: "bounded_image"
  end

  create_table "likes", force: :cascade do |t|
    t.bigint "article_id", null: false
    t.bigint "user_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["article_id", "user_id"], name: "index_likes_on_article_id_and_user_id", unique: true
    t.index ["article_id"], name: "index_likes_on_article_id"
    t.index ["user_id"], name: "index_likes_on_user_id"
  end

  create_table "login_receipts", force: :cascade do |t|
    t.string "digest", null: false
    t.datetime "created_at", null: false
    t.index ["created_at"], name: "index_login_receipts_on_created_at"
    t.index ["digest"], name: "index_login_receipts_on_digest", unique: true
  end

  create_table "relationships", force: :cascade do |t|
    t.bigint "follower_id", null: false
    t.bigint "following_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["follower_id", "following_id"], name: "index_relationships_on_follower_id_and_following_id", unique: true
    t.index ["follower_id"], name: "index_relationships_on_follower_id"
    t.index ["following_id"], name: "index_relationships_on_following_id"
  end

  create_table "request_counters", force: :cascade do |t|
    t.string "bucket", limit: 64, null: false
    t.bigint "hits", null: false
    t.datetime "expires_at", null: false
    t.index ["bucket"], name: "index_request_counters_on_bucket", unique: true
    t.index ["expires_at"], name: "index_request_counters_on_expires_at"
  end

  create_table "sessions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "identity", null: false
    t.string "digest", null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["digest"], name: "index_sessions_on_digest", unique: true
    t.index ["expires_at"], name: "index_sessions_on_expires_at"
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "taggings", force: :cascade do |t|
    t.bigint "tag_id", null: false
    t.bigint "article_id", null: false
    t.index ["article_id", "tag_id"], name: "index_taggings_on_article_id_and_tag_id", unique: true
    t.index ["article_id"], name: "index_taggings_on_article_id"
    t.index ["tag_id"], name: "index_taggings_on_tag_id"
  end

  create_table "tags", force: :cascade do |t|
    t.string "name", null: false
    t.text "description", default: "", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["name"], name: "index_tags_on_name", unique: true
  end

  create_table "users", force: :cascade do |t|
    t.string "username", limit: 100, null: false
    t.text "profile", default: "", null: false
    t.bigint "image_id"
    t.boolean "operator", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.uuid "recovery_seed", default: -> { "gen_random_uuid()" }, null: false
    t.index ["image_id"], name: "index_users_on_image_id"
    t.index ["operator"], name: "index_users_on_operator", unique: true, where: "operator"
    t.index ["username"], name: "index_users_on_username", unique: true
  end

  add_foreign_key "articles", "images"
  add_foreign_key "articles", "users"
  add_foreign_key "bookmarks", "articles"
  add_foreign_key "bookmarks", "users"
  add_foreign_key "comments", "articles"
  add_foreign_key "comments", "users"
  add_foreign_key "likes", "articles"
  add_foreign_key "likes", "users"
  add_foreign_key "relationships", "users", column: "follower_id"
  add_foreign_key "relationships", "users", column: "following_id"
  add_foreign_key "sessions", "users"
  add_foreign_key "taggings", "articles"
  add_foreign_key "taggings", "tags"
  add_foreign_key "users", "images"
end
