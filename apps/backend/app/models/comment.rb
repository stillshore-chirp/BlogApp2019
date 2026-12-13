class Comment < ApplicationRecord
  belongs_to :article
  belongs_to :user
  validates :content, presence: true, length: { maximum: 500 }

  def public_comment
    { id:, article_id:, content:, created_at:, author: user.public_profile }
  end
end
