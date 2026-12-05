# 画面一覧

全サブドメイン・MFEの画面をまとめる。文書の状態と承認対象は、参照先の画面仕様書で管理する。

| 画面ID | 画面名 | 目的 | 所有領域・MFE | URL | 関連要求 | 画面仕様書 | Storybook |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TASK-SCR-001 | タスク一覧 | タスクの状態と作成日時を確認し、ページを移動する。登録モーダルを開く | tasks | `/tasks`、`?page=<ページ番号>` | [TASK-REQ-005](tasks/requirements.md#issue-5-タスク一覧画面の追加要求)・[TASK-REQ-006](tasks/requirements.md#タスク登録画面の追加要求) | [タスク一覧の画面仕様書](tasks/screen-spec.md#task-scr-001-タスク一覧)・[登録モーダル](tasks/screen-spec.md#タスク登録モーダル) | [通常Story](http://localhost:6006/?path=/story/tasks-list--default)・[登録モーダル](http://localhost:6006/?path=/story/tasks-create--flow)・[起動手順](tasks/detailed-design/operations.md#設計用storybookissue-5) |

登録はTASK-SCR-001内のモーダルとして扱う。独立した画面ID・登録用URLは設けない。
