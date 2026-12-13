abort "Expected a disposable test database" unless Rails.env.test? &&
  ActiveRecord::Base.connection_db_config.database == "blog_test" && User.none?

user = User.create!(username: "復元確認")
image = Image.ingest!(StringIO.new(Vips::Image.black(24, 24).pngsave_buffer))
article = user.articles.create!(title: "復元試験", body: "サンプル", image:)
article.comments.create!(user:, content: "コメント")
article.tags << Tag.create!(name: "テスト")
