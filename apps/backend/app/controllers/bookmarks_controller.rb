class BookmarksController < ApplicationController
  def create
    article = Article.published.find(params[:article_id])
    current_owner.bookmarks.find_or_create_by!(article:)
    head :no_content
  end

  def destroy
    current_owner.bookmarks.where(article_id: params[:article_id]).delete_all
    head :no_content
  end
end
