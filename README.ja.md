<div align="center">
  <a href="https://github.com/otnc/hono-feed">
    <img src="./assets/logo.png" width="500" height="auto" alt="hono-feed"/>
  </a>
</div>

<hr />

[English](README.md) | **日本語**

[![npm](https://img.shields.io/npm/v/hono-feed)](https://www.npmjs.com/package/hono-feed) [![npm](https://img.shields.io/npm/dm/hono-feed)](https://www.npmjs.com/package/hono-feed) [![GitHub Workflow Status](https://img.shields.io/github/actions/workflow/status/otnc/hono-feed/ci.yml?branch=main)](https://github.com/otnc/hono-feed/actions) [![GitHub](https://img.shields.io/github/license/otnc/hono-feed)](https://github.com/otnc/hono-feed/blob/main/LICENSE) [![GitHub commit activity](https://img.shields.io/github/commit-activity/m/otnc/hono-feed)](https://github.com/otnc/hono-feed/pulse) [![GitHub last commit](https://img.shields.io/github/last-commit/otnc/hono-feed)](https://github.com/otnc/hono-feed/commits/main)

> [Hono](https://hono.dev) で RSS、Atom、JSON Feed を仕様どおりに配信するためのライブラリです。

フィードの配信は簡単そうに見えて、細かいところで間違えやすいものです。日付は仕様ごとに決まった形式で書き、テキストは XML エスケープし、条件付きリクエストには `304` を返す必要があります。リーダーによって、`Accept` ヘッダーで求めるフォーマットも違います。`hono-feed` はこれらをまとめて処理します。フィードの内容を一度書けば、正しい HTTP の `Response` が返ります。

> [!NOTE]
> 実行時の依存はなく、Web 標準の API だけを使っています。そのため Cloudflare Workers、Deno、Bun、Node.js など、Hono が動く環境ならどこでも動きます。`hono` は peer dependency で、v4 と v5 に対応しています (`^4 || ^5.0.0-0 || >=5`)。hono-feed 自体は Node.js 20 以上で動きます。Hono v5 は ESM 専用で Node.js 22.12 以上が必要ですが、このバージョンの Node.js なら `require()` でも読み込めます。Node.js 20 では Hono v4 を使ってください。

## なぜ hono-feed か

Hono にはフィード用のヘルパーがありません。そのため、XML を手書きするか、汎用のフィードライブラリを使って HTTP の処理を自分で書くことになります。hono-feed は、そのどちらの代わりにも使えます。

### 手書き XML との比較

```ts
import { Hono } from 'hono'

const app = new Hono()

// Before — fine in a demo, fragile in production
app.get('/feed', (c) => {
  const items = posts
    .map(
      (p) => `<item>
      <title>${p.title}</title>
      <link>${p.url}</link>
      <pubDate>${p.date.toUTCString()}</pubDate>
      <description>${p.body}</description>
    </item>`,
    )
    .join('')

  const xml = `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <title>Example Blog</title>
  ${items}
</channel></rss>`

  return c.body(xml, 200, { 'Content-Type': 'application/rss+xml' })
})
```

タイトルに `&` や `<` が含まれると、XML として不正になります。`toUTCString()` の出力は、RSS が求める RFC 822 形式の日付と厳密には一致しません。Atom や JSON の出力もなく、`ETag` / `304`、`HEAD` リクエストへの対応、キャッシュヘッダーもありません。

```ts
import { Hono } from 'hono'
import { serveFeed } from 'hono-feed'

const app = new Hono()

// After — correct by construction, and shorter
app.get('/feed', (c) =>
  serveFeed(c, {
    options: { title: 'Example Blog', link: 'https://example.com/', author: { name: 'You' } },
    items: posts.map((p) => ({ title: p.title, link: p.url, published: p.date, content: p.body })),
  }),
)
```

### フィードライブラリとの比較

[`feed`](https://github.com/jpmonette/feed) や [`rss`](https://github.com/dylang/node-rss) のようなライブラリは、エスケープや日付形式を処理します。ただし返すのは*文字列*なので、HTTP の処理は自分で書く必要があります。

```ts
import { Hono } from 'hono'
import { Feed as FeedKit } from 'feed'

const app = new Hono()

// Before — the library builds the document; you build the response
app.get('/feed', (c) => {
  const feed = new FeedKit({
    title: 'Example Blog',
    id: 'https://example.com/',
    link: 'https://example.com/',
    copyright: '',
  })
  for (const p of posts) {
    feed.addItem({ title: p.title, link: p.url, date: p.date, content: p.body })
  }

  // Format choice, Content-Type, negotiation, ETag/304, HEAD and caching are all up to you:
  return c.body(feed.rss2(), 200, { 'Content-Type': 'application/rss+xml' })
})
```

hono-feed なら、前の例と同じ `serveFeed` の呼び出し 1 つで済み、ネゴシエーション、`304`、キャッシュも処理されます。

もう 1 つの違いは、動く環境の広さです。多くのフィードライブラリは Node.js 向けに書かれていて、`Buffer`、`stream`、`fs` などの組み込みモジュールを、直接または依存パッケージを通して使います。Cloudflare Workers、Vercel Edge、Deno、Bun では、ポリフィルの追加や `nodejs_compat` フラグの有効化が必要になったり、そもそも動かなかったりします。hono-feed は**依存がなく**、Web 標準の API だけを使うので、同じコードがどの環境でもそのまま動きます。

| | 手書き | フィードライブラリ | hono-feed |
| --- | --- | --- | --- |
| XML エスケープと日付形式 | 自分で対応 | 対応済み | 対応済み |
| RSS + Atom + JSON | 1 形式ごとにルートが増える | たいてい 3 つとも対応 | 3 つとも対応、ネゴシエーション付き |
| HTTP の層 (ネゴシエーション、`ETag` / `304`、`HEAD`、キャッシュ) | 自前 | 自前 | 組み込み済み |
| 出力 | 文字列 | 文字列 | `Response` |
| Workers / Vercel / Deno / Bun / Node | コード次第 | 依存パッケージ次第 | どこでも動く (Web 標準) |

## インストール

```sh
npm install hono-feed # or: pnpm add hono-feed / bun add hono-feed
```

以降の例は ESM の `import` で書いています。CommonJS でも、`require('hono-feed')` や各サブパス (`hono-feed/renderer`、`hono-feed/discovery` など)から同じ名前を読み込めます。

## クイックスタート

フィードを作り、記事を追加して、`serveFeed` に渡します。

```ts
import { Hono } from 'hono'
import { Feed, serveFeed } from 'hono-feed'

const app = new Hono()

app.get('/feed', (c) => {
  const feed = new Feed({
    title: 'Example Blog',
    link: 'https://example.com/',
    description: 'Notes and writing',
    author: { name: 'You' }, // Atom requires an author on the feed or on every item
    updated: new Date(),
  })

  feed.addItem({
    title: 'Hello, world',
    link: 'https://example.com/hello',
    published: new Date('2026-06-29'),
    content: '<p>My first post.</p>',
  })

  // Looks at the Accept header and replies with RSS, Atom or JSON (RSS by default).
  return serveFeed(c, feed)
})

export default app
```

このエンドポイント 1 つで、ルートを増やさずに 3 つのフォーマットを配信できます。フィードリーダーには RSS が、`application/json` を求めるクライアントには JSON Feed が返ります。

ビルダーを使わずにデータをそのまま渡す場合は、オブジェクトを `serveFeed` に渡します。

```ts
return serveFeed(c, { options: { title: 'Example Blog', updated: new Date() }, items: [] })
```

## フォーマットの選び方

既定では、フォーマットはネゴシエーションで決まります。`/rss.xml`、`/atom.xml`、`/feed.json` のように、エンドポイントごとにフォーマットを固定したい場合は `format` を指定します。

```ts
import { Hono } from 'hono'
import { serveFeed } from 'hono-feed'

const app = new Hono()

// `buildFeed()` stands for your own function that returns a Feed (or `{ options, items }`).
app.get('/rss.xml', (c) => serveFeed(c, buildFeed(), { format: 'rss' }))
app.get('/atom.xml', (c) => serveFeed(c, buildFeed(), { format: 'atom' }))
app.get('/feed.json', (c) => serveFeed(c, buildFeed(), { format: 'json' }))
```

`format` を指定しない場合、`serveFeed` は次の順に確認し、最初に一致したものを使います。

1. クエリの `?format=rss|atom|json`。`detectFromQuery: true` (または `detectFormatFromQuery: true` だけ)で有効にした場合のみ
2. `.rss` / `.atom` / `.json` / `.xml` のような URL の拡張子。既定で有効
3. `Accept` ヘッダー (q 値を考慮)
4. `defaultFormat` (既定は `'rss'`)

ネゴシエーションしたレスポンスには `Vary: Accept` が付くので、キャッシュはフォーマットごとに分けて保存されます。フォーマットを固定したエンドポイントは、ヘッダーで内容が変わらないので付きません。

### クエリでバージョンを選ぶ

`detectFromQuery: true` にすると、`?version=` でバージョンも選べるようになります。値は、決まったフォーマットのバージョンの型として解釈します。`rss` なら `RssVersion`、`atom` なら `AtomVersion`、`json` なら `JsonFeedVersion` です。`serveFeed(...)` に渡した `rssVersion` などのように、コードで指定したバージョンは常にクエリより優先されます。

```ts
app.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFromQuery: true }))
// GET /feed?format=rss&version=0.91
```

受け付ける値 ([フィードのバージョン](#フィードのバージョン)を参照)以外には `400 Bad Request` を返します。値は有効でもフィードのデータが条件を満たさない場合、たとえば `language` がないのに `?version=0.91` を指定した場合は、例外を投げずに `422 Unprocessable Entity` を返します。原因がリクエストにあるためです。コードで指定したバージョンが同じ理由で失敗したときは、ルートの不具合なので例外を投げます。どちらのエラーレスポンスも、`cacheControl` の設定にかかわらず `Cache-Control: no-store` を付けます。フィードのデータが変われば、同じ URL でも成功するようになるためです。

`detectFromQuery` は `detectFormatFromQuery` と `detectVersionFromQuery` の両方を有効にします。フォーマットだけ、またはバージョンだけを検出したい場合は、どちらか一方を指定します。

```ts
// Only ?format= is honoured; ?version= (if present) is ignored.
app.get('/feed', (c) => serveFeed(c, buildFeed(), { detectFormatFromQuery: true }))
```

どちらのクエリパラメーター名も変更できます。たとえば URL を短くしたいときに使えます。

```ts
app.get('/feed', (c) =>
  serveFeed(c, buildFeed(), {
    detectFromQuery: true,
    formatQueryParam: 'f',
    versionQueryParam: 'v',
  }),
)
// GET /feed?f=rss&v=0.91
```

## Cache-Control

`cacheControl` には、ヘッダーの値を文字列で渡せます。ただ、ディレクティブを手書きすると、カンマの付け忘れや綴りの誤りに気づきにくいので、`CacheControlDirectives` オブジェクトも受け付けます。

```ts
app.get('/feed', (c) =>
  serveFeed(c, buildFeed(), {
    cacheControl: { public: true, maxAge: 600, staleWhileRevalidate: 60 },
  }),
)
// Cache-Control: public, max-age=600, stale-while-revalidate=60
```

| Field | Directive |
| --- | --- |
| `public` / `private` | `public` / `private` |
| `noStore` / `noCache` | `no-store` / `no-cache` |
| `maxAge` / `sMaxAge` | `max-age=<n>` / `s-maxage=<n>` |
| `mustRevalidate` / `proxyRevalidate` | `must-revalidate` / `proxy-revalidate` |
| `immutable` | `immutable` |
| `staleWhileRevalidate` / `staleIfError` | `stale-while-revalidate=<n>` / `stale-if-error=<n>` |

`false` を指定すると、ヘッダーを送りません。

必要なディレクティブがオブジェクトの項目でそろうなら、オブジェクト形式をおすすめします。ディレクティブ名の誤りやカンマの付け忘れが起きないためです。文字列形式も引き続きサポートしています。`CacheControlDirectives` にないディレクティブやベンダー拡張は、文字列で指定してください。

## 追加のレスポンスヘッダー

`serveFeed` を自分でラップしなくて済むように、省略可能なヘッダーを 2 つ用意しています。どちらも既定では送りません。

- `robots` は `X-Robots-Tag` を送ります。`robots: 'noindex'` を指定すると、フィードは検索結果に出なくなり、リーダーからは引き続き取得できます。
- `contentDisposition` は `Content-Disposition` を送ります。`{ filename: 'feed.xml' }` なら `inline; filename="feed.xml"` になります。`type: 'attachment'` を追加すると、ブラウザーで表示せずダウンロードさせます。文字列を渡した場合は、そのまま送ります。ファイル名が ASCII 以外なら、RFC 8187 の `filename*` も付きます。どちらの値も制御文字を含むと例外を投げるので、ユーザー入力から作った値でヘッダーが分割されることはありません。

```ts
serveFeed(c, input, {
  robots: 'noindex',
  contentDisposition: { filename: 'feed.xml', type: 'attachment' },
})
```

CORS は `hono/cors` で対応できるので、このパッケージでは扱いません。

## 304 で処理を省く

既定では、`serveFeed` はシリアライズした本文から ETag を計算します。そのため `304` を返せるのは、フィードを最後まで組み立てた*後*です。`input` をデータベースから読み込んでいる場合、新しい記事がないポーリングでも毎回クエリを実行することになります。フィードリーダーは頻繁にポーリングするので、この無駄は積み重なります。

次の 2 つのオプションで、この無駄を省けます。併用もできます。

- `etagFrom` には、シリアライズ前に低コストで取れる値を返す関数を渡します。コンテンツのリビジョンや `max(updated_at)` の結果などです。`serveFeed` は `input` に触れる*前*に、この値を `If-None-Match` と照合し、一致すればすぐに `304` を返します。
- `input` に値ではなく関数 `(): FeedInput | Feed | Promise<...>` を渡すと、レスポンスの本文が必要になったときにだけ呼ばれます。`etagFrom` で `304` を返した場合は呼ばれません。

```ts
app.get('/feed', (c) =>
  serveFeed(
    c,
    () => db.getFeedInput(), // only called when a body is actually needed
    { etagFrom: () => db.getRevision() }, // cheap: no need to load the full feed
  ),
)
```

`etagFrom` は値でも `Promise` でも返せます。`etagFrom` か関数の `input` を使うと、`serveFeed` の戻り値の型は `Response | Promise<Response>` になります。この型はオーバーロードで決まるので、TypeScript が自動で判別します。ほかの例のような通常の呼び出しは、引き続き `Response` を返します。

注意点は次のとおりです。

- この段階で確認できるのは `If-None-Match` だけです。`If-Modified-Since` と比べる `updated` の日付が、まだないためです。RFC 9110 §13.1.3 では、`If-None-Match` を含むリクエストは `If-Modified-Since` を無視するので、よくある再検証はこれで処理できます。`If-Modified-Since` だけを持つリクエストでは、通常どおり `input` を解決します。
- 一致しなかった場合は、`etagFrom` の値がレスポンスの `ETag` になります (`etag` オプションは無視されます)。値をそのまま使うか `W/"…"` で包むかは、独自の `etag` 関数と同じ規則です。値に `"`、空白、制御文字、Latin-1 の範囲外の文字が含まれていると、引用符で囲んであっても例外を投げます。ETag として不正な形になるためです ([RFC 9110 §8.8.3](https://www.rfc-editor.org/rfc/rfc9110#section-8.8.3))。
- `strictAccept` による `406` と、不正な `?version=` による `400` は、`etagFrom` や `input` に触れる前に判定されます。

## ミドルウェアでオプションを共有する

すべてのルートに同じオプションを書く代わりに、`feedMiddleware` で一度だけ設定できます。呼び出しごとに上書きもできます。

```ts
import { Hono } from 'hono'
import { feedMiddleware, type FeedMiddlewareEnv } from 'hono-feed'

const app = new Hono<FeedMiddlewareEnv>()

app.use('*', feedMiddleware({ cacheControl: 'public, max-age=600' }))

// c.var.serveFeed already has the options above.
app.get('/feed', (c) => c.var.serveFeed(buildFeed()))
```

## `c.render()` を使う

Hono のレンダラーの書き方に合わせたい場合は、`feedRenderer` を使うと `c.render` から `serveFeed` を呼べます。`jsxRenderer` が HTML で行うのと同じ仕組みです。ルートのミドルウェアとして渡し、`c.render(input)` を返してください。

```ts
import { Hono } from 'hono'
import { feedRenderer } from 'hono-feed/renderer'

const app = new Hono()

app.get('/feed', feedRenderer({ baseUrl: 'https://example.com' }), (c) =>
  c.render(buildFeed(), { format: 'atom' }),
)
```

> [!NOTE]
> `feedRenderer` は Hono のグローバルな `ContextRenderer` 型を拡張します。そのため、どこかで `hono-feed/renderer` を import すると、プロジェクト全体で `c.render()` がフィードを受け取る型になります。`jsxRenderer` も同じトレードオフを持っています。専用のエントリーポイントに分けてあるので、型の拡張は import したときだけ有効になります。ヘルパーを使えるルートを限りたい場合は、代わりに [`feedMiddleware`](#ミドルウェアでオプションを共有する) を使ってください。

## 静的サイト生成

Hono の [`toSSG`](https://hono.dev/docs/helpers/ssg) を使うと、ビルド時にフィードをファイルとして書き出せます。`toSSG` はレスポンスの `Content-Type` からファイルの拡張子を決めますが、フィードの MIME タイプを知らないため、対応づけがないと JSON のフィードが `feed.json.html` として保存されます。`feedExtensionMap` は、これらを `.xml` (RSS と Atom)と `.json` に対応づけます。`toSSG` は渡されたマップを自身のマップの代わりに使うので、Hono の `defaultExtensionMap` と合成して渡してください。

```ts
import { Hono } from 'hono'
import { defaultExtensionMap, toSSG } from 'hono/ssg'
import { feedExtensionMap, serveFeed } from 'hono-feed'

const app = new Hono()
app.get('/rss', (c) => serveFeed(c, buildFeed(), { format: 'rss' })) // -> rss.xml
app.get('/feed.json', (c) => serveFeed(c, buildFeed(), { format: 'json' })) // -> feed.json

await toSSG(app, fs, { extensionMap: { ...defaultExtensionMap, ...feedExtensionMap } })
```

## フィードに含める内容

`new Feed(options)` でチャンネルの情報を指定し、`feed.addItem(item)` で記事を追加します。どのフォーマットでも必須なのは `title` だけです。ほかの項目は共通モデルでは省略可能で、各フォーマットの対応する項目に変換されます。さらに各フォーマットは、*その仕様*が必須とする項目があるかを確認します (例の後の表を参照)。

```ts
import { Feed } from 'hono-feed'

const feed = new Feed({
  title: 'Example Blog', // required
  link: 'https://example.com/',
  description: 'Notes and writing',
  language: 'en',
  author: { name: 'Ada', email: 'ada@example.com' },
  updated: new Date(),
})

feed.addItem({
  title: 'Hello, world', // required
  link: 'https://example.com/hello',
  description: 'A short summary',
  content: '<p>The full HTML body.</p>',
  published: new Date('2026-06-29'),
  categories: [{ term: 'intro' }],
})
```

仕様に反するドキュメントを出力しないよう、`serveFeed` は事前にフォーマットごとの要件を確認し、満たされていなければ `TypeError` を投げます。

| フォーマット | フィードに必要なもの | 各記事に必要なもの |
| --- | --- | --- |
| RSS | `link` (なければ `feedUrl`、さらにリクエスト URL で代替) | なし |
| Atom | `author` (フィードか、すべての記事のどちらかに) · 記事がないときは `updated` · `id` は絶対 IRI | `id` または `link` (id は絶対 IRI) · `updated` または `published` · `link` または `content` |
| JSON Feed | なし | `id` または `link` · `content` または `description` |

非推奨のバージョンでは、要件がいくつか増えます。たとえば RSS 0.91 では `language` が必須です。これらも同じように具体的なエラーメッセージで知らせます。

`Enclosure.length` は共通モデルでは省略可能ですが、RSS の `<enclosure>` ではこの属性が必須です。未設定の場合、RSS Best Practices Profile ("If the length of an enclosure cannot be determined, a publisher SHOULD use a length of zero")に従い、RSS は `length="0"` を出力します。JSON Feed では省略可能なので、代わりに `size_in_bytes` を出力しません。

記事には enclosure を複数設定できます。RSS Best Practices Profile は 1 記事に 1 つを推奨しているので、RSS は最初の 1 つだけを出力します。Atom で数が制限されているのは `rel="alternate"` のリンクだけなので ([RFC 4287 §4.1.2](https://www.rfc-editor.org/rfc/rfc4287#section-4.1.2))、enclosure ごとに `<link rel="enclosure">` を出力します。JSON Feed では全部を `attachments` に入れます。

記事の `comments` の URL は、RSS 2.0 では `<comments>`、Atom 1.0 では `<link rel="replies">` (RFC 4685)になります。JSON Feed には対応するものがありません。

> [!TIP]
> hono-feed は XML エスケープを行いますが、HTML エンティティのエンコードは行いません。任意のテキストを `content` や `description` に入れる安全な HTML に変換したいときは、[`he`](https://www.npmjs.com/package/he) (`he.encode(text)`)と、型定義の [`@types/he`](https://www.npmjs.com/package/@types/he) を使ってください。

## 本文中の相対 URL を絶対化する

`baseUrl` で絶対 URL になるのは、URL を持つ*項目* (`link`、`enclosure.url` など)だけです。`content` や `description` に入れた HTML の中身は変わりません。フィードリーダーには `<img src="/a.png">` や `<a href="/post">` の基準になるページがないので、CMS から取った HTML の画像やリンクが表示できなくなります。フィードのオプションで `absolutizeContent: true` を指定すると、これらを書き換えます。

```ts
new Feed({ title: 'Blog', link: 'https://example.com/', absolutizeContent: true })
// <img src="/a.png"> -> <img src="https://example.com/a.png">
```

開始タグの中にある相対的な `src`、`href`、`poster`、`srcset` の値を、`baseUrl` を基準に書き換えます。`serveFeed` では、`baseUrl` の既定値はリクエストの origin です。基準になる URL がない場合は何も書き換えません。本文のテキスト、コメント、CDATA、`<script>` と `<style>` の中身はそのままです。すでに絶対 URL の値、フラグメント、`mailto:` や `data:` のようなほかのスキームの値も、そのまま残します。RSS、Atom、JSON Feed のすべてに適用され、既定では無効です。

## オプション

`serveFeed(c, input, options?)` のオプションの一覧です。

| オプション | 型 | 既定値 | 内容 |
| --- | --- | --- | --- |
| `format` | `FeedFormat` | – | フォーマットを固定し、ネゴシエーションを行わない |
| `defaultFormat` | `FeedFormat` | `'rss'` | ネゴシエーションで一致するものがないときに使う |
| `detectFromExtension` | `boolean` | `true` | `.rss` / `.atom` / `.json` / `.xml` からフォーマットを読み取る |
| `detectFromQuery` | `boolean` | `false` | `detectFormatFromQuery` と `detectVersionFromQuery` の両方を有効にする |
| `detectFormatFromQuery` | `boolean` | `detectFromQuery` | `?format=` からフォーマットを読み取る |
| `detectVersionFromQuery` | `boolean` | `detectFromQuery` | `?version=` からバージョンを読み取る |
| `formatQueryParam` | `string` | `'format'` | フォーマットの検出に使うクエリパラメーター名 |
| `versionQueryParam` | `string` | `'version'` | バージョンの検出に使うクエリパラメーター名 |
| `strictAccept` | `boolean` | `false` | Accept ヘッダーがすべてのフォーマットを明示的に拒否している (`q=0`)とき、`defaultFormat` に戻さず `406 Not Acceptable` を返す |
| `cacheControl` | `string \| CacheControlDirectives \| false` | `'public, max-age=3600'` | `Cache-Control` ヘッダー ([Cache-Control](#cache-control) を参照。`false` で省略) |
| `etag` | `boolean \| ((body: string) => string)` | `true` | `ETag` を送り、一致したら `304` を返す。`true` は組み込みの弱い FNV-1a-64 ハッシュ、関数は独自のタグ (すでに管理しているリビジョンなど)、`false` は送らない |
| `etagFrom` | `() => string \| Promise<string>` | – | `input` の解決やシリアライズをせずに、低コストで取れる値で `If-None-Match` に答える ([304 で処理を省く](#304-で処理を省く)を参照) |
| `lastModified` | `boolean` | `true` | `feed.updated` から `Last-Modified` を送る |
| `baseUrl` | `string` | リクエストの origin | 相対 URL を絶対 URL に変換するときの基準 |
| `pretty` | `boolean` | `false` | 出力をインデントして読みやすくする |
| `rssVersion` | `RssVersion` | `'2.0'` | 出力する RSS のバージョンと構造 |
| `atomVersion` | `AtomVersion` | `'1.0'` | 出力する Atom のバージョン |
| `jsonFeedVersion` | `JsonFeedVersion` | `'1.1'` | 出力する JSON Feed のバージョン |
| `xmlVersion` | `XmlVersion` | `'1.0'` | XML 宣言のバージョン。Atom と RSS 0.90 では `'1.1'` を拒否する (仕様が XML 1.0 を要求するため) |
| `suppressDeprecationWarnings` | `boolean` | `false` | 非推奨バージョンの警告を出さない |

## フィードのバージョン

既定の **RSS 2.0**、**Atom 1.0**、**JSON Feed 1.1** は現在推奨されているバージョンなので、ほとんどのプロジェクトでは変更する必要がありません。各オプションはユニオン型なので、エディターは有効な値だけを候補に出します。

| Option | Accepted values | Default |
| --- | --- | --- |
| `rssVersion` | `'2.0'`, `'1.1'`, `'1.0'`, `'0.94'`, `'0.93'`, `'0.92'`, `'0.91'`, `'0.90'` | `'2.0'` |
| `atomVersion` | `'1.0'`, `'0.3'` | `'1.0'` |
| `jsonFeedVersion` | `'1.1'`, `'1'` | `'1.1'` |
| `xmlVersion` | `'1.0'`, `'1.1'` | `'1.0'` |

古いバージョンを使う場合は、**RSS に 2 つの系統がある**ことに注意してください。`0.91` から `0.94` と `2.0` は、おなじみの `<rss version="…">` という形です。RDF 系統はまったく別の形のドキュメントです。`0.90` は Netscape による最初の "RDF Site Summary"、`1.0` は Dublin Core とコンテンツのモジュールを加えたもの、`1.1` は `<Channel>` をルートにしたものです。RSS 1.0 と 1.1 は**サポート対象で、非推奨ではありません**。RDF 形式を求める利用者がいる場合に使ってください。

> [!WARNING]
> **RSS 0.9x、Atom 0.3、JSON Feed 1.0 は非推奨です。** 有効な出力は引き続き生成しますが、それぞれコード付きの `DeprecationWarning` (`HONOFEED_DEP000N`。一覧は [HONOFEED\_DEP.ja.md](HONOFEED_DEP.ja.md) を参照)を一度だけ出力します。出力には、Node.js では `process.emitWarning`、エッジランタイムでは `console.warn` を使います。警告を止めるには、`suppressDeprecationWarnings: true` を指定するか、環境変数 `HONO_FEED_NO_DEPRECATION` を設定するか、Node.js を `--no-deprecation` で起動します。

## ポッドキャスト

RSS 2.0 では、`FeedOptions` (フィード単位)と `FeedItem` (エピソード単位)の `podcast` フィールドで、型付きのポッドキャストのメタデータを指定できます。対象は、Apple Podcasts、Spotify、ほとんどのディレクトリが求める iTunes 名前空間と、Podcasting 2.0 名前空間です。`xmlns:itunes` と `xmlns:podcast` は、フィードがその名前空間の項目を使っているときだけ自動で宣言されます。

```ts
const feed = new Feed({
  title: 'My Show',
  link: 'https://example.com/',
  podcast: {
    author: 'Ada',
    category: ['Technology'],
    explicit: false,
    image: 'https://example.com/cover.jpg',
    owner: { name: 'Ada', email: 'ada@example.com' },
    type: 'episodic',
    subtitle: 'A show about things',
    summary: 'A longer description of the show, shown in place of <description> by some apps.',
    // block/complete emit an element only when true (Apple documents the value "Yes"); false or unset emits nothing.
    block: false,
    complete: false,
    // newFeedUrl: 'https://example.com/new-feed.xml', // set only once the feed has moved
    // Podcasting 2.0:
    guid: '917393e3-1b1e-5cef-ace4-edaa54e1f810',
    locked: true,
    funding: [{ url: 'https://example.com/support', text: 'Support the show' }],
  },
})

feed.addItem({
  title: 'Episode 1',
  link: 'https://example.com/1',
  enclosure: { url: 'https://example.com/1.mp3', type: 'audio/mpeg' },
  podcast: {
    duration: 1800, // itunes:duration, in seconds
    episode: 1,
    season: 1,
    episodeType: 'full',
    title: 'Pilot', // itunes:title: the episode title without numbering
    block: false,
    // Podcasting 2.0:
    transcript: [{ url: 'https://example.com/1.vtt', type: 'text/vtt' }],
    chapters: { url: 'https://example.com/1-chapters.json' },
  },
})
```

`item.podcast.duration` は省略可能です。未設定の場合、`itunes:duration` には記事の `enclosure.duration` ([前述](#フィードに含める内容))を使います。そのため、`podcast` に同じ長さを書き直す必要はありません。

`podcast` は、RSS 2.0 以外の RSS バージョン、Atom、JSON Feed では無視されます。対応する項目がないためです。`customNamespaces` に `xmlns:itunes` や `xmlns:podcast` を指定した場合は、自動の宣言より常にそちらが優先されます。

### Podcasting 2.0 のその他のタグ

`guid` / `locked` / `funding` / `transcript` / `chapters` のほかに、次の [Podcasting 2.0](https://github.com/Podcastindex-org/podcast-namespace) の要素を扱えます。

| 要素 | フィード (`options.podcast`) | エピソード (`item.podcast`) |
| --- | --- | --- |
| `podcast:person` | `person: [{ name, role?, group?, img?, href? }]` | 同じ |
| `podcast:license` | `license: { identifier, url? }` | 同じ |
| `podcast:location` | `location: { name, geo?, osm? }` | 同じ |
| `podcast:images` | `images: { srcset }` | 同じ |
| `podcast:socialInteract` | `socialInteract: [{ protocol, uri?, accountId?, accountUrl?, priority? }]` | 同じ |
| `podcast:medium` | `medium: 'podcast' \| 'music' \| 'video' \| …` | なし |
| `podcast:trailer` | `trailer: [{ title, url, pubDate, length?, type?, season? }]` | なし |
| `podcast:season` | なし | `podcastSeason: { number, name? }` |
| `podcast:episode` | なし | `podcastEpisode: { number, display? }` |

```ts
feed.addItem({
  title: 'Episode 12.5',
  link: 'https://example.com/12-5',
  podcast: {
    person: [{ name: 'Ann Host', role: 'host', img: '/ann.jpg' }],
    license: { identifier: 'CC-BY-4.0' },
    podcastSeason: { number: 2, name: 'Race to Mars' },
    podcastEpisode: { number: 12.5, display: 'Ch.12.5' },
  },
})
```

URL (`img`、`href`、ライセンスの `url`、`uri`、`accountUrl`、トレーラーの `url`)は `baseUrl` を基準に絶対 URL になります。`podcastSeason` と `podcastEpisode` を iTunes の `season` と `episode` から分けているのは、Podcasting 2.0 の要素には名前や表示用のラベルと、小数の番号を指定できるためです。`podcast:value` (Value4Value)と `podcast:liveItem` は扱いません。必要なら `customXml` を使ってください。

## フィードの発見

フィードは、配信するだけでなく、ブラウザーやフィードリーダーに*見つけてもらう*必要があります。`hono-feed/discovery` は、それらが探す `<link rel="alternate">` タグと、同じ内容の HTTP の `Link` ヘッダーを生成します。`serveFeed` と同じ MIME タイプの表から作るので、両者の内容は常に一致します。

HTML の `<head>` に入れる場合は次のようにします。

```ts
import { feedLinksHtml } from 'hono-feed/discovery'

app.get('/', (c) =>
  c.html(`
    <head>
      ${feedLinksHtml({ title: 'My Blog', rss: '/feed.rss', atom: '/feed.atom' })}
    </head>
  `),
)
// <link rel="alternate" type="application/rss+xml" title="My Blog" href="/feed.rss">
// <link rel="alternate" type="application/atom+xml" title="My Blog" href="/feed.atom">
```

`hono/jsx` では、`raw()` を使わずに、`feedLinks()` の結果を `<link>` 要素に変換します。

```tsx
import { feedLinks } from 'hono-feed/discovery'

const FeedLinks = () => (
  <>
    {feedLinks({ title: 'My Blog', rss: '/feed.rss', atom: '/feed.atom' }).map((l) => (
      <link rel={l.rel} type={l.type} href={l.href} title={l.title} />
    ))}
  </>
)
```

`feedLinks(options)` は、同じデータを文字列ではなく配列 (`{ rel, type, href, title? }[]`)で返します。JSX など、使っているテンプレートの仕組みに合わせて使えます。どちらの関数も `baseUrl` を受け取り、相対のフィード URL を絶対 URL にできます。指定しない場合、`href` は渡した値のままです。相対 URL はブラウザーが現在のページを基準に解決するので、多くの場合はそれで問題ありません。

HTTP ヘッダーで同じことをするには ([RFC 8288](https://www.rfc-editor.org/rfc/rfc8288))、ミドルウェアの `feedLinkHeader` を使います。設定したフォーマットごとに `Link` ヘッダーを 1 つ追加しますが、対象は `Content-Type` が HTML のレスポンスだけです。フィードのレスポンスには、別のフォーマットへのリンクを付ける必要がないためです。

```ts
import { feedLinkHeader } from 'hono-feed/discovery'

app.use('*', feedLinkHeader({ rss: '/feed.rss' }))
// Link: </feed.rss>; rel="alternate"; type="application/rss+xml"
```

## OPML

複数のフィードを公開しているサイトや、ほかの人のフィードをまとめているサイトは、[OPML](http://opml.org/spec2.opml) の購読リストを提供できます。フィードリーダーがこのファイルを取り込むと、含まれるフィードをまとめて購読できます。`serveOpml` は `serveFeed` と同じキャッシュの挙動 (`Cache-Control`、弱い `ETag`、`dateModified` からの `Last-Modified`、`304`、`HEAD`)で配信し、`toOPML` は文字列だけを返します。

```ts
import { serveOpml } from 'hono-feed'

app.get('/subscriptions.opml', (c) =>
  serveOpml(c, {
    title: 'My subscriptions',
    ownerName: 'Ada',
    dateModified: new Date('2026-06-29'),
    outlines: [
      { text: 'Example Blog', xmlUrl: '/feed.xml', htmlUrl: '/' }, // type defaults to "rss"
      {
        text: 'Tech', // an outline with children is a folder
        children: [{ text: 'Another', type: 'atom', xmlUrl: 'https://a.example/atom' }],
      },
    ],
  }),
)
```

相対の `xmlUrl` / `htmlUrl` / `ownerId` は `baseUrl` (既定はリクエストの origin)を基準に絶対 URL になります。すべてのアウトラインに `text` が必要です。`feedExtensionMap` は `text/x-opml` を `.opml` に対応づけるので、このルートは[静的サイト生成](#静的サイト生成)でも使えます。

## WebSub

[WebSub](https://www.w3.org/TR/websub/) (旧 PubSubHubbub)への対応は、独立した 2 つの機能に分かれています。リーダーがハブを見つけられるようにする機能と、新しいコンテンツをハブに知らせる機能です。

ハブを見つけてもらうには、`FeedOptions` の `hub` を指定します。`rel="hub"` のリンクが出力され、リーダーは購読先が分かります (RSS と Atom では `<atom:link rel="hub">`、JSON Feed では `hubs`)。

```ts
const feed = new Feed({
  title: 'My Blog',
  link: 'https://example.com/',
  hub: 'https://pubsubhubbub.appspot.com/', // or string[] for more than one hub
})
```

`serveFeed` は、ハブとフィード自身の URL を HTTP の `Link` ヘッダー (`<…>; rel="hub", <…>; rel="self"`)でも送ります。WebSub でハブを見つけるためのヘッダー形式で、ハブや購読者はドキュメントを解析しなくても URL が分かります。

ハブに知らせるには `notifyHub()` を使います。フィードが更新されたことがハブに伝わるので、購読者は次のポーリングを待たずに更新を受け取れます。WebSub §6 (Publishing) は、公開者にこの通知を求めていますが、方法は定めていません。そのため `notifyHub` は、実際のハブが受け付けている PubSubHubbub 0.4 の "publish" ping を送ります。

```ts
import { notifyHub } from 'hono-feed'

const results = await notifyHub(
  'https://pubsubhubbub.appspot.com/', // hub(s) — string or string[]
  'https://example.com/feed.rss', // feed URL(s) that changed — string or string[]
)
// [{ hub: 'https://pubsubhubbub.appspot.com/', ok: true, status: 204 }]
```

Cloudflare Workers など、レスポンスを返すと処理が打ち切られるランタイムでは、Promise を `waitUntil` に渡してください。渡さないと、ハブに届く前にリクエストが中断されることがあります。

```ts
app.post('/publish', async (c) => {
  await savePost(c)
  c.executionCtx.waitUntil(notifyHub('https://pubsubhubbub.appspot.com/', 'https://example.com/feed.rss'))
  return c.text('ok')
})
```

`notifyHub` が返す Promise は reject されません。2xx 以外のレスポンス、ネットワークエラー、中断されたリクエスト (タイムアウトさせたいときは `{ signal }` を渡します)は、すべて戻り値の結果で知らせます。そのため、届かないハブが 1 つあっても、公開の処理全体が失敗することはありません。どの場合も、購読者は次のポーリングで更新を受け取れます。

## ページネーション

`FeedOptions` の `paging` で、[RFC 5005](https://www.rfc-editor.org/rfc/rfc5005) (Feed Paging and Archiving)のページングとアーカイブを扱えます。1 つのドキュメントで送るには大きすぎるフィード向けです。

```ts
const feed = new Feed({
  title: 'My Blog',
  link: 'https://example.com/',
  paging: {
    next: '/feed?page=3', // rel="next"
    prev: '/feed?page=1', // rel="previous" (RFC 5005's term, not "prev")
    first: '/feed?page=1', // rel="first"
    last: '/feed?page=10', // rel="last"
  },
})
```

RSS 2.0 と Atom 1.0 は、設定した項目ごとに `atom:link` か `link` を 1 つ出力します。JSON Feed が対応するのは `next` だけで、`next_url` になります。仕様にほかの項目に相当するものがないためです。

`paginate()` を使えば、これらのリンクを自分で組み立てずに済みます。現在のページの記事を切り出し、それに合う `paging` を返します。1 から始まる `page`、`perPage`、`url(page)` 関数を渡してください。`page` にはクエリ文字列の値をそのまま渡せます。解釈できない値はページ 1 とみなし、最後を超えたページは最後のページとして扱います。

```ts
import { paginate, serveFeed } from 'hono-feed'

app.get('/feed', (c) => {
  const { items, paging } = paginate(posts, {
    page: c.req.query('page'),
    perPage: 20,
    url: (page) => `/feed?page=${page}`,
  })
  return serveFeed(c, { options: { title: 'My Blog', link: 'https://example.com/', paging }, items })
})
```

`next` と `prev` は、そのページがあるときだけ設定されます。`first` と `last` は、ページが複数あるときに設定されます。範囲外のページに 404 を返したい場合のために、`page` と `totalPages` も返します。

RFC 5005 の §2 と §4 に対応する項目が、ほかに 2 つあります。`complete` (§2)は、このドキュメントが*フィード全体*を含むことを示します。`archive` (§4)は、内容が変わらないアーカイブページであることを示します。`cacheControl: { immutable: true }` と組み合わせるのに向いています。それぞれ `<fh:complete/>` と `<fh:archive/>` を出力し、どちらかを設定したときだけ `xmlns:fh` を自動で宣言します。両方を同時に設定すると例外を投げます。

```ts
paging: {
  archive: true, // this page never changes; safe to cache forever
  current: '/feed', // rel="current": the document that always has the latest entries
  prevArchive: '/archive/2', // rel="prev-archive": the preceding archive page
  nextArchive: '/archive/4', // rel="next-archive": the following archive page
}
```

`prevArchive` と `nextArchive` を使うと、リーダーはアーカイブされたフィードの履歴を 1 ページずつたどれます。アーカイブページは、もともとそのためのものです。

`paging` のほかの項目と同じく、`complete`、`archive`、`current`、`prevArchive`、`nextArchive` は RSS 2.0 と Atom 1.0 だけが対象です。JSON Feed にはこれらに対応するものがありません。

## RSS チャンネルの追加要素

`<channel>` の要素のうち、いくつかは Atom にも JSON Feed にも相当するものがありません。そのため共通モデルには含めず、`FeedOptions` の通常のフィールドとして用意しています。`language` や `copyright` と同じく、すべての `<rss version="…">` 構造 (0.91 から 2.0)で使えます。

```ts
const feed = new Feed({
  title: 'My Blog',
  link: 'https://example.com/',
  webmaster: { name: 'Ada', email: 'webmaster@example.com' }, // <webMaster>: email required, like author
  docs: true, // <docs>: true emits the RSS 2.0 spec URL; a string is emitted as-is
  skipHours: [0, 1, 2], // <skipHours><hour>…</hour></skipHours>: GMT hours (0–23) readers can skip
  skipDays: ['Saturday', 'Sunday'], // <skipDays><day>…</day></skipDays>
})
```

記事単位では、`source` に転載元のフィードを記録できます。RSS 2.0 では `<source url="…">Title</source>`、Atom 1.0 では `<source>` (タイトルと `rel="self"` のリンク。RFC 4287 §4.2.11)になります。`title` と `url` (元の*フィード*の URL)はどちらも必須です。JSON Feed には対応するものがありません。

```ts
feed.addItem({
  title: 'A post worth sharing',
  link: 'https://example.com/shared',
  source: { title: 'Original Blog', url: 'https://original.example/feed.xml' },
})
```

`skipHours` に 0 から 23 の範囲外の値を指定すると、例外を投げます。`textInput` と `cloud` (rssCloud)は、意図的に扱っていません。`textInput` はほとんど使われておらず、`cloud` は現在では[前述](#websub)の WebSub に置き換わっています。どちらかが必要なら `customXml` を使ってください。

## Media RSS

`FeedItem` の `media` に指定すると、[Media RSS](https://www.rssboard.org/media-rss) のサムネイルとメディアオブジェクトを追加できます。RSS や Atom の記事にプレビュー画像や動画を付ける、事実上の標準の方法です。`xmlns:media` は、記事のどれかが `media` を設定したときだけ自動で宣言されます (`customNamespaces` に明示した場合は、そちらが優先されます)。

```ts
feed.addItem({
  title: 'New video',
  link: 'https://example.com/video',
  media: {
    thumbnails: [{ url: '/video-thumb.jpg', width: 320, height: 180 }], // <media:thumbnail>
    contents: [{ url: '/video.mp4', type: 'video/mp4', medium: 'video', duration: 42 }], // <media:content>
  },
})
```

URL は、ほかの URL フィールドと同様に `baseUrl` を基準に絶対 URL になります。どのエントリにも `url` が必要です。出力されるのは RSS 2.0 と Atom 1.0 だけで、JSON Feed には対応するものがありません (JSON Feed では記事の `image` を使ってください)。

フィードのオプションで `itemImageAsThumbnail: true` を指定すると、各記事の `image` が RSS 2.0 と Atom 1.0 でも `<media:thumbnail>` として出力されます。Media RSS だけを見るリーダーでもプレビューが表示されます。`media.thumbnails` を設定した記事は、その指定を優先し、サムネイルを追加しません。指定しない場合、`image` は JSON Feed だけに出力されます。

## 追加のリンク

`FeedOptions` と `FeedItem` の `links` で、専用のフィールドから出力するもの以外のリンクを追加できます。たとえば関連ページ、元の情報源 (`via`)、ライセンス ([RFC 4946](https://www.rfc-editor.org/rfc/rfc4946))、別言語版です。各エントリーは、Atom 1.0 では `<link>`、RSS 2.0 では `<atom:link>` として出力されます。JSON Feed には対応するものがなく、ほかのバージョンでは無視されます。

```ts
feed.addItem({
  title: 'Bonjour',
  link: 'https://example.com/fr/bonjour',
  links: [
    { rel: 'alternate', href: '/en/hello', hreflang: 'en', type: 'text/html' },
    { rel: 'via', href: 'https://origin.example/post' },
  ],
})
```

エントリーは `{ rel, href, type?, hreflang?, title?, length? }` の形で、`href` は `baseUrl` を基準に絶対 URL になります。`rel` と `href` は必須です。すでに専用のフィールドがある関係 (`self`、`hub`、`enclosure`、`replies`、ページングのもの)を指定すると例外を投げるので、同じリンクが二重に出力されることはありません。Atom では、`rel: 'alternate'` のリンクは、ほかの alternate リンクと `type` か `hreflang` が異なっている必要があります。`link` から作る alternate リンク (どちらも持たない)も比較の対象です ([RFC 4287 §4.1.1](https://www.rfc-editor.org/rfc/rfc4287#section-4.1.1))。

## カスタムフィールドで拡張する

共通モデルは意図的に小さくしてあります。Dublin Core の追加要素、hono-feed が扱っていない名前空間付きのモジュール、JSON Feed の独自のキーなど、その範囲外のものには、`customXml` と `customNamespaces` (XML 形式向け)、`customJson` (JSON Feed 向け)を使います。どれも `FeedOptions` (フィード単位)と `FeedItem` (記事単位)の両方に指定できます。

```ts
const feed = new Feed({
  title: 'My Show',
  link: 'https://example.com/',
  customNamespaces: { 'xmlns:dcterms': 'http://purl.org/dc/terms/' },
  customXml: [{ name: 'dcterms:license', text: 'https://creativecommons.org/licenses/by/4.0/' }],
})
```

`customXml` は生の文字列ではなく、要素のツリー (`{ name, attrs?, children?, text? }`)です。`text` と `attrs` は組み込みの要素と同じようにエスケープされるので、出力は整形式の XML のままです。要素は、`<channel>` / `<feed>` または `<item>` / `<entry>` の組み込みの子要素の後ろに追加されます。RSS 0.91 から 2.0、RSS 1.0 / 1.1、Atom 1.0 では、バージョンにかかわらず出力します。使うかどうかを呼び出し側が明示的に選ぶ機能だからです。RSS 0.90 と Atom 0.3 では無視します。`customNamespaces` は、ルート要素に `xmlns:*` の宣言を追加します。

`customJson` は、追加のキーを JSON Feed のオブジェクトにマージします。フィード単位、記事単位、またはその両方に指定できます。[JSON Feed の仕様](https://www.jsonfeed.org/version/1.1/#extensions)に従い、独自のキーは `_` で始めてください。組み込みのキーと重なった場合は常に組み込みが優先されるので、フィールドを追加することはできても、hono-feed が設定したものを上書きすることはできません。

## 低レベルのシリアライザー

スナップショットテスト、キュー、Hono 以外の送信手段などでは、文字列だけが欲しい場合があります。`toRSS`、`toAtom`、`toJSONFeed` は、HTTP の処理なしで文字列を返します。

```ts
import { toRSS, toAtom, toJSONFeed } from 'hono-feed'

// For a smaller bundle, import one from 'hono-feed/rss', 'hono-feed/atom' or 'hono-feed/json' instead.

const xml = toRSS({ options, items }, { baseUrl: 'https://example.com' })
```

`serveFeed` はシリアライズの前に、フォーマットごとの仕様の要件 (Atom の author、絶対 IRI の id、必須の日付など)を確認します。シリアライザーは確認しないので、同じ確認が必要なら先に `validateInput` を呼んでください。

```ts
import { toAtom, validateInput } from 'hono-feed'

validateInput({ options, items }, 'atom') // throws TypeError with the same messages serveFeed gives
const xml = toAtom({ options, items }, { baseUrl: 'https://example.com' })
```

## リント

`validateInput` がエラーにするのは、不正なドキュメントになる入力だけです。たとえばタイトルや Atom の author がない場合です。`lintInput` は、仕様上は省略可能でも、リーダーやディレクトリが期待している項目がないことも指摘します。フィードの `description`、`language`、`image` がない、記事に `id`、`author`、日付がない、`podcast` を設定したのにポッドキャストのメタデータが足りない、などです。よくある間違いも見つけます。記事の `id` の重複、未来の日付 (多くはタイムゾーンの取り違え)、`content` や `description` に残った相対 URL、`type` や `length` がない enclosure、長すぎるタイトルや HTML を含むタイトル、`paging` なしで 100 件を超える記事などです。

`lintInput` は例外を投げず、警告を `string[]` で返します。問題がなければ空の配列です。`serveFeed` はこれを呼ばないので、テストや CI で使ってください。

```ts
import { lintInput } from 'hono-feed'

const warnings = lintInput({ options, items }, 'rss')
// e.g. expect(lintInput({ options, items }, 'rss')).toEqual([]) in a CI check
```

すべてのルールに ID (`LintRuleId`) があり、許容するルールを無効にできます。たとえば `lintInput(input, 'rss', { ignore: ['feed-language', 'item-count'] })` のように指定します。`future-date` ルールは現在時刻と比べるので、テストで結果を固定したい場合は `now` を渡してください。

## コントリビュート

コントリビュートを歓迎します。次のような形で参加できます。

- Issue を作成して、新機能を提案したりバグを報告したりする。
- Pull Request を送って、バグや誤字を直したり、コードをリファクタリングしたりする。
- ブログや Twitter などで感想を共有する。
- hono-feed を使ってアプリケーションを作る。

詳しくは [CONTRIBUTING.ja.md](./CONTRIBUTING.ja.md) を参照してください。

## コントリビューター

[すべてのコントリビューター](https://github.com/otnc/hono-feed/graphs/contributors)に感謝します！

<a href="https://github.com/otnc/hono-feed/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=otnc/hono-feed" />
</a>

## 作者

otoneko. https://github.com/otnc

## ライセンス

MIT License のもとで配布しています。詳細は [LICENSE](./LICENSE) を参照してください。
