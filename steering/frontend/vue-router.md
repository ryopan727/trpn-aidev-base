# Vue Routerの使い方

文書の状態：決定済み（2026-12-03の自律実装指示を反映）

## 初期化とMFEの境界

現在のビルド時統合では、シェルの起動処理でアプリごとにRouterを1つ生成する。業務MFEは型付きのルート定義を公開し、シェルが登録する。ルート名は領域名を含め、全体で一意にする。業務MFE内でページの公開入口を動的importし、画面を遅延読込する。シェルからの参照はMFEの公開入口を経由する。[公式の遅延読込](https://router.vuejs.org/guide/advanced/lazy-loading.html)

シェルはPiniaを先に登録してからRouterを登録する。初期遷移の完了を必要とする描画・テストは `router.isReady()` を待つ。下位のUI部品にはpropsとイベントで必要な値を渡し、ルートへの依存はページまたはページ用のcomposableで扱う。

## URLと履歴

| 用途 | 本リポジトリの使い方 |
| --- | --- |
| 共有・再読込で再現する情報 | リソース識別子をparams、ページ番号・確定した検索条件をqueryに置く。機密値や大きな応答データはURLへ含めない。 |
| 通常の画面リンク | RouterLink、またはVuetifyのリンク対応コンポーネントの `to` を使い、名前付きルートを指定する。 |
| 操作結果に応じた遷移 | `router.push({ name, params, query })` を使う。利用者が戻れる履歴を作る。 |
| 既定値・不正値の正規化 | `replace` でURLを補正する。補正後の値で判定を終え、リダイレクトの循環を防ぐ。 |
| 同じ条件の再試行 | 現在の条件で取得actionを呼ぶ。履歴を追加する契機は画面・条件の変更とする。 |

名前付きルートではparamsのエンコードをRouterに任せる。queryの更新時には、当該画面で有効な他の条件を保持する。queryは文字列・null・配列になり得るため、利用する境界で型・範囲・重複を検証し、APIへ渡す値を確定する。具体的な既定値と不正値の扱いは画面仕様に記載する。[公式の遷移API](https://router.vuejs.org/guide/essentials/navigation.html)

## ルートの監視とデータ取得

`useRoute()` から必要なparams・queryをcomputedで読み、取得条件だけをwatchする。同じページコンポーネントが再利用される場合も、条件の変更で取得を行う。URL由来の条件はルートを正とし、Piniaに独立した編集可能な複製を作って相互同期する構成を避ける。[公式のComposition API](https://github.com/vuejs/router/blob/v4.6.5/packages/docs/guide/advanced/composition-api.md)

通常の一覧・参照画面は遷移後に取得し、読込中・成功・失敗を画面で示す方式を基本とする。遷移を成立させる前提がある場合はガードで確認する。APIアクセスはFSDのapiセグメント、再利用する取得状態はmodelのPiniaストアが担当する。この取得タイミングは本リポジトリの選択であり、画面固有の理由があれば設計で具体化する。[公式の取得タイミング](https://github.com/vuejs/router/blob/v4.6.5/packages/docs/guide/advanced/data-fetching.md)

ガードは遷移の許可・中止・転送の判断に絞り、returnで結果を返す。queryだけの変更を扱う処理は、ルートに入る際だけ呼ばれる `beforeEnter` に依存せず、条件のwatchや更新ガードで扱う。非同期取得の競合対策は[Piniaの方針](pinia.md#非同期処理と競合)に従う。[公式のガード](https://router.vuejs.org/guide/advanced/navigation-guards.html)

## 履歴方式と配信

本体SPAは `createWebHistory(import.meta.env.BASE_URL)` を基本とする。配信サーバーは画面URLへの直接アクセスをindex.htmlへ返し、API・静的ファイルへの要求はそれぞれの経路へ渡す。未知の画面URLはシェルのフォールバック画面で扱う。配信設定と直リンクの検証は実装時に揃える。[公式の履歴方式](https://router.vuejs.org/guide/essentials/history-mode.html)

Storybook内の表示とコンポーネントテストは `createMemoryHistory()` を使い、初期ルートを明示する。ブラウザ履歴を確認する単独Storyは `createWebHashHistory()` を使う。Storyの切り替えではRouterも作り直し、前のStoryのルートを引き継がない。これらはStorybookのURLとアプリの遷移を共存させるための運用とする。

## 検証観点

直リンク、再読み込み、戻る・進む、params・queryだけの変更、不正queryの正規化を確認する。取得中の遷移や取得失敗でも現在のURLに対応した内容・状態が表示されることを確認する。個別の入力値と期待結果は領域のtesting.md、実行Taskはoperations.mdへ記載する。
