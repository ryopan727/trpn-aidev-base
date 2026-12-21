# 自律実装のセキュリティ検査

自律実装では、対象worktreeのルートでコミット対象をステージしてから `task security:all` を実行する。全項目を順に試し、1つでも失敗すれば非ゼロで終了する。実行定義は [Taskfile.yml](../../Taskfile.yml) と [tools/security.py](../../tools/security.py) に置く。

## 実行環境

Linux・WSL上のGit、Go Task、Python 3.10以上、uv、ローカルのDockerを使う。初回のイメージ・パッケージ取得やTrivyの検査DB更新にはネットワークが必要。TrivyとGitleaksはイメージのバージョンとダイジェストを固定する。更新時は両方を確認し、下記の検証を行う。

検査用コンテナには対象を一時コピーして読み取り専用で渡す。Git共通管理ディレクトリやDockerソケットは渡さない。Gitleaksの通信を無効にし、Trivyは利用統計の送信と依存解決の外部照会を無効にする。TrivyのDBはDockerボリューム `trpn-trivy-cache` で再利用する。

## 個別Taskと判定

| Task | 対象 | 失敗条件 |
| --- | --- | --- |
| `task security:sast` | RuffのSルールでAPI・テスト・toolsのPythonを検査。テストのassert（S101）は対象外 | 指摘あり |
| `task security:secret` | Gitleaksで作業ファイル（Git管理対象と無視されていない新規ファイル）、現在のブランチのローカル履歴、ステージ済み変更があればインデックスも検査 | 秘密情報の候補あり |
| `task security:deps` | Trivyでバックエンドのuv.lockとフロントエンドのpackage-lock.jsonを検査。npmの開発依存も含む | HIGH・CRITICAL |
| `task security:config` | TrivyでバックエンドのDockerfileを検査 | HIGH・CRITICAL |
| `task security:container` | 現在のバックエンドからruntimeイメージをビルドし、TrivyでOS・同梱パッケージを検査 | CRITICAL。HIGHは警告として人のレビューに回す |
| `task security:sbom` | 上記2つのロックからCycloneDX形式の部品表を `artifacts/sbom.cdx.json` に生成（Git管理外） | 生成失敗・いずれかのロックが欠落 |

開発キットで直接管理する依存と設定のHIGHは修正を必須とする。ローカル試用イメージにはベースOS由来で修正版のないものも含まれるため、イメージのHIGHは警告を残し、修正版の有無と影響をPRで確認する。これだけで本番公開可とは判断しない。Pythonの静的解析はVue・TypeScriptを対象に含まない。部品表はロック由来で、コンテナ内の全パッケージの一覧ではない。

## 検出・実行失敗時

- 失敗した場合はコミット・push・PR作成を止め、検出箇所を確認し、合意済みの範囲で修正する。ツールの起動失敗やDB取得失敗も検査成功として扱わない。解消できない場合は阻害要因を報告する。
- 秘密値や該当行の全文をSlack・PR・チャットに貼らない。漏えいが疑われる場合は送信を止め、管理者に失効・再発行を依頼する。独断で履歴を書き換えない。
- 検査を通すためにルール・閾値を緩めない。誤検知を除外する場合は対象を絞り、理由を残してレビューする。変更後は再ステージし、影響するテストと一括検査を再実行する。
- PR・完了報告には一括検査の成否、警告件数、影響・修正版の有無・対応方針を残す。警告があれば「検出なし」と書かない。

検査処理の変更時は `task security:test` で判定・検査対象の欠落・秘密の非表示・失敗の伝播を確認し、実ツールでも一括検査を実行する。
