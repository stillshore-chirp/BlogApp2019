require "base64"
require "time"

# Only the operator's own publications travel between installations.
class ArticleTransfer
  FORMAT = "blogapp2019-articles-v1".freeze
  MAX_BYTES = 12.megabytes
  MAX_ARTICLES = 8
  MAX_COMMENTS = 1_000

  class Invalid < StandardError; end
  class TooLarge < Invalid; end
  class Attribution < Invalid; end
  class Changed < Invalid; end

  def self.export(owner, ids)
    raise Invalid unless ids.is_a?(Array) && ids.size.between?(1, MAX_ARTICLES) &&
      ids.uniq == ids && ids.all? { |id| id.is_a?(Integer) && id.between?(1, 2**53 - 1) }

    Article.transaction do
      articles = owner.articles.published.where(id: ids).order(:created_at, :id).lock.to_a
      raise Attribution unless articles.size == ids.size
      raise TooLarge if Comment.where(article_id: ids).count > MAX_COMMENTS

      entries = articles.map do |article|
        comments = article.comments.order(:created_at, :id).map do |comment|
          raise Attribution unless comment.user_id == owner.id
          timestamps(comment).merge(content: comment.content)
        end
        timestamps(article).merge(
          key: article.transfer_key, title: article.title, body: article.body,
          update_note: article.update_note, tags: article.tags.order(:id).pluck(:name),
          cover: article.image && Base64.strict_encode64(article.image.data),
          comments:
        )
      end
      json = JSON.generate(format: FORMAT, entries:)
      raise TooLarge if json.bytesize > MAX_BYTES
      json
    end
  end

  def self.timestamps(record)
    { created_at: record.created_at.utc.iso8601(6), updated_at: record.updated_at.utc.iso8601(6) }
  end
  private_class_method :timestamps

  def initialize(owner, upload, session_key)
    raise Invalid unless upload.is_a?(ActionDispatch::Http::UploadedFile)
    raise TooLarge if upload.size > MAX_BYTES
    raw = upload.read(MAX_BYTES + 1)
    raise Invalid unless raw && raw.force_encoding("UTF-8").valid_encoding?
    raise TooLarge if raw.bytesize > MAX_BYTES

    data = JSON.parse(raw, max_nesting: 6, allow_duplicate_key: false)
    fields!(data, %w[format entries])
    rows = data["entries"]
    raise Invalid unless data["format"] == FORMAT && rows.is_a?(Array) && rows.size.between?(1, MAX_ARTICLES)

    @owner = owner
    @session_key = session_key
    @digest = Digest::SHA256.hexdigest(raw)
    @remaining_comments = MAX_COMMENTS
    @entries = rows.map { |row| parse_entry(row) }
    @keys = @entries.map { |entry| entry.fetch(:transfer_key) }
    raise Invalid unless @keys.uniq == @keys
  rescue JSON::ParserError, ArgumentError, EncodingError, Image::Invalid
    raise Invalid, "Invalid article file", cause: nil
  end

  def preview
    existing = destinations
    items = @entries.map do |entry|
      entry.except(:transfer_key, :cover).merge(
        cover: entry[:cover] && Base64.strict_encode64(entry[:cover]),
        existing_id: existing[entry[:transfer_key]]
      )
    end
    { items:, confirmation: verifier.generate(binding_digest(existing), expires_in: 10.minutes) }
  end

  def publish!(confirmation)
    raise Changed unless confirmation.is_a?(String) && confirmation.bytesize.between?(1, 2048)
    Article.transaction do
      existing = destinations(lock: true)
      raise Changed unless verifier.verified(confirmation) == binding_digest(existing)
      @entries.map do |entry|
        id = existing[entry[:transfer_key]]
        if id
          { id:, created: false }
        else
          { id: insert!(entry).id, created: true }
        end
      end
    end
  end

  private

  def verifier = Rails.application.message_verifier("article-transfer-v1")

  def binding_digest(existing)
    Digest::SHA256.hexdigest([ @session_key, @owner.id, @digest, existing.values_at(*@keys) ].to_json)
  end

  def destinations(lock: false)
    records = Article.where(transfer_key: @keys).order(:id)
    records = records.lock if lock
    records.pluck(:transfer_key, :id, :user_id).to_h do |key, id, user_id|
      raise Attribution unless user_id == @owner.id
      [ key, id ]
    end
  end

  def fields!(row, fields)
    raise Invalid unless row.is_a?(Hash) && row.keys.sort == fields.sort
  end

  def text!(value, limit)
    raise Invalid unless value.is_a?(String) && value.present? && value.length <= limit && !value.include?("\0")
    value
  end

  def time!(value)
    raise Invalid unless value.is_a?(String) && value.match?(/\A\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z\z/)
    stamp = Time.iso8601(value)
    raise Invalid unless stamp.year.positive? && stamp.iso8601(6) == value
    stamp
  end

  def dates(row)
    created = time!(row["created_at"])
    updated = time!(row["updated_at"])
    raise Invalid if updated < created
    { created_at: created, updated_at: updated }
  end

  def cover(value)
    return if value.nil?
    raise Invalid unless value.is_a?(String) && value.bytesize <= 2_796_204
    bytes = Base64.strict_decode64(value)
    raise Invalid unless bytes.bytesize <= 2.megabytes && bytes.match?(/\ARIFF....WEBP/mn)
    Image.encode(StringIO.new(bytes))
  end

  def parse_entry(row)
    fields!(row, %w[key title body update_note tags created_at updated_at cover comments])
    key = row["key"]
    raise Invalid unless key.is_a?(String) && key.match?(/\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/)
    raise Invalid unless [ true, false ].include?(row["update_note"])
    tags = row["tags"]
    raise Invalid unless tags.is_a?(Array) && tags.size <= 20 && tags.uniq == tags
    tags.each do |tag|
      raise Invalid if text!(tag, 100) != tag.strip || tag.match?(/[,、]/)
    end
    comments = row["comments"]
    raise Invalid unless comments.is_a?(Array)
    @remaining_comments -= comments.size
    raise TooLarge if @remaining_comments.negative?

    dates(row).merge(transfer_key: key, title: text!(row["title"], 100),
      body: text!(row["body"], 20_000), update_note: row["update_note"], tags:,
      cover: cover(row["cover"]), comments: comments.map do |comment|
        fields!(comment, %w[content created_at updated_at])
        dates(comment).merge(content: text!(comment["content"], 500))
      end)
  end

  def insert!(entry)
    article = @owner.articles.build(entry.except(:cover, :tags, :comments))
    article.image = Image.create!(data: entry[:cover]) if entry[:cover]
    article.save!
    article.tags = entry[:tags].map { |name| Tag.find_or_create_by!(name:) }
    entry[:comments].each { |comment| article.comments.create!(comment.merge(user: @owner)) }
    article
  end
end
