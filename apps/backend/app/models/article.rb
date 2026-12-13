class Article < ApplicationRecord
  belongs_to :user
  belongs_to :image, optional: true
  has_many :taggings, dependent: :delete_all
  has_many :tags, through: :taggings
  has_many :comments, dependent: :delete_all
  has_many :bookmarks, dependent: :delete_all
  has_many :likes, dependent: :delete_all
  validates :publication, inclusion: { in: %w[published private draft] }
  validates :title, :body, presence: true, unless: :draft?
  validates :title, length: { maximum: 100 }
  validates :body, length: { maximum: 20_000 }
  scope :published, -> { where(publication: "published") }
  scope :latest, -> { order(created_at: :desc, id: :desc) }
  def draft? = publication == "draft"
  def published? = publication == "published"

  def prepare_publication(value)
    self.publication = value
    self.published_once = false if new_record?
    if published? && !published_once?
      self.created_at = Time.current
      self.published_once = true
    end
    return unless draft?

    self.title ||= ""
    self.body ||= ""
  end
end
