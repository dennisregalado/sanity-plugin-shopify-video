# Test `sanity-plugin-shopify-videos` In A Next.js App

These directions assume the real app is a Next.js App Router project that also runs Sanity Studio, either embedded under `/studio` or mounted through the app's Sanity config.

## 1. Install the packed plugin

From the real Next.js app root:

```sh
npm install /Users/dennisregalado/sanity-plugin-shopify-media/sanity-plugin-shopify-videos-3.0.0.tgz
```

If the app uses `pnpm` or `yarn`, use the same tarball path:

```sh
pnpm add /Users/dennisregalado/sanity-plugin-shopify-media/sanity-plugin-shopify-videos-3.0.0.tgz
```

## 2. Add environment variables

In the real app's `.env.local`:

```txt
SHOPIFY_SHOP_DOMAIN=your-shop.myshopify.com
SHOPIFY_CLIENT_ID=...
SHOPIFY_CLIENT_SECRET=...
SHOPIFY_API_VERSION=2026-04
SHOPIFY_VIDEO_METAOBJECT_TYPE=video
SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY=reference
```

Do not prefix these values with `NEXT_PUBLIC_`. They must stay server-only.

For a quick local test, you can use a direct Admin API token instead of client credentials:

```txt
SHOPIFY_SHOP_DOMAIN=your-shop.myshopify.com
SHOPIFY_ADMIN_ACCESS_TOKEN=shpat_...
SHOPIFY_API_VERSION=2026-04
SHOPIFY_VIDEO_METAOBJECT_TYPE=video
SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY=reference
```

`SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY` must match the field key in your Shopify `video` metaobject definition. If your field is named "Video", Shopify may have generated a key like `video`, not `reference`.

## 3. Add the Next.js API route

Create this file:

```txt
app/api/shopify-video/route.ts
```

```ts
import {createShopifyVideoHandler} from 'sanity-plugin-shopify-videos/server'

export const runtime = 'nodejs'

const handler = createShopifyVideoHandler({
  shopDomain: process.env.SHOPIFY_SHOP_DOMAIN!,
  clientId: process.env.SHOPIFY_CLIENT_ID!,
  clientSecret: process.env.SHOPIFY_CLIENT_SECRET!,
  apiVersion: process.env.SHOPIFY_API_VERSION || '2026-04',
  metaobjectType: process.env.SHOPIFY_VIDEO_METAOBJECT_TYPE || 'video',
  metaobjectVideoFieldKey: process.env.SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY || 'reference',
})

export async function POST(request: Request) {
  return handler(request)
}
```

For quick local tests with a direct Admin API token, use this handler config instead:

```ts
const handler = createShopifyVideoHandler({
  shopDomain: process.env.SHOPIFY_SHOP_DOMAIN!,
  adminAccessToken: process.env.SHOPIFY_ADMIN_ACCESS_TOKEN!,
  apiVersion: process.env.SHOPIFY_API_VERSION || '2026-04',
  metaobjectType: process.env.SHOPIFY_VIDEO_METAOBJECT_TYPE || 'video',
  metaobjectVideoFieldKey: process.env.SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY || 'reference',
})
```

Quick endpoint smoke test after starting the app:

```sh
curl -i http://localhost:3000/api/shopify-video \
  -H 'Content-Type: application/json' \
  -d '{"action":"stagedUpload","filename":"test.mp4","mimeType":"video/mp4","fileSize":12345}'
```

Expected result: a `200` response with `action: "stagedUpload"` and a Shopify staged upload target. If credentials/scopes are wrong, expect an error from Shopify.

## 4. Add the Sanity Studio plugin

In the app's Sanity config:

```ts
import {defineConfig} from 'sanity'
import {shopifyVideoInput} from 'sanity-plugin-shopify-videos'

export default defineConfig({
  // existing config...
  plugins: [
    // existing plugins...
    shopifyVideoInput({
      apiEndpoint: '/api/shopify-video',
      acceptedMimeTypes: ['video/*'],
    }),
  ],
})
```

## 5. Add a test schema field

Add a temporary document or field in the Studio schema:

```ts
export const videoTest = {
  name: 'videoTest',
  title: 'Video Test',
  type: 'document',
  fields: [
    {
      name: 'title',
      title: 'Title',
      type: 'string',
    },
    {
      name: 'video',
      title: 'Video',
      type: 'shopify.video',
    },
  ],
}
```

Make sure `videoTest` is included in the schema types array.

## 6. Run the real upload test

Start the app:

```sh
npm run dev
```

Then:

1. Open Studio.
2. Create a `Video Test` document.
3. Upload a small `.mp4`.
4. Wait for the field to show a preview or "Preparing preview".
5. Publish or inspect the draft document.

Verify these outcomes:

- Shopify Admin > Content > Files shows the uploaded video.
- Shopify Admin > Content > Metaobjects has a `video` entry for the uploaded file.
- Sanity has a `shopify.videoAsset` document with `shopifyFileId`, `shopifyMetaobjectId`, `sources`, and `previewImage`.
- The `Video Test` document's `video.asset` field is a weak reference to that `shopify.videoAsset`.

## 7. Common failures

- `401` or `403`: the generated Admin API token is invalid or missing required scopes.
- Token exchange fails: confirm `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET` match the app in Shopify Dev Dashboard.
- `metaobjectUpsert` error: the `video` metaobject definition or configured `SHOPIFY_VIDEO_METAOBJECT_FIELD_KEY` field does not exist.
- Upload target works but `fileCreate` fails: check that the staged upload response `resourceUrl` is being passed unchanged.
- Field uploads but preview is missing: Shopify may still be processing the video. Use a small MP4 first for the smoke test.
- API route not found: confirm the route file is exactly `app/api/shopify-video/route.ts` and the Studio `apiEndpoint` is `/api/shopify-video`.
