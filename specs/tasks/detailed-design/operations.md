# 実行手順：タスク管理

文書の状態：決定済み（一覧画面の追加分は2026-12-03承認）

## 1. 共通手順・Taskの実行前提

以下はリポジトリ直下の [Taskfile.yml](../../../Taskfile.yml) に定義したコマンド。ルートからGo TaskとDocker Composeを使って実行する。利用前に `.env.example` から開発専用の `.env` を用意する。実行の内部手順はTask定義に集約し、[Compose](../../../steering/api/docker-compose.md)・[テスト共通方針](../../../steering/api/testing.md)に合わせる。

検証対象は[testing.md](testing.md)。失敗は非ゼロ終了にし、テストが0件の場合を成功扱いにしない。実行結果はPRへ記録する。

## 2. テストのTask一覧

| 段階 | コマンド | 対象・準備 | 定義先 |
| --- | --- | --- | --- |
| 単体 | `task test:unit` | domain・applicationとHTTP境界のDB不要テスト。testコンテナで実行。 | `Taskfile.yml` |
| 結合 | `task test:integration` | 実PostgreSQLとのRepository・Unit of Workの確認。db-test起動・Flyway適用後に実行。 | `Taskfile.yml` |
| E2E | `task test:e2e` | db-test起動→Flyway適用→api-testのビルド・起動・healthcheck待機→実HTTPテスト。終了時は成功・失敗にかかわらずapi-testを停止する。 | `Taskfile.yml` |

結合・E2Eはテスト用DBだけを初期化する。通常の停止・再起動による永続化は、下表の開発用TaskとAPI呼び出しによる受入確認で補う。結合は `tests/tasks/infrastructure/`、E2Eは `tests/e2e/` を直列に実行し、同じテストDBに対して同時実行しない。E2E開始時にもapi-testを停止し、稼働中のAPIへマイグレーションを適用しない。起動・マイグレーション・テストの失敗は非ゼロ終了として返す。api-testのホスト向けポートは公開せず、Compose内部の通信を使う。開発用api・dbは操作しない。

## 3. 静的解析・その他のTask一覧

| 用途 | コマンド | 対象・準備・完了条件 | 定義先 |
| --- | --- | --- | --- |
| セキュリティ検査 | `task security:all` | 自律実装のコミット前に実行。[共通の前提・判定・個別Task](../../../steering/aidd/security.md)に従う。 | `Taskfile.yml` |
| Lint | `task lint` | backendのRuff checkが成功する。 | `Taskfile.yml` |
| フォーマット確認 | `task format:check` | backendのRuff format --checkが成功する。 | `Taskfile.yml` |
| 型検査 | `task typecheck` | backendのmypyが成功する。 | `Taskfile.yml` |
| OpenAPI出力 | `task openapi:export` | FastAPI生成スキーマを比較用ファイルへ出力する。手書き仕様を上書きしない。 | `Taskfile.yml` |
| ビルド・起動 | `task dev:up` | APIイメージのビルド、DB待機、Flyway適用、API起動の順。途中失敗は起動成功にしない。 | `Taskfile.yml` |
| 停止 | `task dev:down` | 開発用Composeを停止する。保存ボリュームは削除しない。 | `Taskfile.yml` |

OpenAPIの出力成功だけで整合確認完了とはしない。[照合方針](../../README.md)に従い、4操作と参照スキーマ・応答ヘッダー・400応答などを手書き仕様と照合し、PRに結果を記録する。

## 4. 未決定事項

[要求仕様](../requirements.md)のTASK-Q-001〜003は2026-11-16にユーザー承認済み。比較用の生成結果は `artifacts/openapi.generated.json`（Git管理外）に出力する。

## 設計用Storybook（Issue #5）

Node.js 20.19以上の20系または22.12以上とnpmを使う。ルートで `task storybook:install`、続けて `task storybook:dev` を実行し、[タスク一覧](http://localhost:6006/?path=/story/tasks-list--default)を開く。停止はCtrl+C。静的ビルドは `task storybook:build`、出力は `apps/frontend/storybook-static/`。全Storyは固定データで動く。

履歴の確認には[通常Storyの単独プレビュー](http://localhost:6006/iframe.html?id=tasks-list--default&viewMode=story#/tasks)を使う。「次のページ」でURLが `#/tasks?page=2` に変わる。戻る・進むと再読み込みを試す。Storybookのサイドバー内ではメモリ履歴を使い、Story切り替えごとにストアを初期化する。

## フロントエンドの実行

Node.js・npmはStorybookと共通。API起動後に `task frontend:dev` で[タスク一覧](http://localhost:5173/tasks)を開く。APIに登録したデータを表示する。

| Task | 動作 |
| --- | --- |
| frontend:install | npm ciで固定依存を導入し、Playwright用Chromiumをインストールする |
| frontend:dev | Viteを127.0.0.1:5173で起動する |
| frontend:build | MFE・FSD依存検査、Vueの型検査、静的ビルドを行う |
| frontend:preview | distを127.0.0.1:4173で起動する |
| frontend:test | Piniaの競合・再試行・リセットと依存境界のテストを行う |
| frontend:test:e2e | ビルド後、専用ComposeプロジェクトのAPI・DBを起動し、ブラウザテストを実行して片付ける |

dev・previewの `/api` は `API_PROXY_TARGET`（既定 http://127.0.0.1:8000）へプロキシする。これを変更して各worktreeのAPIへ接続する。画面ポートの変更例は `npm --prefix apps/frontend run dev -- --port 5176`。

E2Eはworktreeと実行ごとに一意なComposeプロジェクトを作り、専用テスト値を一時envファイルで渡す。APIにはlocalhostの空きポートを割り当てる。ブラウザ用previewは4175を使い、占有されていれば失敗する。終了時にテスト専用コンテナ・ボリュームを削除する。Chromiumのシステム依存が不足する環境ではapps/frontendで `npx playwright install --with-deps chromium` を実行する。通常の開発データはこのE2Eの接続先に含めない。


## 登録モーダルのStorybook

同じ `task storybook:dev` で[登録モーダル](http://localhost:6006/?path=/story/tasks-create--default)・[一覧から登録まで](http://localhost:6006/?path=/story/tasks-create--flow)を確認する。Flowは一覧2ページ目から始まり、「タスクを登録」でモーダルを開く。モーダルの開閉では一覧URLを変更しない。[単独プレビュー](http://localhost:6006/iframe.html?id=tasks-create--flow&viewMode=story#/tasks?page=2)ではブラウザの戻る・進むも確認できる。固定データへの模擬登録であり、実DBには保存しない。

Default、Filled、Invalid、Submitting、ServerRejected、ResultUnknown、DiscardConfirmation、Flow、EmptyList、ListLoading、ListFailed、ListOutOfRange、SuccessListFailedを用意する。Storyを切り替えると初期状態へ戻る。本体 `/tasks` の「タスクを登録」は実APIへ保存する。単体・実API E2Eは既存の `task frontend:test`・`task frontend:test:e2e` で実行する。
