# ブログ API

同一オリジンの `/api` 以下で提供する。入力と出力は原則JSON。画像投稿時はフォーム形式も使える。認証とCSRFについては[認証の仕組み](authentication.md)を参照する。モデル全体を返さず、次の公開項目に限定する。

## 読み取り

| GET | 結果 |
|---|---|
| `/session` | ブラウザ内の原稿の暗号化専用に、運営者のセッションでのみ `recovery_key` を返す。未認証は null。鍵はブラウザの永続ストレージ・ログ・書き出し対象に含めない |
| `/articles` | 記事一覧。タグID `tag`、著者ID `user`、いいねした利用者ID `liked_by`、更新情報 `updates=1`、検索 `q`（100文字まで）、`search_in=all/title/body/tag`（既定はタイトル・本文・タグのいずれか）、`order=newest/updated/commented/comments/likes`（投稿日・更新日・最終コメント日時・コメント数・いいね数の降順） を組み合わせられる |
| `/articles/:id` | 記事概要、変換済み本文 `html`、いいね数、投稿者付きのコメント一覧（古い順に8件、同時刻はID順）。`page` または `comment` で対象を指定。`comment_count` は総数、`comment_page` は実際のページ。削除済みの対象なら先頭、末尾超過時は最終ページ。運営者には `body`、`lock_version`、`liked`、`publication`、`pending_tags` も返す |
| `/tags` と `/tags/:id` | 説明の冒頭を含む名前順のタグ一覧。詳細は名前と説明HTML、運営者には編集用の説明も返す |
| `/sidebar` | 更新記事、投稿日順、コメント数順、人気タグを各10件まで返す。記事本文と個人設定は含めない |
| `/users` | 公開プロフィール、投稿数、フォロー・フォロワー数の一覧。`followers_of`、`following_of` による絞り込み |
| `/users/:id` | プロフィール、記事・コメント・いいね・フォロー・フォロワーの件数とコメントのページ。運営者にはフォロー状態も返す |
| `/images/:id` | 変換済みの静止画。WebP形式 |

- 一覧は `{items, page, total}`。ページは1始まりで1ページ8件。記事は新着順、ユーザーのコメントは新着順、記事内のコメントは時系列順。
- 公開プロフィールは `id, username, profile, image_id, badge`（公開する役割の表示だけに限定）。記事概要には `id, title, excerpt, author, tags, update_note, image_id, created_at, updated_at` がある。一覧には `like_count, comment_count, excerpt_html` も含む。
- 記事の `excerpt` は公開用HTMLのテキストから作る180文字以内の要約。記事ページの説明文にも使用する。カードの `excerpt_html` とタグ一覧の説明は、全文を変換した後に書式を保ちつつそれぞれ600文字、500文字以内に収める。編集用の原文は保持する。
- コメントは `id, article_id, author, content, created_at`。プロフィール上のコメントには、記事の題名、投稿日時、公開著者情報も付ける。時刻はISO 8601形式。画像のない場合は `image_id` が null。
- 閲覧者に応じて表示項目が変わる。共有キャッシュへの保存は禁止。

## 運営者の操作

Web の受付上限は認証16 KiB、画像添付に対応する記事・プロフィールのフォーム16 MiB、記事取り込みのフォーム13 MiB（ファイル自体は12 MiBまで）、その他256 KiB。本文の受信時間は15秒、同時受信は1プロセス4件まで。上限を超えた場合は時間超過408、容量超過413、混雑503、頻度超過429を返す。画像自体には下記の別の上限がある。

