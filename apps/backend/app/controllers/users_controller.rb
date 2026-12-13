class UsersController < ApplicationController
  skip_before_action :require_owner!, only: %i[index show]

  def index
    users = User.all
    if params[:followers_of]
      users = users.joins(:following_links).where(relationships: { following_id: params[:followers_of] })
    elsif params[:following_of]
      users = users.joins(:follower_links).where(relationships: { follower_id: params[:following_of] })
    end
    records = page_of(users.order(created_at: :desc, id: :desc)).to_a
    ids = records.map(&:id)
    articles = Article.published.where(user_id: ids).group(:user_id).count
    followers = Relationship.where(following_id: ids).group(:following_id).count
    following = Relationship.where(follower_id: ids).group(:follower_id).count
    follows = current_owner&.following_links&.where(following_id: ids)&.pluck(:following_id)
    items = records.map do |user|
      data = user.public_profile.merge(article_count: articles.fetch(user.id, 0),
        follower_count: followers.fetch(user.id, 0), following_count: following.fetch(user.id, 0))
      data[:following] = follows.include?(user.id) if follows
      data
    end
    render json: { items:, page:, total: users.count }
  end

  def show
    user = User.find(params[:id])
    comments = user.comments.where(article_id: Article.published.select(:id))
    data = user.public_profile.merge(
      article_count: user.articles.published.count, comment_count: comments.count,
      like_count: user.likes.where(article_id: Article.published.select(:id)).count, follower_count: user.follower_links.count,
      following_count: user.following_links.count,
      comments: page_of(comments.includes(:user, article: :user).order(created_at: :desc, id: :desc)).map do |comment|
        comment.public_comment.merge(article: { title: comment.article.title,
          created_at: comment.article.created_at, author: comment.article.user.public_profile })
      end
    )
    data[:following] = current_owner.following_links.exists?(following: user) if current_owner
    render json: data
  end
end
