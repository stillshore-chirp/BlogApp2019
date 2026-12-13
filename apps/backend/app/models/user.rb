class User < ApplicationRecord
  belongs_to :image, optional: true
  has_many :articles, dependent: :restrict_with_exception
  has_many :comments, dependent: :restrict_with_exception
  has_many :sessions, dependent: :delete_all
  has_many :bookmarks, dependent: :delete_all
  has_many :likes, dependent: :delete_all
  has_many :following_links, class_name: "Relationship", foreign_key: :follower_id, dependent: :delete_all
  has_many :follower_links, class_name: "Relationship", foreign_key: :following_id, dependent: :delete_all
  validates :username, presence: true, length: { maximum: 100 }, uniqueness: true
  validates :profile, length: { maximum: 150 }

  def public_profile
    { id:, username:, profile:, image_id:, badge: operator? ? "管理者" : nil }
  end
end
