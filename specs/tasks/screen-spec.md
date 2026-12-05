# 画面仕様書：タスク管理

文書の状態：決定済み（2026-12-05：登録モーダル版をユーザー承認）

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


### タスク登録モーダル

TASK-SCR-001内のモーダル。TASK-FUNC-006、TASK-REQ-006、TASK-AC-014〜018に対応する。2026-12-05の「登録画面はモーダルにして」を反映。独立した画面IDや `/tasks/new`、returnPageは設けず、URLは一覧のまま。入力契約は[createTask](openapi.yaml)、共通実装方針は[Vue Router](../../steering/frontend/vue-router.md)・[Pinia](../../steering/frontend/pinia.md)を参照する。

| 画面ID | 操作・条件 | 期待する動作 | 関連API・受入条件 | Story |
| --- | --- | --- | --- | --- |
| TASK-SCR-001 | 登録モーダルを開く | 一覧の全表示状態の「タスクを登録」から開く。空のタイトル入力へフォーカスする。背景一覧を残し、背景操作を止め、フォーカスをモーダル内に閉じ込める。URL・履歴・ページ番号を変更しない。 | AC-014・018 | Flow・EmptyList・ListLoading・ListFailed・ListOutOfRange・Default |
| TASK-SCR-001 | 入力・検証 | タイトルのみ。改行・前後空白を保持できる複数行入力。必須・空白のみ・100文字超をblurまたは送信時に表示し、以後は修正に追随する。コードポイント数を表示し、UTF-16のmaxlengthで切り捨てない。不正ならPOSTせず入力へフォーカスする。Enterは改行、IME確定では送信せず登録ボタンで送る。 | createTask、AC-015・018 | Default・Filled・Invalid |
| TASK-SCR-001 | 登録中 | 二重クリック・キーボード連打を含め送信は1件。入力・登録・キャンセル・閉じるを無効化し、Escape・背景クリック・アプリ内遷移でも閉じない。再読み込み・タブ終了はブラウザ標準の離脱確認（対応範囲内）を用いる。 | AC-016・018 | Submitting |
| TASK-SCR-001 | 201成功 | 入力を破棄してモーダルを閉じ、一覧の全ページを無効化して先頭を再取得する。2ページ目以降なら/tasksへreplace。成功通知は一覧に表示し、再読込・一覧離脱で消す。一覧取得が失敗しても登録を再送しない。 | createTask・listTasks、AC-014・017 | Flow・Filled・SuccessListFailed |
| TASK-SCR-001 | 400入力拒否 | モーダルと入力を保持し、公開コードを画面用文言へ変換する。タイトル不備は入力欄、その他はフォーム全体へ表示し、修正して再送できる。内部応答・スタックトレースを表示しない。 | AC-015・016 | ServerRejected |
| TASK-SCR-001 | 結果不明 | 通信断・15秒の待機上限・500等では成功／未登録を断定しない。モーダルと入力を保持して自動再送せず、「一覧で確認」または重複の可能性を説明する確認ダイアログ付きの「もう一度登録」を提示する。 | AC-016 | ResultUnknown |
| TASK-SCR-001 | キャンセル・閉じる・Escape・背景クリック | 入力が空なら閉じる。文字があれば破棄確認を表示する。「入力を続ける」や確認ダイアログのEscapeで入力へ戻し、「破棄する」で閉じる。通常のキャンセルは一覧のページ・取得結果・URL・履歴を保持し、登録ボタンへフォーカスを戻す。開き直すと空の入力になる。 | AC-017・018 | Filled・DiscardConfirmation・Flow |
| TASK-SCR-001 | ブラウザ履歴・再読み込み | モーダルの開閉を履歴へ追加しない。戻る／進むは通常の履歴先へ移る操作であり、入力中は破棄確認、送信中はアプリ内遷移を止める。再読み込み後はURLの一覧を表示し、モーダルや入力を復元しない。 | AC-017 | Flowの単独プレビュー |
| TASK-SCR-001 | 結果不明から一覧確認・離脱 | 入力があれば破棄確認を経て閉じる。全ページを無効化し、「一覧で確認」では先頭を再取得、閉じる操作では現在ページを再取得する。タイトル一致だけで今回の登録成功と自動判定しない。 | AC-016・017 | ResultUnknown |
| TASK-SCR-001 | 登録後の再取得 | 登録成功・結果不明後の一覧表示では全ページを無効化する。それ以外のページ再訪は既存のキャッシュ方針を維持する。無効化前の遅延応答で古いデータを復活させない。 | listTasks、AC-014・017 | Flow・SuccessListFailed（競合は実装時に検証） |

開閉・入力は一覧内のローカル状態とし、URL・localStorage・sessionStorageへ保存しない。狭幅ではモーダルを画面内に収め、内容が長ければ内部をスクロールして操作できる。描画とStoryは[TaskCreate.stories.ts](../../apps/frontend/stories/task-create/TaskCreate.stories.ts)を参照する。Storyは固定データの操作例。本体の実API連携は[検証観点](detailed-design/testing.md)に沿って別途確認する。

画面承認は2026-12-05に取得。ユーザー回答は「OK。このモーダル版で承認します。自律実装でPRマージまで進めてください。」。対象はTASK-SCR-001の登録モーダル・追加導線・登録後の再取得と上表のStory。確認対象の版は2026-12-05のモーダル化反映版（タイトル入力、入力破棄確認、結果不明時の手動再送確認）。モーダル方式と画面全体の動作・表示はTASK-Q-004として承認済み。[変更記録](detailed-design/history/2026-12-05-task-create-modal.md)に反映する。以前の一覧承認は今回の変更部分への承認を含まない。
