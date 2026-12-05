# 方式設計：タスク管理

文書の状態：決定済み（2026-12-05：登録モーダル版をユーザー承認）

## 1. 対象と方式の概要

[基本設計](../basic-design.md)の4機能を、HTTPクライアント→FastAPI→PostgreSQLの同期処理で提供する。配置・依存方向は[共通のDDD4層](../../../steering/api/architecture.md)と[ディレクトリ構成](../../../steering/api/directory-structure.md)に従う。領域は `apps/backend/app/tasks/`、共通処理は `app/shared/`、組み立ては `app/bootstrap/` とする。

## 2. 構成要素と接続

| 構成要素（デプロイ単位） | 役割・接続 |
| --- | --- |
| HTTPクライアント | 利用者の操作をHTTP/JSONでAPIへ送る。TASK-FUNC-005はVueの画面から一覧APIを利用する。 |
| API（Composeのapi） | 入力検証、業務ルール、同期PsycopgによるSQL実行。tasksとsharedは同一プロセス。 |
| PostgreSQL（Composeのdb） | タスクの保存。APIから内部ネットワークで接続する。 |

FlywayはAPI起動前の一時的な実行単位であり、リクエストの処理経路には含めない。

## 3. 処理シーケンス

### 登録・完了

```mermaid
sequenceDiagram
    participant C as HTTPクライアント
    participant A as API
    participant D as PostgreSQL
    C->>A: 登録または完了リクエスト
    A->>A: 入力検証（不備は400で終了）
    A->>D: トランザクション開始・登録／対象確認と更新
    alt 保存に成功
        A->>D: COMMIT
        D-->>A: 確定
        A-->>C: 登録201／完了200
    else 対象なし・処理失敗
        A->>D: ROLLBACK
        A-->>C: 対象なし404／内部障害500
    end
```

完了済みへの再操作と空オブジェクトは変更なしで成功する。対象がない場合は空オブジェクトでも404。最上位の書き込みユースケースがUnit of Workを所有し、成功応答前に確定する。接続返却時の自動commitに任せない。commit失敗時も成功応答を返さない。

### 一覧・1件取得

```mermaid
sequenceDiagram
    participant C as HTTPクライアント
    participant A as API
    participant D as PostgreSQL
    C->>A: 一覧または1件取得
    A->>A: パス・クエリ検証（不備は400で終了）
    A->>D: 条件に対応する読み取り
    D-->>A: 対象データ（一覧では全件数も取得）
    A->>D: 読み取りトランザクション終了
    A-->>C: 200（1件取得で対象なしは404）
```

読み取りの障害は共通エラー処理で500とし、接続返却前にトランザクションを終了する。

## 4. 未決定事項・確認事項

[要求仕様](../requirements.md)のTASK-Q-001〜003は2026-11-16にユーザー承認済み。独自の追加確認事項はない。


## タスク一覧のフロントエンド構成

`apps/frontend/src/shell/` がVue・Vuetify・Pinia・Vue Routerを組み立て、tasks MFEの公開ルートを登録する。`modules/tasks/pages/task-list/` はui・model・apiで一覧表示、ページごとの取得状態、HTTPアクセスを担当する。表示部品とシェルのレイアウトはStorybookからも利用する。固定データと模擬ストアはstoriesに配置する。

一覧取得は画面→Pinia action→apiセグメント→同一オリジンの /api/v1/tasks の順。読込には15秒のタイムアウトを設け、通信・HTTPの失敗を再試行可能な表示へ変換する。同一ページの取得は進行中Promiseを共有し、リセット後は世代が一致する応答のみ反映する。


## 登録画面と一覧の連携

登録モーダルは一覧ページ専用のため `modules/tasks/pages/task-list/ui/` に配置する。開閉・入力はコンポーネント内、登録処理と一覧キャッシュ・無効化は同ページのmodel、createTaskのHTTPはapiセグメントで扱う。新しいページスライスやルートは追加しない。再利用要求が生じた場合はFSDの共通方針に従って抽出する。共通のRouter／Pinia規約はsteeringを参照する。

画面→createTask→201確認→全ページのキャッシュ無効化→モーダルを閉じて先頭一覧へ更新→listTasksの順。無効化前の応答は世代不一致として捨てる。フォームの送信ロックは通信完了まで維持し、400は入力拒否、通信断・タイムアウト・500等は結果不明へ変換する。取得失敗の再試行と登録の再送を分離する。

本体とStorybookは一覧表示・登録モーダルを共有する。`stories/task-create/` は模擬状態・一覧ルート・固定応答を所有し、実APIには接続しない。登録APIは既存の手書き契約を利用し、API・DB・OpenAPIは変更しない。
