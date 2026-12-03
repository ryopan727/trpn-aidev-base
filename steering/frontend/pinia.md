# Piniaの使い方

文書の状態：決定済み（2026-12-03の自律実装指示を反映）

## 状態の配置

| 状態 | 配置と判断 |
| --- | --- |
| URLから再現する現在の条件 | Vue Routerのparams・queryから読む。取得結果のキーにもその確定値を使う。 |
| 画面の再訪・複数コンポーネントで共有するデータ | Piniaに取得結果・取得状態を置く。 |
| フォーカス、開閉、画面内で完結する編集中の値 | コンポーネントのref・computedを使う。共有や再訪時の保持が必要になった値はstoreへ移す。 |
| 算出できる値 | getter・computedで導出する。元データと別々に更新する状態を増やさない。 |

上表は本リポジトリの責務分担とする。ストアは所有するFSDスライスのmodelに配置する。画面専用ならpages、再利用する業務概念ならentitiesなど、既存の依存方向に従う。ストアを一括した共通フォルダへ集める前に所有者を決める。他MFEとの連携は公開された契約を用い、内部ストアの直接操作を避ける。

## 初期化と定義

シェルがアプリごとに `createPinia()` し、ビルド時統合したMFEへ同じインスタンスを提供する。`useStore()` はsetupやPinia登録後の処理から呼ぶ。アプリ外のテスト・初期化処理では `useStore(pinia)` とインスタンスを渡し、import時の実行に依存させない。[公式のコンポーネント外での使用](https://github.com/vuejs/pinia/blob/v3.0.4/packages/docs/core-concepts/outside-component-usage.md)

ストアごとにファイルを分け、`use…Store` で公開する。IDは `<領域>/<責務>` の形式で一意にする。通常はstate・getters・actionsを明示できるOption Storeから始め、composableの組み合わせが必要な場合はSetup Storeを使う。この選択は運用上の基準であり、Piniaは両形式を提供する。Setup Storeはすべての状態を返し、リセット処理も用意する。[公式のストア定義](https://github.com/vuejs/pinia/blob/v3.0.4/packages/docs/core-concepts/index.md)

stateは初期値と型を定義する。取得前の値は `null` などで明示し、gettersは副作用のない算出に使う。状態・getterを分割代入するときは `storeToRefs(store)`、actionは `store.load()` などで呼ぶ。[公式のリアクティビティ](https://github.com/vuejs/pinia/blob/v3.0.4/packages/docs/core-concepts/index.md)

## 更新とAPIアクセス

表示状態だけの単純な編集は直接代入・v-modelを使える。業務操作、複数項目の整合が必要な変更、API取得と状態遷移はactionへまとめる。actionがapiセグメントの公開関数を呼び、UIが読める結果・失敗状態を提供する。HTTP・DTO変換はapiに置き、ストアは状態と操作を所有する。[公式のstate操作](https://github.com/vuejs/pinia/blob/v3.0.4/packages/docs/core-concepts/state.md)

Router・DOM要素・通信クライアントなどの実行用オブジェクトはstateへ保存しない。ストアのactionには確定した取得条件を引数で渡す。遷移はページ側で行い、ストアを特定のルートや画面の存在に結び付ける依存を抑える。

## 非同期処理と競合

以下は一覧取得などで本リポジトリが適用する方針とする。

- データを識別する取得条件をキーにする。ページ番号・ページ件数・検索条件など、結果が変わる条件を含める。
- 未取得・読込中・成功・失敗を表現し、成功した0件と未取得を判別できるようにする。actionの例外は画面で扱える失敗へ変換し、再試行可能な状態にする。
- 同じキーの進行中取得は共有するか重複を抑止する。待機する呼出元へは同じ取得の完了を返す。
- キーが変わった際、以前の取得結果で現在の画面を上書きしない。キーごとの保存、または要求IDによる最新要求の判定を使う。
- 同じキーの再取得でも応答順の逆転を考慮する。必要ならAbortControllerで古い取得を中止し、中止後のcatch・finallyが新しい要求の状態を変更しないようにする。
- リセット・データ無効化後に古い応答が戻る場合も、要求IDや世代で反映を防ぐ。再試行では対象キーの失敗を解除して取得する。

表示のためだけに保有するPromise・AbortControllerは実行用の管理とし、保存可能な画面stateと分ける。

## キャッシュ・破棄・永続化

Piniaはアプリ内のメモリ状態を管理する。ページ再訪でどの結果を再利用するか、いつ再取得するか、保持件数の上限、更新操作後の無効化を画面・業務要件に応じて設計に記載する。保持期間や「必ず再取得する」といった業務判断を全画面一律に固定しない。

Option Storeの初期化には `$reset()`、Setup Storeでは自前のリセット処理を使う。再読み込みをまたぐ保持が必要な値は、保存対象・期限・復元時の検証・破棄条件を決めて明示的に永続化する。[公式のリセットと購読](https://github.com/vuejs/pinia/blob/v3.0.4/packages/docs/core-concepts/state.md)

## Storybookとテスト

Story・テストごとにPiniaを生成し、初期状態と通信結果を制御する。ストア単体ではactionを実行して成功・失敗・競合・リセットを検証する。`createTestingPinia()` を使うコンポーネントテストはactionが既定でスタブになるため、実際の遷移を確認するときは `stubActions: false` または通常のPiniaを使う。[公式のテスト](https://github.com/vuejs/pinia/blob/v3.0.4/packages/docs/cookbook/testing.md)

画面の確認では再訪時の保持・再読込時の復元・再試行に加え、Storyを切り替えたときに前の状態が残らないことを確認する。領域固有の結果はtesting.md、実行手順はoperations.mdで定める。
