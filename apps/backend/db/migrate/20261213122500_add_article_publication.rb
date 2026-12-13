class AddArticlePublication < ActiveRecord::Migration[8.1]
  def up
    add_column :articles, :publication, :string, null: false, default: "published"
    add_column :articles, :published_once, :boolean, null: false, default: true
    add_column :articles, :pending_tags, :text, array: true, null: false, default: []
    add_check_constraint :articles, "publication IN ('published', 'private', 'draft')", name: "valid_publication"
  end
  def down
    if select_value("SELECT EXISTS (SELECT 1 FROM articles WHERE publication <> 'published')")
      raise ActiveRecord::IrreversibleMigration, "Restore the matching pre-publication snapshot separately"
    end

    remove_check_constraint :articles, name: "valid_publication"
    remove_column :articles, :pending_tags
    remove_column :articles, :published_once
    remove_column :articles, :publication
  end
end
