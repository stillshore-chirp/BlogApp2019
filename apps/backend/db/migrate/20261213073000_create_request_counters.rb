class CreateRequestCounters < ActiveRecord::Migration[8.1]
  def change
    create_table :request_counters do |t|
      t.string :bucket, limit: 64, null: false, index: { unique: true }
      t.bigint :hits, null: false
      t.datetime :expires_at, null: false, index: true
    end
  end
end
