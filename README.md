# sanity-plugin-shopify-video

Upload videos from Sanity Studio to Shopify. Shopify hosts, transcodes and serves the video. Each video gets its own Shopify `video` metaobject, and Sanity keeps a `shopify.videoAsset` document with the preview image and playback sources.

There is **no API route to host**. The Studio only reads and writes Sanity documents, and a durable [Sanity Function](https://www.sanity.io/docs/compute-and-ai/functions) does the Shopify work. That means it works the same in a hosted Studio (`*.sanity.studio`) and in a Studio embedded in Next.js, SvelteKit or anything else.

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

Requires Sanity Studio 6.27 or later, or v7: `sanity` ^6.27 or ^7, `react` and `react-dom` ^19.2.2, `styled-components` ^6.1.15. The plugin depends on `@sanity/ui` ^4 and `@sanity/icons` ^5 at the ranges the Studio uses, so it shares the Studio's copies. Node.js 22.12 or later.

On Studio 6.0 to 6.26, stay on the 1.x release line: `npm install sanity-plugin-shopify-video@^1`.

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

Add the function to `sanity.blueprint.ts`. It's a durable function, and durable functions get no write token automatically, so `defineShopifyVideoResources` also defines the robot token it writes with (an `editor` on your project):

```ts
import {defineBlueprint} from '@sanity/blueprints'
import {defineShopifyVideoResources} from 'sanity-plugin-shopify-video/blueprint'

export default defineBlueprint({
  resources: [...defineShopifyVideoResources({projectId: 'yourProjectId'})],
})
```

Create `functions/shopify-video/index.ts`. Import the handler, then export it:

```ts
import {handler as shopifyVideoHandler} from 'sanity-plugin-shopify-video/function'

export const handler = shopifyVideoHandler
```

Don't shorten this to `export {handler} from '…'`. The deploy installs only the packages it finds in `import` statements, so a re-export ships the function without this package and it fails with `ERR_MODULE_NOT_FOUND`. Add the package to the function's own `package.json` too (`npm install sanity-plugin-shopify-video` in `functions/shopify-video`).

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

### 4. "Used on N pages" (optional)

If you use document locations (Presentation's `resolve.locations`, or sanity-plugin-visual-editor's), wrap them so Shopify video documents list the pages of the documents that use them. Each document is resolved by its own type's resolver, so no URL rules are repeated. While a video is processing or has failed, the banner says so instead, red with the error on failure.

```ts
import {withShopifyVideoLocations} from 'sanity-plugin-shopify-video'

resolve: {
  locations: withShopifyVideoLocations({page: …, post: …}),
}
```

Only `defineLocations({select, resolve})` resolvers are followed, and only direct references count.

## Previews in your own types

`ShopifyVideoMedia` is the preview `media` the plugin uses for its own types: it plays the video inline, muted and looping, at the lowest quality, behind a small poster, and only while on screen (6 at a time). Use it in the preview of any type that holds a `shopify.video` field:

```tsx
import {ShopifyVideoMedia} from 'sanity-plugin-shopify-video'

defineType({
  name: 'video',
  type: 'object',
  fields: [
    defineField({name: 'upload', type: 'shopify.video'}),
    defineField({name: 'alt', type: 'string'}),
  ],
  preview: {
    select: {
      alt: 'alt',
      previewImage: 'upload.asset.video.previewImage',
      sources: 'upload.asset.video.sources',
    },
    prepare: ({alt, previewImage, sources}) => ({
      title: 'Video',
      subtitle: alt,
      media: <ShopifyVideoMedia video={{previewImage, sources}} />,
    }),
  },
})
```

Without sources it shows the poster, and without either the video icon.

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

Each upload is a `shopify.videoAsset` document that moves through these statuses. The function only starts for the ones in **bold**, which the Studio sets to ask for work:

| Status              | Set by             | Meaning                                                                                                               |
| ------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| **`requested`**     | Studio             | New upload. The function creates a Shopify staged upload target.                                                      |
| `preparing`         | Function           | Working on `requested`.                                                                                               |
| `awaitingUpload`    | Function           | A private upload ticket (`shopify-video-upload.<assetId>`) is ready. The Studio uploads the file straight to Shopify. |
| **`uploaded`**      | Studio             | The file is in Shopify's staging bucket. The function calls `fileCreate`.                                             |
| `processing`        | Function           | Waiting for Shopify to finish transcoding.                                                                            |
| **`syncRequested`** | Studio             | Resync or Retry from the Studio.                                                                                      |
| `syncing`           | Function           | Working on `syncRequested`.                                                                                           |
| `ready`             | Function           | Metaobject upserted, video data stored.                                                                               |
| `failed`            | Function or Studio | See the `error` field.                                                                                                |

Some details that keep it safe:

- **Only one run works on an asset at a time.** Each run starts by claiming the asset with an optimistic `ifRevisionId` patch.
- **The function never triggers itself.** Working statuses aren't in its filter.
- **Uploads can't overwrite each other.** The metaobject handle is the asset ID, never the filename.
- **Waiting for Shopify costs nothing.** Shopify has no "file ready" webhook, so the function checks the file's status: after 5s, 10s, 15s, 30s and 1 min, then every 2 min, and every 10 min once a video has been processing for an hour. It's a durable function, so between checks it's suspended rather than running, and the wait isn't limited by the function timeout. It gives up after 6 hours (`SHOPIFY_VIDEO_MAX_PROCESSING_MINUTES`).
- **Resuming never repeats work.** Every side effect (claiming the asset, creating the Shopify file, upserting the metaobject) is a recorded durable step. When the function resumes, completed steps return their recorded result, so a resume can't create a second Shopify file. Steps that fail with a temporary error (throttling, 5xx, network) are retried. Permanent errors fail the asset straight away.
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

| Variable                                      | Default   |                                                                                                   |
| --------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `SHOPIFY_SHOP_DOMAIN`                         |           | **Required.** `your-shop.myshopify.com`                                                           |
| `SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET` |           | **Required.** Dev Dashboard app credentials.                                                      |
| `SHOPIFY_ADMIN_ACCESS_TOKEN`                  |           | Use instead of client credentials for quick tests.                                                |
| `SHOPIFY_API_VERSION`                         | `2026-10` |                                                                                                   |
| `SHOPIFY_VIDEO_METAOBJECT_TYPE`               | `video`   |                                                                                                   |
| `SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY`          | `video`   | The `file_reference` field.                                                                       |
| `SHOPIFY_VIDEO_METAOBJECT_TITLE_KEY`          | `title`   | Gets the filename. Skipped if the definition has no such field.                                   |
| `SHOPIFY_VIDEO_AUTO_CREATE_DEFINITION`        | `true`    | Set to `false` to require an existing definition.                                                 |
| `SHOPIFY_VIDEO_MAX_FILE_SIZE`                 |           | Bytes.                                                                                            |
| `SHOPIFY_VIDEO_MAX_PROCESSING_MINUTES`        | `360`     | Give up waiting for Shopify after this long. Keep it below the blueprint `durableTimeout` (24 h). |

Set them with `npx sanity functions env add shopify-video KEY value`. Don't put secrets in the blueprint's `env` object, because it's committed to source control.

### Blueprint options

`defineShopifyVideoResources({projectId, ...})` returns the robot token and the function. `defineShopifyVideoFunction()` is the function on its own, for when you pass your own `robotToken`. It's a durable function (`defineDurableFunction`) and accepts the usual function options (`name`, `src`, `timeout` per step, default 60 s; `durableTimeout` for the whole run, default 24 h; `memory`, `robotToken`, `env`), plus `resource` to limit it to one dataset:

```ts
defineShopifyVideoFunction({resource: {type: 'dataset', id: 'yourProjectId.production'}})
```

## Troubleshooting

- **Deploy fails on the durable function**: durable functions are marked experimental by Sanity (`@sanity/functions` 1.11 and `@sanity/blueprints` 0.34). Make sure both packages are up to date and that durable functions are available to your project.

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

To release, bump `version` in `package.json` and merge to `main`. The `Publish` workflow publishes that version to npm with trusted publishing (no token), then tags `v<version>` and creates the GitHub release. A merge that doesn't change the version publishes nothing.

This repo has its own `sanity.blueprint.ts` and `functions/shopify-video`, which point at `src/`, for testing the function against a real project.

## License

MIT
