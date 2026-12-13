class ProfilesController < ApplicationController
  def update
    fields = params.expect(profile: %i[username profile image remove_image])
    current_owner.with_lock do
      current_owner.assign_attributes(fields.slice(:username, :profile))
      replace_image(current_owner, fields)
    end
    render json: current_owner.public_profile
  end
end
