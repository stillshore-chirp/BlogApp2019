class FollowsController < ApplicationController
  def create
    following = User.find(params[:user_id])
    return error("自分自身はフォローできません。", :unprocessable_content) if following == current_owner

    current_owner.following_links.find_or_create_by!(following:)
    head :no_content
  end

  def destroy
    current_owner.following_links.where(following_id: params[:user_id]).delete_all
    head :no_content
  end
end
