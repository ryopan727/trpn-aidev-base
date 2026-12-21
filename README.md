# trpn-aidev-base

GPTを使い始めた初学者が、AIと相談しながら開発を進めるためのAI駆動開発キットです。
Python・FastAPIのREST APIとVue 3・Vuetify 3の画面を作り、APIはDocker Compose、画面はViteで開発します。

## 開発の始め方

1. このリポジトリを自分のGitHubアカウントにフォークし、ローカルへcloneします。
2. ファイルを読み書きできるAI開発ツールでリポジトリを開き、[AGENTS.md](AGENTS.md)を読むよう指示します。
3. 下の「要求・設計モード」で、最初に作る機能を相談します。サブドメインは「注文」など業務のまとまりで、分け方が未定ならAIと相談できます。
4. AIが作成した要求・設計を確認して承認し、「自律実装モード」で実装を依頼します。
5. 作成されたPR（変更内容をレビューするための提案）で、コード・仕様との対応・テスト結果を確認します。

方針・設計テンプレートに加え、タスク管理API（登録・一覧・完了・1件取得）を実装しています。Git・Docker Compose・[Go Task](https://taskfile.dev/)を用意してください。自律実装でPRを作成する場合は、作業先リポジトリへのpush・PR作成に必要なGitHubの認証・権限も必要です。

### セキュリティ検査

自律実装ではコミット前に、リポジトリ直下で次のコマンドを実行します。手動でも実行できます。

```bash
task security:all
```

Git・Go Task・Dockerに加え、ホストにPython 3.10以上と[uv](https://docs.astral.sh/uv/getting-started/installation/)を用意します。Ruffは既存のロックから、Trivy・Gitleaksは固定したDockerイメージから実行します。APIの起動や `.env` は不要です。[検査範囲・結果の見方](steering/aidd/security.md)

### サンプルAPIを起動する

リポジトリ直下で実行します。PythonとuvはDockerイメージ内に用意されるため、ホストへの導入は不要です。

```bash
cp .env.example .env
# .envの開発用・テスト用パスワードを、それぞれ別のローカル専用値に変更する
task dev:up
```

起動後は [Swagger UI](http://127.0.0.1:8000/docs) で登録・一覧・完了を試せます。登録は `{"title": "最初のタスク"}`、完了は対象IDへのPATCHで `{"status": "completed"}` を指定します。

```bash
task test:unit
task test:integration
task test:e2e
task lint
task format:check
task typecheck
task openapi:export
task dev:down
```

停止してもDBのデータは保持します。結合・E2Eテストは専用DBを初期化するため、同時実行しません。`task test:e2e` は専用のAPIコンテナを起動し、実HTTP通信からDB保存まで検証した後、専用APIを停止します。worktreeを併用する場合は、それぞれの `.env` で `COMPOSE_PROJECT_NAME` と `API_PORT` を分けます。`TEST_DB_NAME` は `_test` で終わる名前にします。認証・認可は対象外で、ローカルで試すAPIです。
[タスク管理の仕様](specs/tasks/requirements.md)と[Taskの詳細](specs/tasks/detailed-design/operations.md)を参照してください。

### タスク一覧画面を起動する

Node.js 20.19以上の20系または22.12以上とnpmを用意し、APIの起動後に実行します。

```bash
task frontend:install
task frontend:dev
```

[タスク一覧](http://localhost:5173/tasks)でAPIに登録したタスクを閲覧できます。APIポートを変更した場合は `API_PROXY_TARGET=http://127.0.0.1:<ポート> task frontend:dev` と指定します。設計確認は `task storybook:dev` を使います。[画面一覧](specs/screens.md)・[画面仕様書](specs/tasks/screen-spec.md)・[操作と検証手順](specs/tasks/detailed-design/operations.md)

## 2つのモードの使い方

### 要求・設計モード

作りたいことを伝え、要求仕様・基本設計・API仕様・必要な詳細設計をまとめます。AIは具体的な成果物を提示して承認を求めます。

最初に作る機能がまだ決まっていない場合は、やりたいことから相談できます。

```text
モード: 要求・設計

備品の貸し借りを管理したいです。最初にどんな機能を作ればよいか、まだ決まっていません。
誰がどんな場面で困っているかを一緒に整理して、最初に作る機能を1つ選ぶのを手伝ってください。
```

作りたい機能が決まったら、次の「注文登録」を自分の機能に置き換えて依頼します。

```text
モード: 要求・設計
対象: 注文登録機能

AGENTS.mdと関連するsteering・specsを読んで進めてください。
商品と数量を指定して注文を登録できるREST APIを作りたいです。
不明点を確認しながら、小さな範囲で要求仕様と設計をまとめてください。
specsのテンプレートを使い、整合確認後に承認する内容を提示してください。
```

「期待する動作」「今回の対象外」「失敗時の扱い」を確認し、修正があれば伝えます。問題なければ「提示された要求・設計を承認し、決定済みにしてください」と指示します。承認は設計への合意であり、実装完了を意味しません。

### 自律実装モード

承認済みの要求・設計を指定すると、AIが実装・テスト・修正・レビュー・コミット・push・PR作成まで進めます。次のパスは、設計時に作成した実際のサブドメイン名へ置き換えてください。
作業ごとに専用ブランチとGit worktree（同じリポジトリの別の作業フォルダ）を使います。同じ作業では既存のworktreeを引き継ぎます。

```text
モード: 自律実装
対象: specs/orders/の承認済みの注文登録機能

AGENTS.mdと関連するsteering・specsに従って実装してください。
この作業専用のブランチとGit worktreeを用意し、その中で作業してください。
初回実装に必要なCompose・Taskfileも対象範囲で整備してください。
必要なテスト・静的解析・OpenAPIの照合と task security:all を実行し、失敗を修正してください。
差分を確認してコミット・push・PR作成まで進め、検証結果を報告してください。
```

要求・API契約・対象範囲を変える必要がある場合は、AIから確認を求めます。マージ・デプロイは別の指示で扱います。起動・テストの具体的なTaskコマンドは、実装後の各領域の `detailed-design/operations.md` を参照してください。
モードはチャットで指定でき、途中で切り替えられます。詳しい範囲と完了条件は[開発モード](steering/aidd/modes.md)を参照してください。

## フォルダ構成

```text
.
├── README.md
├── AGENTS.md          # AIへの指示と開発モードの指定方法
├── steering/          # プロジェクト全体の方針・取り決め
│   ├── aidd/          # AI駆動開発の進め方
│   ├── api/           # APIの技術スタック・設計方針
│   └── templates/     # 取り決めを記載するためのテンプレート
├── specs/             # サブドメインごとの要求仕様・設計
│   └── templates/     # 仕様を記載するためのテンプレート
└── apps/              # アプリケーションの実装
    └── backend/       # Python・FastAPIによるREST API
```

`steering` に共通のルール、`specs` にサブドメインごとの仕様・設計、`apps` にコードを置きます。
AIへの作業指示と2つの開発モードの指定方法は [AGENTS.md](AGENTS.md) にまとめています。
まずはこの構成を土台に、必要な取り決めを一つずつ追加します。
[AI駆動開発の進め方](steering/aidd/README.md)、[APIの技術方針](steering/api/README.md)、[仕様・設計の成果物とテンプレート](specs/README.md)を整備しています。タスク管理の仕様は `specs/tasks/`、実装は `apps/backend/app/tasks/` にあります。空フォルダはGitには保存されません。
