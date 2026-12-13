require "rails_helper"
require "tmpdir"

RSpec.describe LegacyImport do
  let(:time) { "2019-09-01 13:25:42.123456" }
  let(:timestamps) { { created_at: time, updated_at: time } }
  let(:tables) do
    {
      users: [
        { id: 11, username: "旧著者", profile: nil, image: nil, **timestamps },
        { id: 15, username: "過去の読者", profile: "紹介", image: nil, **timestamps }
      ],
      articles: [ { id: 20, user_id: 11, title: "記録", body: "本文", article_picture: "cover.png", update_note: 1, **timestamps } ],
      comments: [ { id: 30, user_id: 15, article_id: 20, content: "コメント", **timestamps } ],
      tags: [ { id: 32, name: "技術", description: "説明" } ],
      taggings: [ { id: 33, tag_id: 32, taggable_type: "Article", taggable_id: 20, context: "tags",
                    tagger_id: nil, tagger_type: nil, created_at: time } ],
      likes: [ { id: 34, user_id: 15, article_id: 20, comment_id: nil, **timestamps } ],
      relationships: [ { id: 35, follower_id: 15, following_id: 11, **timestamps } ]
    }
  end

  around do |example|
    Dir.mktmpdir do |root|
      @root = Pathname(root).realpath
      @cover = @root.join("uploads/article/article_picture/20/cover.png")
      @cover.dirname.mkpath
      @cover.binwrite(Vips::Image.black(32, 32).pngsave_buffer)
      example.run
    end
  end

  def migrate(owner: 11, apply: true)
    @root.join("snapshot.json").write(JSON.generate(format: 1, tables:))
    described_class.new(root: @root, owner_id: owner).run(apply:)
  end

  it "rehearses without persisting data, preserves IDs and ownership, then verifies an identical rerun" do
    expect(migrate(apply: false)).to eq(:checked)
    expect([ User.count, Article.count, Image.count ]).to eq([ 0, 0, 0 ])
    expect(migrate).to eq(:imported)
    expect(migrate).to eq(:unchanged)
    expect(User.where(operator: true).pluck(:id)).to eq([ 11 ])
    article = Article.find(20)
    expect(article.user.username).to eq("旧著者")
    expect(article.comments.first.user.username).to eq("過去の読者")
    expect(article.created_at.utc.iso8601(6)).to eq("2019-09-01T13:25:42.123456Z")
    expect(article.tags.first.description).to eq("説明")
    expect(article.image.data.bytesize).to be_positive
    expect(article.likes.first.user_id).to eq(15)
    expect(article.user.follower_links.first.follower_id).to eq(15)
    expect(article.user.articles.create!(title: "新規", body: "本文").id).to eq(21)
  end

  it "refuses to overwrite a newer record" do
    migrate
    Article.find(20).update!(title: "更新")
    expect { migrate }.to raise_error(LegacyImport::Invalid)
    expect(Article.find(20).title).to eq("更新")
  end

  it "rejects missing references without leaving a partial import" do
    tables[:comments].first[:user_id] = 88
    expect { migrate }.to raise_error(LegacyImport::Invalid)
    expect([ User.count, Article.count, Image.count ]).to eq([ 0, 0, 0 ])
  end

  it "does not import additional identity fields or grant rights to a missing owner" do
    expect { migrate(owner: 77) }.to raise_error(LegacyImport::Invalid)
    tables[:users].first[:operator] = true
    expect { migrate }.to raise_error(LegacyImport::Invalid)
    expect(User.count).to eq(0)
  end

  it "preserves unsupported records for manual reconciliation" do
    tables[:likes].first[:comment_id] = 30
    expect { migrate }.to raise_error(LegacyImport::Invalid)
    expect(Like.count).to eq(0)
  end

  it "refuses a symlink or a missing file" do
    @cover.rename(@cover.dirname.join("other.png"))
    expect { migrate }.to raise_error(LegacyImport::Invalid)
    @cover.make_symlink("other.png")
    expect { migrate }.to raise_error(LegacyImport::Invalid)
    expect(User.count).to eq(0)
  end
end
