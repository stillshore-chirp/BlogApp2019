class SidebarController < ApplicationController
  skip_before_action :require_owner!, only: :show

  def show
    newest = Article.published.latest.select(:id, :title, :created_at).limit(10)
    commented = Article.published.left_joins(:comments).group("articles.id")
      .order(Arel.sql("COUNT(comments.id) DESC")).latest.limit(10)
      .pluck(:id, :title, Arel.sql("COUNT(comments.id)"))
    tags = Tag.joins(:taggings).group("tags.id").order(Arel.sql("COUNT(taggings.id) DESC"), :name)
      .limit(10).pluck(:id, :name, Arel.sql("COUNT(taggings.id)"))
    render json: {
      updates: newest.where(update_note: true), newest:,
      commented: commented.map { |id, title, count| { id:, title:, count: } },
      tags: tags.map { |id, name, count| { id:, name:, count: } }
    }
  end
end
