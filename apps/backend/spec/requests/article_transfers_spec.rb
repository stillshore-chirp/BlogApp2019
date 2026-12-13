require "rails_helper"

RSpec.describe "Article transfer", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  def json = response.parsed_body
  def login
    ENV["BLOG_LOCAL_LOGIN"] = SecureRandom.hex(32)
    get "/api/session"
    post "/api/session", params: { credential: ENV.fetch("BLOG_LOCAL_LOGIN") },
      headers: { "X-CSRF-Token" => json.fetch("csrf") }, as: :json
    expect(response).to have_http_status(:ok)
    @headers = { "X-CSRF-Token" => json.fetch("csrf") }
    User.find_by!(operator: true)
  end

  def upload(data, confirmation: nil, path: nil, headers: @headers)
    raw = data.is_a?(String) ? data : JSON.generate(data)
    file = Rack::Test::UploadedFile.new(StringIO.new(raw.b), "application/json", original_filename: "articles.json")
    endpoint = path || (confirmation ? "article_imports" : "article_imports/preview")
    post "/api/#{endpoint}", params: { archive: file, confirmation: }.compact, headers:
  end

  let!(:owner) { login }
  let(:other) { User.create!(username: "別の著者") }
  let(:stamp) { Time.utc(2025, 12, 21, 10, 5, 4, 123456) }
  let(:entry) do
    owner.articles.create!(title: "記録", body: "## 朝\n\n**海**\n[注]: /example", update_note: true,
      created_at: stamp, updated_at: stamp + 1.day).reload
  end
  let(:data) do
    doc = JSON.parse(ArticleTransfer.export(owner, [ entry.id ]))
    doc["entries"].first["key"] = SecureRandom.uuid
    doc
  end

  it "exports selected articles and imports under the destination operator with dates, cover, tags and comments" do
    tag = Tag.create!(name: "朝", description: "独立した説明")
    entry.tags << tag
    picture = Image.ingest!(StringIO.new(Vips::Image.black(48, 24).pngsave_buffer))
    entry.update_columns(image_id: picture.id)
    entry.comments.create!(user: owner, content: "追記", created_at: stamp + 2.days, updated_at: stamp + 2.days)
    owner.articles.create!(title: "対象外", body: "対象外の原稿")
    post "/api/article_exports", params: { article_ids: [ entry.id ] }, headers: @headers, as: :json
    expect(response).to have_http_status(:ok)
    expect(response.headers["Cache-Control"]).to include("no-store")
    doc = JSON.parse(response.body)
    expect(doc.keys).to match_array(%w[format entries])
    expect(doc["entries"].size).to eq(1)
    row = doc["entries"].first
    expect(row.keys).to match_array(%w[key title body cover update_note tags created_at updated_at comments])
    expect(row["comments"].first.keys).to match_array(%w[content created_at updated_at])
    expect(row["key"]).to eq(entry.transfer_key)

    # A different destination with its own operator, numbering and existing tag.
    entry.destroy!
    delete "/api/session", headers: @headers
    owner.update!(operator: false)
    owner.update!(username: "元の筆者")
    destination = login
    upload(doc)
    expect(response).to have_http_status(:ok)
    expect(json["items"].first["existing_id"]).to be_nil
    expect(Article.count).to eq(1)
    expect(Comment.count).to eq(0)
    upload(doc, confirmation: json.fetch("confirmation"))
    expect(response).to have_http_status(:ok)
    expect(json["items"].first["created"]).to be(true)
    copy = Article.find(json["items"].first.fetch("id"))
    expect(copy.user).to eq(destination)
    expect(copy.body).to eq(entry.body)
    expect(copy.created_at).to eq(stamp)
    expect(copy.updated_at).to eq(stamp + 1.day)
    expect(copy.update_note).to be(true)
    expect(copy.tags).to eq([ tag ])
    expect(tag.reload.description).to eq("独立した説明")
    expect(copy.comments.sole).to have_attributes(content: "追記", user: destination, created_at: stamp + 2.days)
    expect(Vips::Image.webpload_buffer(copy.image.data).width).to eq(48)
    copy.update!(title: "公開先で編集")
    upload(doc)
    expect(json["items"].first["existing_id"]).to eq(copy.id)
    upload(doc, confirmation: json.fetch("confirmation"))
    expect(json["items"]).to eq([ { "id" => copy.id, "created" => false } ])
    expect(copy.reload.title).to eq("公開先で編集")
    expect([ Article.count, Comment.count, Image.count ]).to eq([ 2, 1, 2 ])
  end

  it "only adds the new entries of a mixed batch and rejects a stale plan" do
    doc = data
    doc["entries"] << doc["entries"].first.merge("key" => entry.transfer_key, "title" => "変更")
    upload(doc)
    token = json.fetch("confirmation")
    expect { upload(doc, confirmation: token) }.to change(Article, :count).by(1)
    expect(json["items"].pluck("created")).to eq([ true, false ])
    expect(entry.reload.title).to eq("記録")
    expect { upload(doc, confirmation: token) }.not_to change(Article, :count)
    expect(response).to have_http_status(:conflict)
  end

  it "binds the confirmation to the file, session and expiry and checks CSRF" do
    upload(data, path: "article_imports")
    expect(response).to have_http_status(:conflict)
    upload(data)
    token = json.fetch("confirmation")
    changed = data.deep_dup
    changed["entries"].first["body"] = "別の原稿"
    upload(changed, confirmation: token)
    expect(response).to have_http_status(:conflict)
    upload(data, confirmation: token, headers: {})
    expect(response).to have_http_status(:forbidden)
    travel 11.minutes do
      upload(data, confirmation: token)
      expect(response).to have_http_status(:conflict)
    end
    login
    upload(data, confirmation: token)
    expect(response).to have_http_status(:conflict)
    Session.update_all(expires_at: 1.minute.ago)
    upload(data)
    expect(response).to have_http_status(:unauthorized)
    expect(Article.count).to eq(1)
  end

  it "rejects other authors and never reassigns their comments" do
    other_article = other.articles.create!(title: "別の記事", body: "本文")
    entry.comments.create!(user: other, content: "別の筆者の追記")
    [ [ other_article.id ], [ entry.id ], [ entry.id, other_article.id ] ].each do |ids|
      post "/api/article_exports", params: { article_ids: ids }, headers: @headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  it "rejects malformed, unbounded and ambiguous input before any article is written" do
    row = data["entries"].first
    [ { "key" => "bad" }, { "body" => "" }, { "tags" => [ "重複", "重複" ] },
      { "created_at" => "2026-15-01" }, { "cover" => "broken" }, { "user_id" => other.id },
      { "comments" => [ { "content" => "不正" } ] }, { "update_note" => 1 } ].each do |change|
      upload(data.merge("entries" => [ row, row.merge("key" => SecureRandom.uuid).merge(change) ]))
      expect(response).to have_http_status(:unprocessable_content)
    end
    duplicate_field = JSON.generate(data).sub('"format":', '"format":"old","format":')
    [ "invalid", "null", duplicate_field, data.merge("format" => "unknown"), data.merge("entries" => [ row, row ]),
      data.merge("entries" => [ row ] * 9) ].each do |bad|
      upload(bad)
      expect(response).to have_http_status(:unprocessable_content)
    end
    stub_const("ArticleTransfer::MAX_BYTES", 50)
    upload(data)
    expect(response.status).to eq(413)
    expect([ Article.count, Comment.count, Image.count ]).to eq([ 1, 0, 0 ])
  end

  it "rolls back all new articles on an insert conflict" do
    doc = data
    doc["entries"] << doc["entries"].first.merge("key" => SecureRandom.uuid, "tags" => [ "追加" ])
    upload(doc)
    token = json.fetch("confirmation")
    allow(Tag).to receive(:find_or_create_by!).and_raise(ActiveRecord::RecordNotUnique)
    expect { upload(doc, confirmation: token) }.not_to change(Article, :count)
    expect(response).to have_http_status(:conflict)
  end
end
