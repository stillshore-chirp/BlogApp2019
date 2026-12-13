require "time"

# One-way import from the public projection exported by scripts/export_legacy.py.
class LegacyImport
  class Invalid < StandardError; end

  MODELS = [ User, Article, Comment, Tag, Tagging, Like, Relationship ].freeze
  TABLES = MODELS.map(&:table_name).freeze
  FIELDS = {
    User => %w[id username profile image created_at updated_at],
    Article => %w[id user_id title body article_picture update_note created_at updated_at],
    Comment => %w[id article_id user_id content created_at updated_at],
    Tag => %w[id name description],
    Tagging => %w[id tag_id taggable_type taggable_id tagger_type tagger_id context created_at],
    Like => %w[id article_id comment_id user_id created_at updated_at],
    Relationship => %w[id follower_id following_id created_at updated_at]
  }.freeze

  def initialize(root:, owner_id:)
    @root = Pathname(root).realpath
    @owner_id = Integer(owner_id)
    @images = 0
    raise Invalid if Rails.env.production? || !@owner_id.positive?
  end

  def run(apply: false)
    @images = 0
    doc = JSON.parse(path_for("snapshot.json").read)
    raise Invalid unless doc.keys.sort == %w[format tables] && doc.fetch("format") == 1

    @rows = doc.fetch("tables")
    validate_structure!
    status = :checked
    ApplicationRecord.transaction do
      connection.execute("LOCK TABLE users, articles, comments, tags, taggings, likes, relationships, images IN EXCLUSIVE MODE")
      @existing = (MODELS + [ Image ]).any?(&:exists?)
      MODELS.each { |model| @rows.fetch(model.table_name).each { |row| transfer(model, row.dup) } }
      check_counts!
      if @existing
        status = :unchanged
      elsif apply
        restart_sequences
        status = :imported
      else
        raise ActiveRecord::Rollback
      end
    end
    status
  rescue JSON::ParserError, KeyError, TypeError, NoMethodError, ArgumentError, SystemCallError,
         ActiveRecord::ActiveRecordError, Image::Invalid
    raise Invalid, "Import validation failed", cause: nil
  end

  private

  def connection = ApplicationRecord.connection

  def validate_structure!
    raise Invalid unless @rows.keys.sort == TABLES.sort

    MODELS.each do |model|
      rows = @rows.fetch(model.table_name)
      raise Invalid unless rows.is_a?(Array)
      ids = rows.map do |row|
        raise Invalid unless row.keys.sort == FIELDS.fetch(model).sort
        row.each do |name, value|
          next if value.nil? && %w[tagger_id comment_id].include?(name)
          next unless name == "id" || name.end_with?("_id")

          raise Invalid unless value.is_a?(Integer) && value.between?(1, 2**53 - 1)
        end
        row.fetch("id")
      end
      raise Invalid unless ids.uniq.length == rows.length
      raise Invalid if model == User && !ids.include?(@owner_id)
    end
  end

  def transfer(model, row)
    case model.name
    when "User"
      row["operator"] = row.fetch("id") == @owner_id
      row["profile"] ||= ""
      row["image_id"] = attach("user", "image", row)
    when "Article"
      row["image_id"] = attach("article", "article_picture", row)
      flag = row["update_note"]
      raise Invalid unless [ nil, false, true, 0, 1, "t", "f" ].include?(flag)
      row["update_note"] = [ true, 1, "t" ].include?(flag)
    when "Tag"
      row["description"] ||= ""
    when "Tagging"
      raise Invalid unless row.delete("taggable_type") == "Article" && row.delete("context") == "tags"
      raise Invalid if row.delete("tagger_type") || row.delete("tagger_id")
      row["article_id"] = row.delete("taggable_id")
      row.delete("created_at")
    when "Like"
      raise Invalid unless row.delete("comment_id").nil?
    when "Relationship"
      raise Invalid if row["following_id"] == row["follower_id"]
    end
    %w[created_at updated_at].each do |stamp|
      next unless row.key?(stamp)
      value = row.fetch(stamp)
      raise Invalid unless value.is_a?(String) && value.match?(/\A\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:\.\d{1,6})?Z?\z/)
      row[stamp] = Time.iso8601(value.tr(" ", "T").delete_suffix("Z") + "Z")
    end
    raise Invalid if row["created_at"] && row["created_at"] > row["updated_at"]

    if @existing
      record = model.find(row.fetch("id"))
      raise Invalid unless row.all? { |name, value| record[name] == value }
    else
      model.create!(row)
    end
  end

  def attach(type, field, row)
    filename = row.delete(field)
    return if filename.nil? || filename == ""
    raise Invalid unless filename.is_a?(String) && File.basename(filename) == filename &&
      !filename.include?("\\") && !%w[. ..].include?(filename)

    path = path_for("uploads", type, field, row.fetch("id").to_s, filename)
    data = path.open("rb") { |stream| Image.encode(stream) }
    @images += 1
    if @existing
      raise Invalid unless Image.find(@images).data == data
    else
      Image.create!(id: @images, data:)
    end
    @images
  end

  def path_for(*parts)
    path = @root.join(*parts)
    raise Invalid unless path.realpath == path && path.file?
    path
  end

  def check_counts!
    MODELS.each { |model| raise Invalid unless model.count == @rows.fetch(model.table_name).size }
    raise Invalid unless Image.count == @images
    raise Invalid if Tagging.group(:article_id).having("COUNT(*) > 20").exists?
  end

  def restart_sequences
    (MODELS + [ Image ]).each do |model|
      connection.reset_pk_sequence!(model.table_name)
    end
  end
end
