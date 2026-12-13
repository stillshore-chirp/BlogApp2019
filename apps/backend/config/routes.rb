Rails.application.routes.draw do
  get "/up", to: "rails/health#show"
  scope :api, defaults: { format: :json }, format: false, constraints: { id: /[1-9]\d{0,17}/, article_id: /[1-9]\d{0,17}/, user_id: /[1-9]\d{0,17}/ } do
    get "sidebar", to: "sidebar#show"
    resource :session, only: %i[show create destroy]
    resource :profile, only: :update
    post "preview", to: "previews#create"
    post "article_exports", to: "article_transfers#export"
    post "article_imports/preview", to: "article_transfers#preview"
    post "article_imports", to: "article_transfers#create"
    resources :images, only: :show
    resources :users, only: %i[index show] do
      resource :follow, only: %i[create destroy]
    end
    resources :tags, only: %i[index show update destroy]
    resources :articles, except: %i[new edit] do
      resources :comments, only: %i[create destroy]
      resource :bookmark, only: %i[create destroy]
      resource :like, only: %i[create destroy]
    end
  end
end
