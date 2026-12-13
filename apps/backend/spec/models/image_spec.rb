require "rails_helper"
require "stringio"

RSpec.describe Image do
  it "transcodes bounded inputs and rejects invalid files" do
    data = Vips::Image.black(1800, 100).pngsave_buffer
    image = Image.ingest!(StringIO.new(data))
    expect(Vips::Image.webpload_buffer(image.reload.data).width).to eq(1600)
    expect { Image.ingest!(StringIO.new("invalid")) }.to raise_error(Image::Invalid)
    expect { Image.ingest!(StringIO.new("x" * (15.megabytes + 1))) }.to raise_error(Image::Invalid)
  end
end
