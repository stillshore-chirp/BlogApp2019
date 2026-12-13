class ImagesController < ApplicationController
  skip_before_action :require_owner!, only: :show

  def show
    image = Image.find(params[:id])
    send_data image.data, type: "image/webp", disposition: "inline", filename: "photo.webp"
  end
end
