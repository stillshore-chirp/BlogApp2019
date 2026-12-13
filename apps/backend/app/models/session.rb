class Session < ApplicationRecord
  belongs_to :user
  scope :valid_now, -> { where("expires_at > ?", Time.current) }

  def self.lookup(key)
    return unless key.present?

    valid_now.includes(:user).find_by(digest: Digest::SHA256.hexdigest(key))
  end

  def self.issue!(user)
    key = SecureRandom.hex(32)
    transaction do
      where("expires_at <= ?", Time.current).delete_all
      create!(user:, identity: OwnerIdentity.fingerprint, digest: Digest::SHA256.hexdigest(key), expires_at: 12.hours.from_now)
    end
    key
  end
end
