require "googleauth/id_tokens"

class OwnerIdentity
  class Denied < StandardError; end

  def self.local?
    (Rails.env.development? || Rails.env.test?) && ENV["BLOG_LOCAL_LOGIN"].to_s.bytesize >= 32
  end

  def self.google_client_id
    client_id if !local? && fingerprint
  end

  def self.fingerprint
    if local?
      Digest::SHA256.hexdigest("local:#{ENV.fetch('BLOG_LOCAL_LOGIN')}")
    elsif [ client_id, subject, email ].all?(&:present?)
      Digest::SHA256.hexdigest([ client_id, subject, email ].to_json)
    end
  end

  def self.verify!(credential, nonce)
    raise Denied unless credential.is_a?(String) && credential.present? && credential.bytesize <= 8_192 && fingerprint && nonce.present?
    if local?
      raise Denied unless ActiveSupport::SecurityUtils.secure_compare(ENV.fetch("BLOG_LOCAL_LOGIN"), credential)
    else
      claims = Google::Auth::IDTokens.verify_oidc(credential, aud: client_id)
      raise Denied unless claims["email_verified"] == true &&
        claims["sub"] == subject && claims["email"].to_s.downcase == email &&
        claims["nonce"] == nonce
    end
  rescue Google::Auth::IDTokens::VerificationError, ArgumentError
    raise Denied
  end

  def self.client_id = ENV["GOOGLE_CLIENT_ID"]
  def self.subject = ENV["BLOG_OWNER_SUB"]
  def self.email = ENV["BLOG_OWNER_EMAIL"].to_s.strip.downcase
end
