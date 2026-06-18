export const shopifyVideoSchema = {
  name: 'shopify.video',
  type: 'object',
  title: 'Shopify video',
  fields: [
    {
      title: 'Video',
      name: 'asset',
      type: 'reference',
      weak: true,
      to: [{type: 'shopify.videoAsset'}],
    },
  ],
}

const shopifyPreviewImage = {
  name: 'shopify.previewImage',
  type: 'object',
  fields: [
    {type: 'url', name: 'url'},
    {type: 'number', name: 'width'},
    {type: 'number', name: 'height'},
    {type: 'string', name: 'altText'},
  ],
}

const shopifyVideoSource = {
  name: 'shopify.videoSource',
  type: 'object',
  fields: [
    {type: 'url', name: 'url'},
    {type: 'number', name: 'width'},
    {type: 'number', name: 'height'},
    {type: 'string', name: 'mimeType'},
    {type: 'string', name: 'format'},
  ],
}

const shopifyVideoData = {
  name: 'shopify.videoData',
  title: 'Shopify video data',
  type: 'object',
  fields: [
    {type: 'string', name: 'id'},
    {type: 'string', name: 'alt'},
    {type: 'string', name: 'createdAt'},
    {type: 'number', name: 'duration'},
    {type: 'string', name: 'filename'},
    {type: 'string', name: 'fileStatus'},
    {type: 'string', name: 'mediaContentType'},
    {type: 'shopify.previewImage', name: 'preview'},
    {type: 'array', name: 'sources', of: [{type: 'shopify.videoSource'}]},
    {type: 'string', name: 'status'},
    {type: 'string', name: 'updatedAt'},
  ],
}

const shopifyVideoAsset = {
  name: 'shopify.videoAsset',
  type: 'document',
  title: 'Shopify video asset',
  fields: [
    {type: 'string', name: 'status'},
    {type: 'string', name: 'filename'},
    {type: 'string', name: 'handle'},
    {type: 'string', name: 'shopifyFileId'},
    {type: 'string', name: 'shopifyMetaobjectId'},
    {type: 'number', name: 'duration'},
    {type: 'shopify.previewImage', name: 'previewImage'},
    {type: 'array', name: 'sources', of: [{type: 'shopify.videoSource'}]},
    {type: 'shopify.videoData', name: 'data'},
  ],
  preview: {
    select: {
      title: 'filename',
      subtitle: 'status',
      media: 'previewImage.url',
    },
    prepare({title, subtitle}: {title?: string; subtitle?: string}) {
      return {
        title: title || 'Shopify video',
        subtitle: subtitle ? `status: ${subtitle}` : undefined,
      }
    },
  },
}

export const schemaTypes = [
  shopifyPreviewImage,
  shopifyVideoSource,
  shopifyVideoData,
  shopifyVideoAsset,
]
