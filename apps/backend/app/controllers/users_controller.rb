class UsersController < ApplicationController
  skip_before_action :require_owner!, only: %i[index show]

  def index
    users = User.all
    if params[:followers_of]
      users = users.joins(:following_links).where(relationships: { following_id: params[:followers_of] })
    elsif params[:following_of]
      users = users.joins(:follower_links).where(relationships: { follower_id: params[:following_of] })
    end
    render json: { items: page_of(users.order(:id)).map(&:public_profile), page:, total: users.count }
  end

  def show
    user = User.find(params[:id])
    data = user.public_profile.merge(
      article_count: user.articles.count, comment_count: user.comments.count,
      like_count: user.likes.count, follower_count: user.follower_links.count,
      following_count: user.following_links.count,
      comments: page_of(user.comments.order(created_at: :desc, id: :desc)).map(&:public_comment)
    )
    data[:following] = current_owner.following_links.exists?(following: user) if current_owner
    render json: data
  end
end
