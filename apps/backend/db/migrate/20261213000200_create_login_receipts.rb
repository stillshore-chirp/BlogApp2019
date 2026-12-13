class CreateLoginReceipts < ActiveRecord::Migration[8.1]
  def change
    create_table :login_receipts do |t|
      t.string :digest, null: false, index: { unique: true }
      t.datetime :created_at, null: false, index: true
    end
  end
end
