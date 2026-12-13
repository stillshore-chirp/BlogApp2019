class CreateBlog < ActiveRecord::Migration[8.1]
  def change
    create_table :images do |t|
      t.binary :data, null: false
      t.timestamps
      t.check_constraint "octet_length(data) BETWEEN 1 AND 2097152", name: "bounded_image"
    end

    create_table :users do |t|
      t.string :username, limit: 100, null: false
      t.text :profile, default: "", null: false
      t.references :image, foreign_key: true
      t.boolean :operator, null: false, default: false
      t.timestamps
      t.index :operator, unique: true, where: "operator"
      t.index :username, unique: true
    end

    create_table :sessions do |t|
      t.references :user, foreign_key: true, null: false
      t.string :identity, null: false
      t.string :digest, null: false, index: { unique: true }
      t.datetime :expires_at, null: false, index: true
      t.timestamps
    end

    create_table :articles do |t|
      t.references :user, null: false, foreign_key: true
      t.references :image, foreign_key: true
      t.string :title, limit: 100, null: false
      t.text :body, null: false
      t.boolean :update_note, default: false, null: false
      t.integer :lock_version, default: 0, null: false
      t.timestamps
      t.index [ :created_at, :id ]
    end

    create_table :tags do |t|
      t.string :name, null: false, index: { unique: true }
      t.text :description, null: false, default: ""
      t.timestamps
    end

    create_table :taggings do |t|
      t.references :tag, null: false, foreign_key: true
      t.references :article, null: false, foreign_key: true
      t.index [ :article_id, :tag_id ], unique: true
    end

    create_table :comments do |t|
      t.references :article, null: false, foreign_key: true
      t.references :user, null: false, foreign_key: true
      t.text :content, null: false
      t.timestamps
      t.index [ :article_id, :created_at ]
    end

    create_table :likes do |t|
      t.references :article, null: false, foreign_key: true
      t.references :user, null: false, foreign_key: true
      t.index [ :article_id, :user_id ], unique: true
      t.timestamps
    end

    create_table :relationships do |t|
      t.references :follower, null: false, foreign_key: { to_table: :users }
      t.references :following, null: false, foreign_key: { to_table: :users }
      t.index [ :follower_id, :following_id ], unique: true
      t.timestamps
    end
  end
end
