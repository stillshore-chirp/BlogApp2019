class LikesController < ApplicationController
  def create
    article = Article.published.find(params[:article_id])
    current_owner.likes.find_or_create_by!(article:)
    head :no_content
  end

  def destroy
    current_owner.likes.where(article_id: params[:article_id]).delete_all
    head :no_content
  end
end
