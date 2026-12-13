class SessionsController < ApplicationController
  skip_before_action :require_owner!

  def show
    session[:challenge] ||= SecureRandom.hex(32)
    render json: {
      user: current_owner&.public_profile, csrf: form_authenticity_token,
      client_id: OwnerIdentity.google_client_id,
      local: OwnerIdentity.local?, nonce: session[:challenge], recovery_key: recovery_key
    }
  end

  def create
    challenge = session.delete(:challenge)
    OwnerIdentity.verify!(params[:credential], challenge)
    LoginReceipt.consume!(challenge)
    user = User.find_by(operator: true) || User.create!(operator: true, username: "運営者")
    revoke
    session[:key] = Session.issue!(user)
    show
  rescue OwnerIdentity::Denied
    error("ログインを許可できませんでした。", :forbidden)
  rescue Google::Auth::IDTokens::KeySourceError
    error("現在ログインできません。時間をおいてお試しください。", :service_unavailable)
  end

  def destroy
    revoke
    head :no_content
  end

  private

  # A browser copy must survive a session restart but not an operator change.
  def recovery_key
    return unless current_owner

    OpenSSL::HMAC.base64digest("SHA256", current_owner.recovery_seed, "draft-v1:#{OwnerIdentity.fingerprint}")
  end

  def revoke
    Session.lookup(session[:key])&.destroy!
    reset_session
  end
end
