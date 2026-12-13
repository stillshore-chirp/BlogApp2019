abort "Expected a disposable test database" unless Rails.env.test? &&
  ActiveRecord::Base.connection_db_config.database == "blog_test" && User.none?

user = User.create!(username: "復元確認")
Session.create!(user:, identity: SecureRandom.hex(32), digest: SecureRandom.hex(32), expires_at: 1.hour.from_now)
image = Image.ingest!(StringIO.new(Vips::Image.black(24, 24).pngsave_buffer))
article = user.articles.create!(title: "復元試験", body: "サンプル", image:)
article.comments.create!(user:, content: "コメント")
article.tags << Tag.create!(name: "テスト")
user.bookmarks.create!(article:)
user.articles.create!(publication: "draft", published_once: false, title: "", body: "下書きの原稿", pending_tags: [ "未公開の分類" ])
user.articles.create!(publication: "private", published_once: false, title: "保存用の記事", body: "保存用の内容")
