import {defineArrayMember, defineField, defineType} from 'sanity'

import {
  PREVIEW_IMAGE_TYPE,
  VIDEO_ASSET_TYPE,
  VIDEO_DATA_TYPE,
  VIDEO_FIELD_TYPE,
  VIDEO_SOURCE_TYPE,
} from '../shared/constants'

export const shopifyVideoField = defineType({
  name: VIDEO_FIELD_TYPE,
  type: 'object',
  title: 'Shopify video',
  fields: [
    defineField({
      title: 'Video',
      name: 'asset',
      type: 'reference',
      weak: true,
      to: [{type: VIDEO_ASSET_TYPE}],
    }),
  ],
})

const previewImage = defineType({
  name: PREVIEW_IMAGE_TYPE,
  type: 'object',
  fields: [
    defineField({type: 'url', name: 'url'}),
    defineField({type: 'number', name: 'width'}),
    defineField({type: 'number', name: 'height'}),
    defineField({type: 'string', name: 'altText'}),
  ],
})

const videoSource = defineType({
  name: VIDEO_SOURCE_TYPE,
  type: 'object',
  fields: [
    defineField({type: 'url', name: 'url'}),
    defineField({type: 'string', name: 'mimeType'}),
    defineField({type: 'string', name: 'format'}),
    defineField({type: 'number', name: 'width'}),
    defineField({type: 'number', name: 'height'}),
  ],
})

const videoData = defineType({
  name: VIDEO_DATA_TYPE,
  title: 'Shopify video data',
  type: 'object',
  fields: [
    defineField({type: 'string', name: 'id', title: 'Shopify file GID'}),
    defineField({type: 'string', name: 'alt'}),
    defineField({type: 'string', name: 'filename'}),
    defineField({type: 'number', name: 'duration', description: 'Milliseconds'}),
    defineField({type: 'datetime', name: 'createdAt'}),
    defineField({type: 'datetime', name: 'updatedAt'}),
    defineField({type: PREVIEW_IMAGE_TYPE, name: 'previewImage'}),
    defineField({
      type: 'array',
      name: 'sources',
      of: [defineArrayMember({type: VIDEO_SOURCE_TYPE})],
    }),
  ],
})

/**
 * Managed by the Sanity Function. Every field is read-only in the Studio: the Studio only
 * creates the document and moves it between trigger statuses.
 */
const videoAsset = defineType({
  name: VIDEO_ASSET_TYPE,
  type: 'document',
  title: 'Shopify video',
  readOnly: true,
  fields: [
    defineField({type: 'string', name: 'status'}),
    defineField({type: 'string', name: 'filename'}),
    defineField({type: 'string', name: 'mimeType'}),
    defineField({type: 'number', name: 'fileSize'}),
    defineField({type: 'text', name: 'error', rows: 2}),
    defineField({type: 'datetime', name: 'leaseUntil'}),
    defineField({type: 'number', name: 'attempt'}),
    defineField({type: 'string', name: 'shopifyFileId'}),
    defineField({type: 'string', name: 'shopifyMetaobjectId'}),
    defineField({type: 'string', name: 'handle'}),
    defineField({type: VIDEO_DATA_TYPE, name: 'video'}),
  ],
  preview: {
    select: {
      title: 'filename',
      status: 'status',
      imageUrl: 'video.previewImage.url',
    },
    prepare({title, status}: {title?: string; status?: string}) {
      return {
        title: title || 'Shopify video',
        subtitle: status && status !== 'ready' ? status : undefined,
      }
    },
  },
})

export const schemaTypes = [previewImage, videoSource, videoData, videoAsset]
