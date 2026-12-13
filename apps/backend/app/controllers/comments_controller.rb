class CommentsController < ApplicationController
  def create
    article = Article.published.find(params[:article_id])
    comment = article.comments.create!(user: current_owner, content: params.expect(comment: [ :content ])[:content])
    render json: comment.public_comment, status: :created
  end

  def destroy
    Article.find(params[:article_id]).comments.find(params[:id]).destroy!
    head :no_content
  end
end