| 操作 | 入力と結果 |
|---|---|
| POST `/preview` | `body` を公開時と同じ処理で変換し `html` を返す |
| POST `/article_exports` | JSON の `article_ids` に運営者本人の記事IDを重複なく1〜8件指定。書き出し用JSONを返す |
| POST `/article_imports/preview` | multipart の `archive` に記事ファイルを指定。公開せずに確認用の `items` と10分有効な `confirmation` を返す |
| POST `/article_imports` | 同じ `archive` と `confirmation` を multipart で送信。各記事の移行先 `id` と追加の有無 `created` を順番に返す |
| POST `/articles`、PATCH `/articles/:id` | `article` 内に `title`（100文字）、`body`（2万文字）、`tag_list`（カンマ区切り5件まで。既存の超過分は維持・削減可）、`update_note`、`image`、`remove_image`。新規作成時は再送用に任意の `creation_id`（小文字UUID）を指定でき、重複は409。更新時は `lock_version` 必須。記事詳細を返す |
| DELETE `/articles/:id` | トップレベルに `lock_version`。記事と関連コメント、いいね、タグの関連付け、表紙を削除 |
| POST `/articles/:article_id/comments` | `comment.content`（500文字）。著者はログイン中の運営者。投稿結果を返す |
| DELETE `/articles/:article_id/comments/:id` | 該当記事のコメントを削除 |
| PATCH `/profile` | `profile` 内に `username`（100文字）、`profile`（150文字）、`image`、`remove_image`。更新したプロフィールを返す |
| PATCH、DELETE `/tags/:id` | 更新は `tag.description`（2万文字）でタグ詳細を返す。削除時は記事を保持 |
| POST、DELETE `/articles/:article_id/bookmark` | 運営者自身のお気に入りを追加・解除。成功時は204。運営者にのみ詳細で `bookmarked` と一覧で `collection=bookmarks` を提供。対象は公開中の記事のみ |
| POST、DELETE `/articles/:article_id/like`、`/users/:user_id/follow` | いいねとフォローの追加・取り消し。繰り返し可能 |

画像はJPEG、PNG、GIF、WebPの15 MiBまで。2,400万画素かつ各辺12,000px以下。長辺1,600px以下、メタデータを除いた2 MiB以下の静止画として保存する。本文内の任意のHTML、リモート画像は表示しない。

成功は原則200、記事・コメント作成は201、削除とリアクションは204。入力形式は400、ログインが必要な場合は401、認証・CSRF拒否は403、対象なしは404、競合は409、値の不備は422、頻度超過は429、認証鍵取得障害は503。エラーのJSONには `error` がある場合のみその文言を使う。競合時は入力を保全し、最新情報を確認する。書き込みを自動再送しない。

## 記事ファイル

3操作とも現在の運営者セッション・CSRF検証が必須。書き出しは `format` が `blogapp2019-articles-v1` のUTF-8 JSONで、`entries` に本人の記事と本人のコメント（全体で1,000件まで）を収める。投稿・更新日時はUTCのISO 8601形式で小数6桁。表紙はWebPのBase64。受け取り時は画像の検証と再変換を行う。ファイルは平文で、編集原文を含む。ログやGitに残さない。

移行用の `key` は記事ごとのUUID。認証や公開URLには使用しない。取り込み先のログイン中の運営者に紐付け、新しいIDを採番する。既存のキーは `existing_id` を返し、内容に違いがあっても上書きしない。確認はセッション、ファイルと照合時点の該当記事に紐づき、期限切れや差異では409を返す。確認は送信元の認証を保証しない。自分で保管したファイルを使い、内容と公開先を照合する。新規分は1トランザクションで登録し、競合や入力不備で部分的に公開しない。

## 契約の確認

[Railsの成功応答のOpenAPI定義](openapi.json)は、Webの実行時検査とTypeScriptの型推論に使う `apps/frontend/src/lib/contracts.ts` と操作の対応表から生成する。Railsの更新用ルートにはPUTもあるが、ブラウザの公開窓口はPATCHを使う。入力条件と失敗時の処理は本文を参照する。

変更時は `bin/blog export-api` を実行し、生成差分と利用側の扱いを確認する。`bin/blog verify-web` は再生成した結果と照合し、`bin/blog verify-backend` はRailsのAPIルートとHTTPメソッドを比較する。実応答はリクエスト試験とブラウザ試験で別に検査する。全フィールドの意味や全エラー形式が自動的に保証されるものではない。

## 公開範囲と下書き

- 作成・更新の `article.publication` は `published`（公開）、`private`（非公開）、`draft`（下書き）。省略時は新規なら公開、更新なら現状を維持する。下書きだけはタイトル・本文を途中で保存できる。下書き以外から下書きには戻せない。初公開時に投稿日時を確定し、再公開時は維持する。
- 一覧の既定は常に公開分。運営者のみ `collection=draft` または `collection=private` を使用できる。運営者が詳細を取得すると編集中のタグ名は `pending_tags` に入る。公開時にタグを関連付け、未公開の名前は公開用タグ一覧に追加しない。過去に公開したタグの説明は独立して残る。
- 未公開の記事・表紙は匿名の詳細取得で404。公開中のプロフィール・一覧・ランキングに未公開の記事やコメントを集計しない。新しいコメント、いいね、別環境への書き出しは公開記事に限定。以前に取得・保存した公開データや書き出し済みのファイルには遡及しない。
