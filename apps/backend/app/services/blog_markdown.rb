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

  def initialize(text)
    @html = self.class.render(text)
    @fragment = Nokogiri::HTML5.fragment(@html)
  end

  attr_reader :html

  def excerpt
    document = @fragment.dup
    document.css("p, br, h1, h2, h3, h4, h5, h6, li, pre, th, td, hr").each do |node|
      node.add_next_sibling(Nokogiri::XML::Text.new(" ", document.document))
    end
    document.text.squish.truncate(180)
  end

  # Clip rendered text without cutting a Markdown construct or serializing partial tags.
  def preview(limit)
    return html if @fragment.text.length <= limit

    document = @fragment.dup
    remaining = limit - 3
    document.xpath(".//text()").each do |node|
      if node.content.length < remaining
        remaining -= node.content.length
        next
      end
      node.content = node.content.first(remaining) + "..."
      until node == document
        node.next_sibling.remove while node.next_sibling
        node = node.parent
      end
      break
    end
    document.to_html
  end
end
