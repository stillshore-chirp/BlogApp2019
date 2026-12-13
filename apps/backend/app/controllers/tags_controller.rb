class TagsController < ApplicationController
  skip_before_action :require_owner!, only: %i[index show]

  def index
    tags = Tag.left_joins(:taggings).group("tags.id").select("tags.*, COUNT(taggings.id) AS article_count")
    items = page_of(tags.order(name: :asc)).map do |tag|
      { id: tag.id, name: tag.name, article_count: tag.article_count, html: BlogMarkdown.render(tag.description.truncate(500)) }
    end
    render json: { items:, page:, total: Tag.count }
  end

  def show
    render json: detail(Tag.find(params[:id]))
  end

  def update
    tag = Tag.find(params[:id])
    tag.update!(params.expect(tag: [ :description ]))
    render json: detail(tag)
  end

  def destroy
    Tag.find(params[:id]).destroy!
    head :no_content
  end

  private

  def detail(tag)
    data = { id: tag.id, name: tag.name, html: BlogMarkdown.render(tag.description) }
    data[:description] = tag.description if current_owner
    data
  end
end
