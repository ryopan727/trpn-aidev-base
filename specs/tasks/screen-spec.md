# 画面仕様書：タスク管理

文書の状態：決定済み（2026-12-03画面承認）

関連する[基本設計](basic-design.md)・[要求仕様](requirements.md)。

## TASK-SCR-001 タスク一覧

関連機能はTASK-FUNC-005、要求はTASK-REQ-005。画面の目的・URLは[画面一覧](../screens.md)、見た目・文言・配置は[Storybook](http://localhost:6006/?path=/story/tasks-list--default)を参照する。[Vue Router](../../steering/frontend/vue-router.md)・[Pinia](../../steering/frontend/pinia.md)の共通方針を適用する。

| 画面ID | 操作・条件 | 期待する動作 | 関連API・受入条件 | Story |
| --- | --- | --- | --- | --- |
| TASK-SCR-001 | 初回表示・直リンク | ページ省略時は1、1ページ5件。pageとpage_size=5で取得し、応答順に表示する。タイトルを保持し、pendingを未完了、completedを完了、日本時間の年月日・時分で作成日時を表示する。件数・表示範囲は応答から求める。 | [listTasks](openapi.yaml)、TASK-AC-011・013 | Default（通常） |
| TASK-SCR-001 | ページ移動・戻る・進む | 先頭は /tasks、2ページ目以降は /tasks?page=2 の形式。ページ移動で履歴を追加する。現在のURLに対応するページを表示し、先頭・末尾の該当方向を無効にする。 | listTasks、TASK-AC-011 | Default |
| TASK-SCR-001 | 不正なpage | 0・負数・非整数・重複などは先頭ページへ正規化する。 | TASK-AC-011、[検証観点](detailed-design/testing.md#issue-5の画面検証) | Defaultの単独プレビューでURLを変更 |
| TASK-SCR-001 | 取得中 | 読込中を示し、ページ操作の連打を抑止する。ブラウザ履歴が変わっても、現在のページに対応する取得状態を表示する。 | listTasks、TASK-AC-012 | Loading（読込中）、Defaultのページ移動 |
| TASK-SCR-001 | 再訪・再読み込み | 同じタブで取得済みページに戻ると結果を再利用する。取得中ならその取得の完了を待つ。再読み込み時は結果を破棄し、URLで指定されたページを再取得する。 | listTasks、TASK-AC-011 | Defaultの単独プレビュー |
| TASK-SCR-001 | 正常取得で0件・範囲外 | 全体で0件なら空表示。totalが正で対象ページが空なら先頭へ戻る操作を示す。 | listTasks、TASK-AC-012 | Empty（0件）、OutOfRange（範囲外） |
| TASK-SCR-001 | 取得失敗・再試行 | 失敗を示し、同じページを再取得できる。再試行では履歴を追加しない。 | listTasks、TASK-AC-012・013 | Failed（取得失敗） |
| TASK-SCR-001 | 狭幅・キーボード操作 | タイトル・状態・日時を確認でき、ページ移動と再試行をキーボードで操作できる。 | TASK-AC-013 | Default、Failed |

Story名は[TaskList.stories.ts](../../apps/frontend/stories/tasks/TaskList.stories.ts)のexportに対応する。[起動・単独プレビューの手順](detailed-design/operations.md#設計用storybookissue-5)に従って確認する。実APIとの整合は[testing.md](detailed-design/testing.md)で検証する。

画面に関する未決定事項はなし。

画面承認は2026-12-03に取得。Storybookの確認URL提示後、ユーザーから「OK」と回答を受けた。対象はTASK-SCR-001とDefault・Loading・Empty・Failed・OutOfRange。確認対象はVue Router 4・Pinia 3を適用し、5件単位の一覧・履歴移動・再試行を備えた画面案で、画面一覧・画面仕様書・Storybookの最小構成へ整理した版。[変更記録](detailed-design/history/2026-12-03-task-list-screen.md)に経緯を記載する。
