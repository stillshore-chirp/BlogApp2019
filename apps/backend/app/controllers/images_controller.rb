class ImagesController < ApplicationController
  skip_before_action :require_owner!, only: :show

  def show
    scope = Image.all
    unless current_owner
      scope = scope.where(id: Article.published.select(:image_id)).or(scope.where(id: User.select(:image_id)))
    end
    image = scope.find(params[:id])
    send_data image.data, type: "image/webp", disposition: "inline", filename: "photo.webp"
  end
end
