import {defineBlueprint} from '@sanity/blueprints'

import {defineShopifyVideoFunction} from './src/blueprint'

export default defineBlueprint({
  resources: [defineShopifyVideoFunction()],
})
