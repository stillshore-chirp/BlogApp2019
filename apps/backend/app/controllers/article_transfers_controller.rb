class ArticleTransfersController < ApplicationController
  rescue_from ArticleTransfer::Invalid do
    error("記事ファイルを読み取れません。書き出したJSONファイルを選び直してください。", :unprocessable_content)
  end
  rescue_from ArticleTransfer::Attribution do
    error("運営者本人の記事とコメントだけを移行できます。対象を確認してください。", :unprocessable_content)
  end
  rescue_from ArticleTransfer::TooLarge do
    error("1ファイルは12 MiB・コメント計1,000件までです。記事を分けて書き出してください。", :content_too_large)
  end
  rescue_from ArticleTransfer::Changed do
    error("確認の期限が切れたか、内容が変わりました。もう一度内容を確認してください。", :conflict)
  end

  def export
    render json: ArticleTransfer.export(current_owner, request.request_parameters["article_ids"])
  end

  def preview
    render json: transfer.preview
  end

  def create
    render json: { items: transfer.publish!(request.request_parameters["confirmation"]) }
  end

  private

  def transfer
    ArticleTransfer.new(current_owner, request.request_parameters["archive"], session[:key])
  end
end
