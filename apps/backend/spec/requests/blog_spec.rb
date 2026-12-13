require "rails_helper"

RSpec.describe "Blog", type: :request do
  include ActiveSupport::Testing::TimeHelpers
  after { travel_back }

  def json = response.parsed_body
  def csrf = { "X-CSRF-Token" => @csrf }
  def challenge
    get "/api/session"
    expect(response).to have_http_status(:ok)
    @csrf = json.fetch("csrf")
    json.fetch("nonce")
  end

  def sign_in(overrides = {})
    nonce = challenge
    claims = { "email" => "operator@example.invalid", "email_verified" => true, "sub" => "operator-subject",
               "nonce" => nonce }.merge(overrides)
    allow(Google::Auth::IDTokens).to receive(:verify_oidc).with("test-credential", aud: "example-client").and_return(claims)
    post "/api/session", params: { credential: "test-credential" }, headers: csrf, as: :json
    @csrf = json["csrf"] if response.ok?
  end

  let(:author) { User.create!(username: "筆者") }
  let(:entry) { author.articles.create!(title: "旅の記録", body: "本文") }

  it "serves articles and attributed comments without login or guest state" do
    entry.comments.create!(user: author, content: "補足です")
    get "/api/articles/#{entry.id}"
    expect(response).to have_http_status(:ok)
    expect(json.dig("comments", 0, "author", "username")).to eq("筆者")
    expect(json["author"].keys).to match_array(%w[id username profile image_id badge])
    expect(json).not_to have_key("body")
    expect(response.headers["Set-Cookie"]).to be_blank
    expect(Session.count).to eq(0)
  end

  it "derives public summaries from the rendered article and preserves the editing source" do
    original = "## 記録\n\n**春**の[道](https://example.invalid/road) & 花\n\n[参考]: https://example.invalid/book"
    entry.update!(body: original)
    get "/api/articles"
    card = json.fetch("items").first
    expect(card["excerpt"]).to eq("記録 春の道 & 花")
    expect(card["excerpt_html"]).to include("<strong>春</strong>", "/road")
    expect(card["excerpt_html"]).not_to include("/book")
    get "/api/articles/#{entry.id}"
    expect(json["excerpt"]).to eq(card["excerpt"])
    expect(json["html"]).to eq(card["excerpt_html"])
    expect(json).not_to have_key("body")
    sign_in
    get "/api/articles/#{entry.id}"
    expect(json.fetch("body")).to eq(original)
  end

  it "clips formatted cards after parsing the entire document" do
    entry.update!(body: "**#{"花" * 605}**\n\n次の段落")
    get "/api/articles"
    card = json.fetch("items").first
    expect(card["excerpt"].length).to eq(180)
    expect(card["excerpt_html"]).to include("<strong>#{"花" * 597}...</strong>")
    expect(card["excerpt_html"]).not_to include("次の段落")
  end

  it "paginates eight cards and shows independent sidebar rankings with public fields only" do
    entry.update!(update_note: true, body: "**公開**")
    9.times { |i| author.articles.create!(title: "投稿#{i}", body: "本文") }
    entry.comments.create!(user: author, content: "コメント")
    get "/api/articles"
    expect(json.fetch("items").size).to eq(8)
    get "/api/articles", params: { page: 2 }
    expect(json.fetch("items").size).to eq(2)
    expect(json.fetch("items").last.fetch("excerpt_html")).to include("<strong>")
    get "/api/sidebar"
    expect(json.fetch("updates").pluck("id")).to eq([ entry.id ])
    expect(json.fetch("newest").size).to eq(10)
    expect(json.fetch("commented").first).to include("id" => entry.id, "count" => 1)
    expect(json.fetch("newest").first.keys).to match_array(%w[id title created_at])
    get "/api/users/#{author.id}"
    expect(json.dig("comments", 0, "article", "title")).to eq(entry.title)
  end

  it "rejects every visitor mutation with a valid CSRF token and leaves state unchanged" do
    challenge
    comment = entry.comments.create!(user: author, content: "維持")
    paths = { post: %w[articles preview article_exports article_imports/preview article_imports] +
               [ "articles/#{entry.id}/comments", "articles/#{entry.id}/like",
               "users/#{author.id}/follow" ], patch: [ "articles/#{entry.id}", "profile", "tags/1" ],
               delete: [ "articles/#{entry.id}", "articles/#{entry.id}/comments/#{comment.id}",
                        "articles/#{entry.id}/like", "tags/1", "users/#{author.id}/follow" ] }
    paths.each do |verb, urls|
      urls.each do |url|
        public_send(verb, "/api/#{url}", params: { comment: { content: "変更" } }, headers: csrf, as: :json)
        expect(response).to have_http_status(:unauthorized), "#{verb} #{url} status #{response.status}"
      end
    end
    expect(entry.reload.title).to eq("旅の記録")
    expect(comment.reload.content).to eq("維持")
    expect([ Article.count, Comment.count, Like.count, Relationship.count ]).to eq([ 1, 1, 0, 0 ])
  end

  [ { "email_verified" => false }, { "email" => "another@example.invalid" }, { "nonce" => "wrong" },
   { "sub" => "other" } ].each do |claims|
    it "rejects invalid #{claims.keys.first}" do
      sign_in(claims)
      expect(response).to have_http_status(:forbidden)
      expect(Session.count).to eq(0)
      expect(User.where(operator: true)).to be_empty
    end
  end

  it "requires the allowlist even in development-like settings" do
    ENV.delete("BLOG_OWNER_SUB")
    sign_in
    expect(response).to have_http_status(:forbidden)
  end

  it "refuses a missing CSRF token" do
    sign_in
    post "/api/articles", params: { article: { title: "title", body: "post" } }, as: :json
    expect(response).to have_http_status(:forbidden)
    expect(Article.count).to eq(0)
  end

  it "invalidates the server session on logout and rejects replay" do
    sign_in
    expect(response).to have_http_status(:ok)
    cookie = cookies["_blog_session"]
    delete "/api/session", headers: csrf
    expect(response).to have_http_status(:no_content)
    expect(Session.count).to eq(0)
    cookies["_blog_session"] = cookie
    get "/api/session"
    expect(json["user"]).to be_nil
  end

  it "accepts a valid challenge once even if the browser repeats the pre-login cookie" do
    nonce = challenge
    before = cookies["_blog_session"]
    token = @csrf
    allow(Google::Auth::IDTokens).to receive(:verify_oidc).and_return(
      { "nonce" => nonce, "email" => "operator@example.invalid", "email_verified" => true, "sub" => "operator-subject" })
    2.times do
      cookies["_blog_session"] = before
      post "/api/session", params: { credential: "test-credential" }, headers: { "X-CSRF-Token" => token }, as: :json
    end
    expect(response).to have_http_status(:forbidden)
    expect(Session.count).to eq(1)
  end

  it "rejects a malformed payload and a different request origin" do
    sign_in
    post "/api/articles", params: { article: "wrong" }, headers: csrf, as: :json
    expect(response).to have_http_status(:bad_request)
    post "/api/preview", params: { body: "test" }, headers: csrf.merge("Origin" => "https://other.example.invalid"), as: :json
    expect(response).to have_http_status(:forbidden)
    get "/api/articles", params: { page: [ "1" ] }
    expect(response).to have_http_status(:bad_request)
  end

  it "throttles repeated login attempts" do
    travel_to(Time.utc(2026, 1, 1, 0, 0, 1))
    11.times do
      challenge
      post "/api/session", params: { credential: "" }, headers: csrf, as: :json
    end
    expect(response).to have_http_status(:too_many_requests)
    travel 1.minute
    challenge
    post "/api/session", params: { credential: "" }, headers: csrf, as: :json
    expect(response).to have_http_status(:forbidden)
  end

  it "shares counters across stores, rotates windows and ignores untrusted client headers" do
    request = Rack::Request.new("HTTP_X_BLOG_CLIENT_IP" => "127.0.0.1")
    expect(BlogRateLimits.client(request)).to eq("local")
    allow(ENV).to receive(:[]).and_call_original
    allow(ENV).to receive(:[]).with("BLOG_TRUST_PROXY").and_return("1")
    expect(BlogRateLimits.client(request)).to eq("127.0.0.1")
    expect(BlogRateLimits.client(Rack::Request.new({}))).to eq("unknown")
    first = BlogRateLimits.new
    second = BlogRateLimits.new
    expect(first.increment("one", 1, expires_in: 5)).to eq(1)
    expect(second.increment("one", 1, expires_in: 5)).to eq(2)
    expect(second.increment("two", 1, expires_in: 5)).to eq(1)
    expect(RequestCounter.pluck(:bucket)).to all(match(/\A[0-9a-f]{64}\z/))
    RequestCounter.update_all(expires_at: 1.minute.ago)
    expect(first.increment("one", 1, expires_in: 5)).to eq(1)
    expect(RequestCounter.count).to eq(1)
  end

  it "supports tags, filters and owner-only Markdown editing" do
    tag = Tag.create!(name: "日常")
    entry.tags << tag
    get "/api/tags"
    expect(json.fetch("items").first).to include("id" => tag.id, "article_count" => 1)
    get "/api/articles", params: { tag: tag.id }
    expect(json.fetch("total")).to eq(1)
    get "/api/tags/#{tag.id}"
    expect(json).not_to have_key("description")
    sign_in
    patch "/api/tags/#{tag.id}", params: { tag: { description: "**説明**" } }, headers: csrf, as: :json
    expect(json["html"]).to include("<strong>説明</strong>")
    delete "/api/tags/#{tag.id}", headers: csrf
    expect(entry.reload.tags).to be_empty
  end

  it "normalizes a file upload and deletes replaced content" do
    sign_in
    Tempfile.create([ "cover", ".png" ]) do |file|
      file.binmode
      file.write(Vips::Image.black(48, 24).pngsave_buffer)
      file.flush
      upload = Rack::Test::UploadedFile.new(file.path, "image/png")
      patch "/api/profile", params: { profile: { image: upload } }, headers: csrf
      id = json.fetch("image_id")
      get "/api/images/#{id}"
      expect(response.media_type).to eq("image/webp")
      expect(Vips::Image.webpload_buffer(response.body).width).to eq(48)
      patch "/api/profile", params: { profile: { remove_image: true } }, headers: csrf, as: :json
      expect(Image.count).to eq(0)
    end
  end

  it "rejects changes after expiration without mutating existing content" do
    sign_in
    Session.update_all(expires_at: 1.minute.ago)
    delete "/api/articles/#{entry.id}", params: { lock_version: 0 }, headers: csrf, as: :json
    expect(response).to have_http_status(:unauthorized)
    expect(entry.reload.title).to eq("旅の記録")
  end

  it "scopes browser recovery to the authenticated operator across sessions" do
    challenge
    expect(json.fetch("recovery_key")).to be_nil
    sign_in
    key = json.fetch("recovery_key")
    expect(Base64.strict_decode64(key).bytesize).to eq(32)
    expect(json.fetch("user")).not_to have_key("recovery_seed")
    delete "/api/session", headers: csrf
    challenge
    expect(json.fetch("recovery_key")).to be_nil
    sign_in
    expect(json.fetch("recovery_key")).to eq(key)
    Session.update_all(expires_at: 1.minute.ago)
    challenge
    expect(json.fetch("recovery_key")).to be_nil
  end

  it "rejects duplicate creations after a lost response without overwriting the draft" do
    sign_in
    data = { publication: "draft", body: "途中", creation_id: SecureRandom.uuid }
    post "/api/articles", params: { article: data }, headers: csrf, as: :json
    expect(response).to have_http_status(:created)
    expect(json).not_to have_key("creation_id")
    post "/api/articles", params: { article: data.merge(body: "再送") }, headers: csrf, as: :json
    expect(response).to have_http_status(:conflict)
    expect(Article.pluck(:body)).to eq([ "途中" ])
    post "/api/articles", params: { article: data.merge(creation_id: "invalid") }, headers: csrf, as: :json
    expect(response).to have_http_status(:bad_request)
  end

  it "stops honoring expired sessions and removed permissions" do
    sign_in
    ENV["BLOG_OWNER_SUB"] = "new-subject"
    get "/api/session"
    expect(json["user"]).to be_nil
    ENV["BLOG_OWNER_SUB"] = "operator-subject"
    Session.update_all(expires_at: 1.minute.ago)
    get "/api/session"
    expect(json["user"]).to be_nil
  end

  it "previews, creates, updates, and removes a post with comments and tags" do
    sign_in
    owner = User.find_by!(operator: true)
    body = "# 本文\n\n**強調**\n\n<script>無効</script>"
    post "/api/preview", params: { body: }, headers: csrf, as: :json
    preview = json.fetch("html")
    expect(preview).to include("<strong>強調</strong>")
    expect(preview).not_to include("<script")
    post "/api/articles", params: { article: { user_id: author.id, title: "記事", body:, tag_list: "日常, 猫,猫" } }, headers: csrf, as: :json
    expect(response).to have_http_status(:created)
    expect(json["html"]).to eq(preview)
    expect(json["tags"].size).to eq(2)
    expect(json["author"]["id"]).to eq(owner.id)
    url = "/api/articles/#{json['id']}"
    version = json["lock_version"]
    post "#{url}/comments", params: { comment: { user_id: author.id, content: "追記" } }, headers: csrf, as: :json
    expect(json["author"]["id"]).to eq(owner.id)
    get "/api/articles", params: { q: "記事", order: "comments" }
    expect(json["items"].first["comment_count"]).to eq(1)
    patch url, params: { article: { title: "更新", lock_version: version } }, headers: csrf, as: :json
    expect(json["title"]).to eq("更新")
    latest = json.fetch("lock_version")
    patch url, params: { article: { title: "競合", lock_version: version } }, headers: csrf, as: :json
    expect(response).to have_http_status(:conflict)
    delete url, params: { lock_version: latest }, headers: csrf, as: :json
    expect(response).to have_http_status(:no_content)
    expect([ Article.count, Tagging.count, Comment.count ]).to eq([ 0, 0, 0 ])
  end

  it "rejects invalid inputs and rolls back a partially created article" do
    sign_in
    post "/api/articles", params: { article: { title: "記事", body: "本文", tag_list: "a," + "x" * 101 } }, headers: csrf, as: :json
    expect(response).to have_http_status(422)
    expect([ Article.count, Tag.count ]).to eq([ 0, 0 ])
    post "/api/articles/#{entry.id}/comments", params: { comment: { content: "" } }, headers: csrf, as: :json
    expect(response).to have_http_status(422)
    expect(Comment.count).to eq(0)
  end

  it "keeps reactions idempotent and updates the public profile" do
    sign_in
    patch "/api/profile", params: { profile: { username: "日記の筆者", operator: false } }, headers: csrf, as: :json
    expect(json["username"]).to eq("日記の筆者")
    urls = [ "/api/articles/#{entry.id}/like", "/api/users/#{author.id}/follow" ]
    2.times { urls.each { |url| post url, headers: csrf } }
    expect([ Like.count, Relationship.count ]).to eq([ 1, 1 ])
    get "/api/users", params: { followers_of: author.id }
    expect(json["items"].first["username"]).to eq("日記の筆者")
    2.times { urls.each { |url| delete url, headers: csrf } }
    expect([ Like.count, Relationship.count ]).to eq([ 0, 0 ])
  end

  it "retains incomplete drafts privately and dates them on first publication only" do
    sign_in
    post "/api/articles", params: { article: { publication: "draft", tag_list: "準備中", body: "書きかけ" } }, headers: csrf, as: :json
    expect(response).to have_http_status(:created)
    draft = Article.sole
    expect(json).to include("title" => "", "publication" => "draft", "pending_tags" => [ "準備中" ])
    expect(Tag.count).to eq(0)
    get "/api/articles", params: { collection: "draft" }
    expect(json["items"].pluck("id")).to eq([ draft.id ])
    get "/api/articles"
    expect(json["total"]).to eq(0)
    url = "/api/articles/#{draft.id}"
    patch url, params: { article: { publication: "published", lock_version: 0 } }, headers: csrf, as: :json
    expect(response).to have_http_status(422)
    expect(draft.reload.publication).to eq("draft")
    travel 10.minutes
    patch url, params: { article: { title: "完成", publication: "published", lock_version: 0 } }, headers: csrf, as: :json
    expect(response).to have_http_status(:ok)
    expect(draft.reload.created_at).to be_within(1.second).of(Time.current)
    first = draft.created_at
    expect(draft.tags.pluck(:name)).to eq([ "準備中" ])
    %w[private published].each do |state|
      travel 1.minute
      patch url, params: { article: { publication: state, lock_version: draft.lock_version } }, headers: csrf, as: :json
      expect(draft.reload.publication).to eq(state)
      expect(draft.created_at).to eq(first)
    end
    patch url, params: { article: { publication: "draft", lock_version: draft.lock_version } }, headers: csrf, as: :json
    expect(response).to have_http_status(:bad_request)
  end

  it "limits new tags without discarding legacy tags or silently accepting invalid visibility" do
    sign_in
    fields = { title: "記録", body: "本文", tag_list: "1,2,3,4,5,6" }
    post "/api/articles", params: { article: fields }, headers: csrf, as: :json
    expect(response).to have_http_status(422)
    expect(Article.count).to eq(0)
    fields[:tag_list] = "1,2,3,4,5、5"
    post "/api/articles", params: { article: fields.merge(publication: [ "draft" ]) }, headers: csrf, as: :json
    expect(response).to have_http_status(:bad_request)
    post "/api/articles", params: { article: fields }, headers: csrf, as: :json
    expect(response).to have_http_status(:created)
    item = Article.sole
    item.tags << Tag.create!(name: "移行")
    patch "/api/articles/#{item.id}", params: { article: { lock_version: 0, tag_list: "1,2,3,4,5,移行", title: "変更" } }, headers: csrf, as: :json
    expect(response).to have_http_status(:ok)
    expect(item.reload.tags.count).to eq(6)
  end

  it "restricts unpublished entries, associated records and images across every public surface" do
    sign_in
    image = Rack::Test::UploadedFile.new(StringIO.new(Vips::Image.black(48, 24).pngsave_buffer), "image/png", original_filename: "cover.png")
    post "/api/articles", params: { article: { title: "合成タイトル", body: "確認本文", image:, update_note: true } }, headers: csrf
    expect(response).to have_http_status(:created)
    item = Article.sole
    item.comments.create!(content: "合成コメント", user: author)
    item.likes.create!(user: author)
    url = "/api/articles/#{item.id}"
    photo = "/api/images/#{item.image_id}"
    get photo
    expect(Vips::Image.webpload_buffer(response.body).width).to eq(48)
    patch url, params: { article: { publication: "private", tag_list: "新規の分類", lock_version: 0 } }, headers: csrf, as: :json
    expect(response).to have_http_status(:ok)
    expect(json["publication"]).to eq("private")
    expect(item.reload.comments.count).to eq(1)
    get photo
    expect(response.media_type).to eq("image/webp")
    post "/api/article_exports", params: { article_ids: [ item.id ] }, headers: csrf, as: :json
    expect(response).to have_http_status(422)
    get "/api/articles", params: { collection: "private" }
    expect(json["total"]).to eq(1)
    Session.update_all(expires_at: 1.minute.ago)
    [ url, photo ].each do |path|
      get path
      expect(response).to have_http_status(:not_found)
    end
    get "/api/articles", params: { collection: "private" }
    expect(response).to have_http_status(:unauthorized)
    get "/api/users/#{author.id}"
    expect(json).to include("comment_count" => 0, "like_count" => 0, "comments" => [])
    get "/api/users/#{item.user_id}"
    expect(json["article_count"]).to eq(0)
    get "/api/users"
    expect(json["items"].sum { |person| person["article_count"] }).to eq(0)
    get "/api/articles", params: { q: "合成", liked_by: author.id }
    expect(json["total"]).to eq(0)
    get "/api/sidebar"
    expect(json.values).to all(be_empty)
    get "/api/tags"
    expect(json["total"]).to eq(0)
    reset!
    get url
    expect(response).to have_http_status(:not_found)
    get photo
    expect(response).to have_http_status(:not_found)
  end

  it "searches distinct articles by field, escapes wildcards and sorts by activity" do
    entry.tags << Tag.create!(name: "春%_") << Tag.create!(name: "春の記録")
    older = author.articles.create!(title: "春", body: "花", created_at: 3.days.ago, updated_at: 1.day.ago)
    other = author.articles.create!(title: "夏", body: "春", created_at: 4.days.ago, updated_at: 1.day.from_now)
    older.likes.create!(user: author)
    2.times { entry.comments.create!(user: author, content: "追記", created_at: 1.day.ago) }
    other.comments.create!(user: author, content: "新しい追記")
    { "title" => older, "body" => other, "tag" => entry }.each do |field, item|
      get "/api/articles", params: { q: "春", search_in: field }
      expect(json["items"].pluck("id")).to eq([ item.id ])
    end
    get "/api/articles", params: { q: "%_" }
    expect(json["items"].pluck("id")).to eq([ entry.id ])
    { "newest" => entry, "updated" => other, "commented" => other, "comments" => entry, "likes" => older }.each do |order, item|
      get "/api/articles", params: { q: "春", order: }
      expect(json["total"]).to eq(3)
      expect(json["items"].first["id"]).to eq(item.id)
    end
    get "/api/articles", params: { q: "春", order: "likes", liked_by: author.id }
    expect(json["items"].pluck("id")).to eq([ older.id ])
  end

  it "paginates tied comments and follows links from the activity tab" do
    now = Time.current
    notes = 10.times.map { |i| entry.comments.create!(user: author, content: "追記#{i}", created_at: now) }
    url = "/api/articles/#{entry.id}"
    get url
    expect(json).to include("comment_page" => 1, "comment_count" => 10)
    expect(json["comments"].pluck("id")).to eq(notes.first(8).map(&:id))
    get url, params: { page: 2 }
    expect(json["comments"].pluck("id")).to eq(notes.last(2).map(&:id))
    get url, params: { comment: notes.last.id }
    expect(json["comment_page"]).to eq(2)
    notes.first(2).each(&:destroy!)
    get url, params: { page: 2 }
    expect(json["comment_page"]).to eq(1)
    expect(json["comments"].size).to eq(8)
  end

  it "keeps saved articles separate from public likes, author profiles and visitors" do
    url = "/api/articles/#{entry.id}/bookmark"
    challenge
    post url, headers: csrf
    expect(response).to have_http_status(:unauthorized)
    expect(Bookmark.count).to eq(0)
    sign_in
    2.times { post url, headers: csrf }
    expect([ Bookmark.count, Like.count ]).to eq([ 1, 0 ])
    get "/api/articles/#{entry.id}"
    expect(json["bookmarked"]).to be(true)
    get "/api/articles", params: { collection: "bookmarks" }
    expect(json["items"].pluck("id")).to eq([ entry.id ])
    entry.update!(publication: "private")
    get "/api/articles", params: { collection: "bookmarks" }
    expect(json["total"]).to eq(0)
    entry.update!(publication: "published")
    2.times { delete url, headers: csrf }
    expect(Bookmark.count).to eq(0)
    post url, headers: csrf
    delete "/api/session", headers: csrf
    get "/api/articles/#{entry.id}"
    expect(json).not_to have_key("bookmarked")
    get "/api/articles", params: { collection: "bookmarks" }
    expect(response).to have_http_status(:unauthorized)
    entry.destroy!
    expect(Bookmark.count).to eq(0)
  end
end
