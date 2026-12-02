# sanity-plugin-shopify-video

Upload videos from Sanity Studio to Shopify. Shopify hosts, transcodes and serves the video. Each video gets its own Shopify `video` metaobject, and Sanity keeps a `shopify.videoAsset` document with the preview image and playback sources.

There is **no API route to host**. The Studio only reads and writes Sanity documents, and a [Sanity Function](https://www.sanity.io/docs/compute-and-ai/functions) does the Shopify work. That means it works the same in a hosted Studio (`*.sanity.studio`) and in a Studio embedded in Next.js, SvelteKit or anything else.

```
Studio                         Content Lake                      Sanity Function           Shopify
──────                         ────────────                      ───────────────           ───────
create asset  ───────────────► status: requested  ─────────────► stagedUploadsCreate ────►
                               private upload ticket ◄─────────
upload file  ──────────────────────────────────────────────────────────────────────────►  staged upload
mark uploaded ───────────────► status: uploaded   ─────────────► fileCreate ───────────────►
                                                                 wait for READY ◄──────────►
                                                                 metaobjectUpsert ─────────►
field updates live ◄────────── status: ready + video data ◄─────
```

## Setup

### 1. Shopify app

Create an app in the [Shopify Dev Dashboard](https://dev.shopify.com/dashboard), install it on your store, and copy its **Client ID** and **Client secret**. It needs these Admin API scopes:

```txt
read_files, write_files,
read_metaobjects, write_metaobjects,
read_metaobject_definitions, write_metaobject_definitions
```

The function creates the `video` metaobject definition the first time it runs, with a `title` text field and a `video` file reference field, readable from the Storefront API. If you'd rather create it yourself, see [Configuration](#configuration).

### 2. Studio plugin

```sh
npm install sanity-plugin-shopify-video
```

```ts
// sanity.config.ts
import {defineConfig} from 'sanity'
import {shopifyVideo} from 'sanity-plugin-shopify-video'

export default defineConfig({
  // ...
  plugins: [shopifyVideo()],
})
```

Use the field type in your schemas:

```ts
defineField({name: 'video', title: 'Video', type: 'shopify.video'})
```

### 3. Sanity Function

Run these from the folder that holds your Sanity config. For an embedded Studio, that's usually the root of your Next.js or SvelteKit app.

If the project has no blueprint yet, create one:

```sh
npx sanity blueprints init
```

Add the function to `sanity.blueprint.ts`:

```ts
import {defineBlueprint} from '@sanity/blueprints'
import {defineShopifyVideoFunction} from 'sanity-plugin-shopify-video/blueprint'

export default defineBlueprint({
  resources: [defineShopifyVideoFunction()],
})
```

Create `functions/shopify-video/index.ts`:

```ts
export {handler} from 'sanity-plugin-shopify-video/function'
```

Deploy, then give the function your Shopify credentials:

```sh
npx sanity blueprints deploy
npx sanity functions env add shopify-video SHOPIFY_SHOP_DOMAIN your-shop.myshopify.com
npx sanity functions env add shopify-video SHOPIFY_CLIENT_ID <client id>
npx sanity functions env add shopify-video SHOPIFY_CLIENT_SECRET <client secret>
```

That's it. Upload a video in the Studio and watch the field go from _Preparing upload_ to _Shopify is processing this video_ to the player. Function logs:

```sh
npx sanity functions logs shopify-video
```

## Reading videos on the frontend

Asset IDs have no `.` in them, so they're readable without a token. The `helpers` entry has no Studio or React dependencies:

```ts
import {pickVideoSource, shopifyVideoProjection} from 'sanity-plugin-shopify-video/helpers'

const query = `*[_type == "page" && slug.current == $slug][0]{
  title,
  video{${shopifyVideoProjection}}
}`

const page = await client.fetch(query, {slug})
const source = pickVideoSource(page.video?.sources) // largest MP4, or the first source
```

The projection returns `status`, `metaobjectId`, `handle` (the metaobject handle), and the Shopify video fields: `id`, `alt`, `filename`, `duration` (ms), `previewImage` and `sources`. `sources` has the same shape as the Storefront API `Video.sources`, including the HLS (`m3u8`) rendition.

## How it works

Each upload is a `shopify.videoAsset` document that moves through these statuses. The function only wakes up for the ones in **bold**, which the Studio (or the function itself) sets to ask for work:

| Status               | Set by             | Meaning                                                                                                               |
| -------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| **`requested`**      | Studio             | New upload. The function creates a Shopify staged upload target.                                                      |
| `preparing`          | Function           | Working on `requested`.                                                                                               |
| `awaitingUpload`     | Function           | A private upload ticket (`shopify-video-upload.<assetId>`) is ready. The Studio uploads the file straight to Shopify. |
| **`uploaded`**       | Studio             | The file is in Shopify's staging bucket. The function calls `fileCreate`.                                             |
| `processing`         | Function           | Waiting for Shopify to finish transcoding.                                                                            |
| **`checkRequested`** | Function           | Still processing when one invocation's time ran out, so it hands off to a fresh invocation.                           |
| **`syncRequested`**  | Studio             | Resync or Retry from the Studio.                                                                                      |
| `syncing`            | Function           | Working on `syncRequested`.                                                                                           |
| `ready`              | Function           | Metaobject upserted, video data stored.                                                                               |
| `failed`             | Function or Studio | See the `error` field.                                                                                                |

Some details that keep it safe:

- **Only one invocation works on an asset at a time.** Every step starts with an optimistic `ifRevisionId` patch.
- **The function never wakes itself in a loop.** Working statuses aren't in its filter.
- **Uploads can't overwrite each other.** The metaobject handle is the asset ID, never the filename.
- **Waiting for Shopify is server-side.** Shopify has no "file ready" webhook, so the function checks the file's status with backoff for up to about 13 minutes. Then it hands off to a new invocation, up to 12 times (Sanity caps a chain at 16).
- **A crashed function doesn't leave the Studio spinning forever.** Each working status has a `leaseUntil`. Once it passes, the Studio shows "Processing seems to have stopped" with a Retry button.
- **Nothing is deleted in Shopify.** Removing a video from a field or deleting the asset leaves the Shopify file and metaobject in place.

## Configuration

### Plugin options

```ts
shopifyVideo({
  acceptedMimeTypes: ['video/*'], // default
  maxAssetFileSize: 1_000_000_000, // bytes, optional
  functionTimeoutMs: 60_000, // how long to wait for the function to prepare an upload
  tool: {title: 'Videos'}, // or false to hide the Videos tool
})
```

`acceptedMimeTypes` and `maxAssetFileSize` can also be set per field with `options`.

### Function environment variables

| Variable                                      | Default   |                                                                 |
| --------------------------------------------- | --------- | --------------------------------------------------------------- |
| `SHOPIFY_SHOP_DOMAIN`                         |           | **Required.** `your-shop.myshopify.com`                         |
| `SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET` |           | **Required.** Dev Dashboard app credentials.                    |
| `SHOPIFY_ADMIN_ACCESS_TOKEN`                  |           | Use instead of client credentials for quick tests.              |
| `SHOPIFY_API_VERSION`                         | `2026-10` |                                                                 |
| `SHOPIFY_VIDEO_METAOBJECT_TYPE`               | `video`   |                                                                 |
| `SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY`          | `video`   | The `file_reference` field.                                     |
| `SHOPIFY_VIDEO_METAOBJECT_TITLE_KEY`          | `title`   | Gets the filename. Skipped if the definition has no such field. |
| `SHOPIFY_VIDEO_AUTO_CREATE_DEFINITION`        | `true`    | Set to `false` to require an existing definition.               |
| `SHOPIFY_VIDEO_MAX_FILE_SIZE`                 |           | Bytes.                                                          |
| `SHOPIFY_VIDEO_MAX_WAIT_SECONDS`              | `780`     | Per invocation. Keep it below the function `timeout` (900).     |

Set them with `npx sanity functions env add shopify-video KEY value`. Don't put secrets in the blueprint's `env` object, because it's committed to source control.

### Blueprint options

`defineShopifyVideoFunction()` accepts the usual function options (`name`, `src`, `timeout`, `memory`, `robotToken`, `env`) plus `resource` to limit it to one dataset:

```ts
defineShopifyVideoFunction({resource: {type: 'dataset', id: 'yourProjectId.production'}})
```

## Troubleshooting

- **"The Shopify video function did not respond"**: the function isn't deployed, or it's deployed for a different dataset. Run `npx sanity blueprints deploy` and check `npx sanity functions logs shopify-video`.
- **"Shopify token request failed"**: check the client ID and secret, and that the app is installed on `SHOPIFY_SHOP_DOMAIN`.
- **`access denied` / scope errors**: add the scopes above to the app, release a new app version, and approve it on the store.
- **"has no field video"**: your existing metaobject definition uses another key. Set `SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY`.

## Develop

```sh
npm install
npm test          # unit tests (vitest)
npm run check     # lint, type-check, test, build
npm run dev       # local Studio, using sanity.config.ts in this repo
```

This repo has its own `sanity.blueprint.ts` and `functions/shopify-video`, which point at `src/`, for testing the function against a real project.

## License

MIT
