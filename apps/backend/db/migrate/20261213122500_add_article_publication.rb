class AddArticlePublication < ActiveRecord::Migration[8.1]
  def change
    add_column :articles, :publication, :string, null: false, default: "published"
    add_column :articles, :published_once, :boolean, null: false, default: true
    add_column :articles, :pending_tags, :text, array: true, null: false, default: []
    add_check_constraint :articles, "publication IN ('published', 'private', 'draft')", name: "valid_publication"
  end
end
