class AddDraftRecovery < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :recovery_seed, :uuid, default: -> { "gen_random_uuid()" }, null: false
    add_column :articles, :creation_id, :uuid
    add_index :articles, :creation_id, unique: true
  end
end
