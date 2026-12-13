class BlogMarkdown
  TAGS = %w[p br h1 h2 h3 h4 h5 h6 blockquote ul ol li pre code em strong del hr
            a table thead tbody tr th td].freeze

  def self.render(text)
    renderer = Redcarpet::Render::HTML.new(filter_html: true, safe_links_only: true,
      no_images: true, hard_wrap: true)
    markdown = Redcarpet::Markdown.new(renderer, autolink: true, fenced_code_blocks: true,
      tables: true, strikethrough: true, no_intra_emphasis: true, space_after_headers: true)
    ActionController::Base.helpers.sanitize(markdown.render(text.to_s), tags: TAGS,
      attributes: %w[href title]).to_s
  end
end
