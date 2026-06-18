import {visionTool} from '@sanity/vision'
import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'

import {shopifyVideoInput} from './src/_exports'

export default defineConfig({
  name: 'sanity-plugin-shopify-videos',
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
  plugins: [
    structureTool(),
    shopifyVideoInput({
      apiEndpoint: '/api/shopify-video',
    }),
    visionTool(),
  ],
})
