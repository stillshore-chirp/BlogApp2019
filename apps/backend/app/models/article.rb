class Article < ApplicationRecord
  belongs_to :user
  belongs_to :image, optional: true
  has_many :taggings, dependent: :delete_all
  has_many :tags, through: :taggings
  has_many :comments, dependent: :delete_all
  has_many :likes, dependent: :delete_all
  validates :title, presence: true, length: { maximum: 100 }
  validates :body, presence: true, length: { maximum: 20_000 }
  scope :latest, -> { order(created_at: :desc, id: :desc) }
end
