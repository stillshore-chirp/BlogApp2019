class ArticlesController < ApplicationController
  skip_before_action :require_owner!, only: %i[index show]

  def index
    list = Article.all
    list = list.joins(:taggings).where(taggings: { tag_id: params[:tag] }) if params[:tag].present?
    list = list.where(user_id: params[:user]) if params[:user].present?
    list = list.where(update_note: true) if params[:updates] == "1"
    list = list.joins(:likes).where(likes: { user_id: params[:liked_by] }) if params[:liked_by].present?
    if params[:q].present?
      query = "%#{Article.sanitize_sql_like(params[:q].to_s[0, 100])}%"
      list = list.where("articles.title ILIKE ? OR articles.body ILIKE ?", query, query)
    end
    total = list.count
    if params[:order] == "comments"
      list = list.left_joins(:comments).group("articles.id").order(Arel.sql("COUNT(comments.id) DESC"))
    end
    records = page_of(list.latest).preload(:user, :tags).to_a
    ids = records.map(&:id)
    comments = Comment.where(article_id: ids).group(:article_id).count
    likes = Like.where(article_id: ids).group(:article_id).count
    items = records.map do |article|
      content = BlogMarkdown.new(article.body)
      summary(article, content).merge(comment_count: comments.fetch(article.id, 0), like_count: likes.fetch(article.id, 0),
        excerpt_html: content.preview(600))
    end
    render json: { items:, page:, total: }
  end

  def show
    render json: detail(Article.find(params[:id]))
  end

  def create
    persist(current_owner.articles.build)
  end

  def update
    persist(Article.find(params[:id]))
  end

  def destroy
    article = Article.find(params[:id])
    Article.transaction do
      article.lock_version = version!(params)
      article.destroy!
      Image.where(id: article.image_id).delete_all if article.image_id
    end
    head :no_content
  end

  private

  def persist(article)
    fields = params.expect(article: %i[title body update_note image remove_image tag_list lock_version])
    new_record = article.new_record?
    article.lock_version = version!(fields) unless new_record
    Article.transaction do
      article.assign_attributes(fields.slice(:title, :body, :update_note))
      article.updated_at = Time.current unless new_record
      replace_image(article, fields)
      if fields.key?(:tag_list)
        names = fields[:tag_list].to_s.split(/[,、]/).map(&:strip).reject(&:empty?).uniq
        raise ActiveRecord::RecordInvalid.new(article) if names.size > 20
        article.tags = names.map { |name| Tag.find_or_create_by!(name:) }
      end
    end
    render json: detail(article), status: new_record ? :created : :ok
  end

  def version!(fields)
    raw = fields.require(:lock_version).to_s
    raise ActionController::BadRequest unless /\A(?:0|[1-9]\d{0,9})\z/.match?(raw) && raw.to_i < 2**31

    raw.to_i
  end

  def summary(article, content)
    { id: article.id, title: article.title, author: article.user.public_profile,
      excerpt: content.excerpt, image_id: article.image_id,
      tags: article.tags.map { |tag| { id: tag.id, name: tag.name } },
      update_note: article.update_note, created_at: article.created_at, updated_at: article.updated_at }
  end

  def detail(article)
    content = BlogMarkdown.new(article.body)
    data = summary(article, content).merge(html: content.html,
      comments: article.comments.includes(:user).order(:created_at, :id).map(&:public_comment),
      like_count: article.likes.count)
    if current_owner
      data.merge!(body: article.body, lock_version: article.lock_version,
        liked: article.likes.exists?(user: current_owner))
    end
    data
  end
end
