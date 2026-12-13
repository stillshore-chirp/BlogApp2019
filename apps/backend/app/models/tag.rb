class Tag < ApplicationRecord
  has_many :taggings, dependent: :delete_all
  has_many :articles, through: :taggings
  validates :name, presence: true, length: { maximum: 100 }, uniqueness: true
  validates :description, length: { maximum: 20_000 }
end
