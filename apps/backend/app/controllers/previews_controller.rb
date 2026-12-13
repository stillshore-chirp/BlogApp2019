class PreviewsController < ApplicationController
  def create
    text = params[:body]
    return error("本文は20,000文字以内で入力してください。", :unprocessable_content) unless text.is_a?(String) && text.length <= 20_000

    render json: { html: BlogMarkdown.render(text) }
  end
end
