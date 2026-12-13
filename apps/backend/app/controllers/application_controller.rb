class ApplicationController < ActionController::Base
  protect_from_forgery with: :exception, prepend: true
  before_action :prevent_caching
  before_action :require_owner!
  before_action :validate_filters!
  wrap_parameters false

  rescue_from ActiveRecord::RecordNotFound do
    error("見つかりませんでした。", :not_found)
  end
  rescue_from ActionController::ParameterMissing, ActionController::BadRequest do
    error("入力形式を確認してください。", :bad_request)
  end
  rescue_from ActionController::InvalidAuthenticityToken do
    error("ページを再読み込みしてからお試しください。", :forbidden)
  end
  rescue_from ActiveRecord::StaleObjectError, ActiveRecord::RecordNotUnique do
    error("内容が変更されています。再読み込みしてご確認ください。", :conflict)
  end
  rescue_from ActiveRecord::RecordInvalid do
    error("入力内容と文字数を確認してください。", :unprocessable_content)
  end
  rescue_from Image::Invalid do
    error("対応する画像を選択してください（15 MB以内）。", :unprocessable_content)
  end

  private

  def validate_filters!
    %i[page tag user liked_by followers_of following_of].each do |key|
      value = request.query_parameters[key]
      raise ActionController::BadRequest if value && !/\A\d{1,18}\z/.match?(value.to_s)
    end
  end

  def prevent_caching
    response.set_header("Cache-Control", "private, no-store")
  end

  def error(message, status)
    prevent_caching
    render json: { error: message }, status:
  end

  def current_owner
    return @current_owner if defined?(@current_owner)

    record = Session.lookup(session[:key])
    @current_owner = record&.user if record && record.user.operator? &&
      record.identity == OwnerIdentity.fingerprint
    @current_owner
  end

  def require_owner!
    error("運営者のログインが必要です。", :unauthorized) unless current_owner
  end

  def page
    [ [ params[:page].to_s.to_i, 1 ].max, 100_000 ].min
  end

  def page_of(records)
    records.limit(12).offset((page - 1) * 12)
  end

  def replace_image(record, fields)
    previous = record.image_id
    if fields[:image].is_a?(ActionDispatch::Http::UploadedFile)
      record.image = Image.ingest!(fields[:image])
    elsif ActiveModel::Type::Boolean.new.cast(fields[:remove_image])
      record.image = nil
    end
    record.save!
    Image.where(id: previous).delete_all if previous && previous != record.image_id
  end
end
