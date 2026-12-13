class ArticlesController < ApplicationController
  skip_before_action :require_owner!, only: %i[index show]

  def index
    list = case params[:collection]
    when nil, "published" then Article.published
    when "bookmarks"
      return require_owner! unless current_owner
      Article.published.where(id: current_owner.bookmarks.select(:article_id))
    when "draft", "private"
      return require_owner! unless current_owner
      Article.where(publication: params[:collection])
    else raise ActionController::BadRequest
    end
    list = list.joins(:taggings).where(taggings: { tag_id: params[:tag] }) if params[:tag].present?
    list = list.where(user_id: params[:user]) if params[:user].present?
    list = list.where(update_note: true) if params[:updates] == "1"
    list = list.where(id: Like.where(user_id: params[:liked_by]).select(:article_id)) if params[:liked_by].present?
    list = search(list) if params[:q].present?
    total = list.count
    list = sort_articles(list)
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
    render json: detail((current_owner ? Article : Article.published).find(params[:id]))
  end

  def create
    article = current_owner.articles.build
    if params[:article].is_a?(ActionController::Parameters) && params[:article].key?(:creation_id)
      token = params[:article][:creation_id]
      raise ActionController::BadRequest unless token.is_a?(String) &&
        /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/.match?(token)

      article.creation_id = token
    end
    persist(article)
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

  def search(list)
    query = "%#{Article.sanitize_sql_like(params[:q].to_s[0, 100])}%"
    titles = list.where("articles.title ILIKE ?", query)
    bodies = list.where("articles.body ILIKE ?", query)
    names = Tagging.joins(:tag).where("tags.name ILIKE ?", query).select(:article_id)
    tags = list.where(id: names)
    case params[:search_in]
    when "title" then titles
    when "body" then bodies
    when "tag" then tags
    else titles.or(bodies).or(tags)
    end
  end

  def sort_articles(list)
    case params[:order]
    when "updated" then list.order(updated_at: :desc)
    when "commented"
      list.left_joins(:comments).group("articles.id").order(Arel.sql("MAX(comments.created_at) DESC NULLS LAST"))
    when "comments"
      list.left_joins(:comments).group("articles.id").order(Arel.sql("COUNT(comments.id) DESC"))
    when "likes"
      list.left_joins(:likes).group("articles.id").order(Arel.sql("COUNT(likes.id) DESC"))
    else list
    end
  end

  def persist(article)
    fields = params.expect(article: %i[title body publication update_note image remove_image tag_list lock_version])
    new_record = article.new_record?
    article.lock_version = version!(fields) unless new_record
    names = article.published? ? article.tags.pluck(:name) : article.pending_tags
    if fields.key?(:tag_list)
      requested = fields[:tag_list].to_s.split(/[,、]/).map(&:strip).reject(&:empty?).uniq
      if requested.size > 5 && (requested - names).any?
        return error("タグは5件までです。不要なタグを外してください。", :unprocessable_content)
      end
      names = requested
    end
    return error("タグは1件100文字までです。", :unprocessable_content) if names.any? { |name| name.length > 100 }

    state = params[:article].fetch(:publication, article.publication)
    raise ActionController::BadRequest unless %w[draft private published].include?(state)
    raise ActionController::BadRequest if state == "draft" && !new_record && !article.draft?

    Article.transaction do
      article.assign_attributes(fields.slice(:title, :body, :update_note))
      article.prepare_publication(state)
      article.updated_at = Time.current unless new_record
      # Unpublished names must never create public tag pages or affect counts.
      article.pending_tags = article.published? ? [] : names
      replace_image(article, fields)
      article.tags = article.published? ? names.map { |name| Tag.find_or_create_by!(name:) } : []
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

  def comment_page(article, total)
    last = [ (total + 7) / 8, 1 ].max
    target = request.query_parameters[:comment]
    return [ page, last ].min unless target

    raise ActionController::BadRequest unless /\A[1-9]\d{0,17}\z/.match?(target.to_s)
    selected = article.comments.find_by(id: target)
    return 1 unless selected

    earlier = article.comments.where("(created_at, id) < (?, ?)", selected.created_at, selected.id).count
    [ 1 + earlier / 8, last ].min
  end

  def detail(article)
    content = BlogMarkdown.new(article.body)
    total = article.comments.count
    number = comment_page(article, total)
    data = summary(article, content).merge(html: content.html,
      comment_count: total, comment_page: number,
      comments: article.comments.includes(:user).order(:created_at, :id).limit(8).offset((number - 1) * 8).map(&:public_comment),
      like_count: article.likes.count)
    if current_owner
      data.merge!(publication: article.publication, pending_tags: article.pending_tags,
        body: article.body, lock_version: article.lock_version,
        bookmarked: article.bookmarks.exists?(user: current_owner),
        liked: article.likes.exists?(user: current_owner))
    end
    data
  end
end
