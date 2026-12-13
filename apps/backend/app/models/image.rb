require "vips"

class Image < ApplicationRecord
  class Invalid < StandardError; end

  def self.ingest!(io)
    create!(data: encode(io))
  end

  def self.encode(io)
    raw = io.read(15.megabytes + 1)
    raise Invalid if raw.blank? || raw.bytesize > 15.megabytes

    loader = case raw
    when /\A\xFF\xD8\xFF/n then :jpegload_buffer
    when /\A\x89PNG\r\n\x1a\n/n then :pngload_buffer
    when /\AGIF8[79]a/n then :gifload_buffer
    when /\ARIFF....WEBP/mn then :webpload_buffer
    else raise Invalid
    end
    source = Vips::Image.public_send(loader, raw, access: :sequential, fail_on: :error)
    raise Invalid if source.width * source.height > 24_000_000 || [ source.width, source.height ].max > 12_000

    encoded = source.autorot.thumbnail_image(1600, height: 1600, size: :down)
      .webpsave_buffer(Q: 82, strip: true)
    raise Invalid if encoded.bytesize > 2.megabytes

    encoded
  rescue Vips::Error
    raise Invalid
  end
end
