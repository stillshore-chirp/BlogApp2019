class AddArticleTransferKeys < ActiveRecord::Migration[8.1]
  def change
    add_column :articles, :transfer_key, :uuid, default: -> { "gen_random_uuid()" }, null: false
    add_index :articles, :transfer_key, unique: true
  end
end
