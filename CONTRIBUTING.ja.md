[English](CONTRIBUTING.md) | **日本語**

# コントリビュートガイド

hono-feed の改善に関心を持っていただき、ありがとうございます。このガイドでは、開発環境の準備と、プロジェクトの構成を説明します。わからない点があれば、Issue で質問してください。

## 開発環境の準備

Node.js 22.18 以上か 24.11 以上 (ビルドとテストのツールが要求するためです。公開しているパッケージ自体は Node.js 20 以上をサポートしています)と、[pnpm](https://pnpm.io) が必要です。pnpm がない場合は、`corepack enable` で使えるようになります。そのうえで、ロックファイルが固定している内容をそのままインストールします。

```sh
pnpm install --frozen-lockfile
```

(依存関係を追加したりバージョンを上げたりするときだけは、このフラグを外します。ロックファイルを更新してくれる `pnpm add <pkg>` を使ってください。)

## スクリプト

| コマンド | 内容 |
| --- | --- |
| `pnpm build` | tsup で ESM/CJS と型定義をバンドルする |
| `pnpm test` | vitest でテストを 1 回実行する (`pnpm test:watch` で実行し続ける) |
| `pnpm test:coverage` | カバレッジレポート付きでテストを実行する (終了時に HTML レポートのパスを表示する) |
| `pnpm typecheck` | `tsc --noEmit` で型チェックする |
| `pnpm check` | リント、フォーマット、import の整理を行い、修正を書き込む (Biome) |
| `pnpm run ci` | 書き込みなしで同じ検査を行う。CI が実行するもの |
| `pnpm build:docs` | `base/*.base.md` から多言語のドキュメントを再生成する (Kiritan) |
| `pnpm check:docs` | 生成されたドキュメントが base ファイルと食い違っていれば失敗する |

Pull Request を出す前に、すべての検査が通ることを確認してください。

```sh
pnpm run ci && pnpm typecheck && pnpm test && pnpm build && pnpm check:docs
```

## 規約

- **フォーマットとリントは Biome** (`biome.json`)です。シングルクォート、セミコロンなし、末尾カンマ、100 桁幅に統一しています。コミット前に `pnpm check` を実行すれば、すべて整います。
- **テストはコードの隣に置きます。** `*.test.ts` という名前で、vitest で実行します。
- **コードのコメントは英語で書き**、簡潔にします。
- **利用者向けのドキュメントは日英の 2 言語です。** `README.md`、`CONTRIBUTING.md`、`HONOFEED_DEP.md` と、それぞれの `*.ja.md` は、[Kiritan](https://github.com/otnc/kiritan) が `base/*.base.md` から生成します。編集するのは base ファイルで、生成されたファイルは直接編集せず、`pnpm build:docs` を実行してください。英語と日本語は、セクションごとの小さな `:::kiritan{locale=en}` / `:::kiritan{locale=ja}` のペアとして並べて書き、言語に依存しないもの (コードブロックやバッジ)はブロックの外に置きます。
- **実行時の依存はありません。** `hono` は peer dependency で、それ以外は Web 標準 API だけを使います (`Response`、`URL`、`TextEncoder` など)。これにより、すべてのエッジランタイムで動き続けます。ビルドの `platform: 'neutral'` が、これを強制しています。Node 専用の API を使う価値が本当にある場合 (`process.emitWarning` など)は、`globalThis` 経由で機能を検出し、使えなければ穏当にフォールバックしてください。手本は `src/utils/deprecation.ts` です。
- **型だけの import には `import type` を使います** (`verbatimModuleSyntax` を有効にしています)。

## フィードのバージョンを追加する

サポートするバージョンの値は、すべて `src/types.ts` の型付きユニオンで定義しています。そのため、不正なバージョンがシリアライザーに届くことはありません。追加する手順は次のとおりです。

1. `src/types.ts` の該当するユニオンに値を追加します。
2. 実装します。`src/formats/{rss,atom}/` にバージョンごとのファイルを追加し、そのフォーマットの `index.ts` のディスパッチャーにつなぎます。RSS 0.9x のように `version` 属性だけが変わるバリエーションなら、新しいファイルを書かずに共通のシリアライザーを拡張してください。`rss2.ts` を参照してください。
3. シリアライザーは副作用のない形に保ちます。必須の識別子 (Atom や RDF の `id`)がない場合は、壊れたドキュメントを出力せず、`TypeError` を投げます。
4. `base/README.base.md` のバージョン表を更新し、テストを追加します。

バージョンを**非推奨**にする場合は、そのフォーマットの `index.ts` で、`src/utils/deprecation.ts` の `warnDeprecated(key, message, code)` を、`!opts.suppressDeprecationWarnings` で守った上で呼び出します。警告はプロセスごとに 1 回だけ出て、固定のコードが付き、通常の抑制スイッチにも従います。次の `HONOFEED_DEP00NN` コードを割り当て、[HONOFEED\_DEP.ja.md](HONOFEED_DEP.ja.md) に行を追加します (編集するのは `base/HONOFEED_DEP.base.md` です)。

## Pull Request

1 つの変更は焦点を絞り、新しい挙動にはテストを追加してください。日付形式、エスケープ規則、HTTP の細部のような仕様への準拠にかかわる変更では、その理由を PR に一言添えてもらえると大いに助かります。このライブラリでは、正確さがすべてだからです。

## リリース (メンテナー向け)

リリースの手作業は 1 つだけです。Actions タブから `release` ワークフロー (`workflow_dispatch`)を実行し、`version` 入力を渡します。値は、バージョンを上げるキーワード (`patch` / `minor` / `major` / `prerelease`)か、`0.2.0` のような明示的なバージョンです。ワークフローは検査とビルドを実行し、`package.json` のバージョンを更新して、provenance 付きで npm に公開します。その後、[git-cliff](https://git-cliff.org) (`cliff.toml`)で `CHANGELOG.md` を再生成し、バージョンのコミットとタグを push して、新しい changelog の節をノートにした GitHub Release を作成します。changelog は [Conventional Commits](https://www.conventionalcommits.org) から作られます。一覧に載るのは `feat`、`fix`、`perf`、`refactor`、`docs` で、それ以外は載りません。コミットメッセージはこの形式で書き、`CHANGELOG.md` は手で編集しないでください。`NPM_TOKEN` シークレットと、既定の `GITHUB_TOKEN` への書き込み権限が必要です。

## ライセンス

コントリビュートした場合、あなたの貢献は [MIT License](./LICENSE) のもとでライセンスされることに同意したものとみなします。
