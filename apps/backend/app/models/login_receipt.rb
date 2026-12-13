# A signed pre-login cookie must not authorize a second session with the same nonce.
class LoginReceipt < ApplicationRecord
  def self.consume!(nonce)
    where(created_at: ...24.hours.ago).delete_all
    create!(digest: Digest::SHA256.hexdigest(nonce))
  rescue ActiveRecord::RecordNotUnique
    raise OwnerIdentity::Denied
  end
end
