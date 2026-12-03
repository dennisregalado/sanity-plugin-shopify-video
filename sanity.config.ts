import {visionTool} from '@sanity/vision'
import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

import {shopifyVideo} from './src'

export default defineConfig({
  name: 'sanity-plugin-shopify-video',
  projectId: 'lb871prh',
  dataset: 'production',
  schema: {
    types: [
      {
        title: 'Trailer',
        name: 'trailer',
        type: 'document',
        fields: [
          {title: 'Title', name: 'title', type: 'string'},
          {
            title: 'Video',
            name: 'video',
            type: 'shopify.video',
          },
        ],
      },
    ],
  },
  plugins: [structureTool(), shopifyVideo(), visionTool()],
})
