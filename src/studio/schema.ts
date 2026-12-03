import {createElement} from 'react'
import {defineArrayMember, defineField, defineType} from 'sanity'

import VideoAssetInput from '../components/VideoAssetInput'
import VideoMedia from '../components/VideoMedia'
import {
  PREVIEW_IMAGE_TYPE,
  VIDEO_ASSET_TYPE,
  VIDEO_DATA_TYPE,
  VIDEO_FIELD_TYPE,
  VIDEO_SOURCE_TYPE,
} from '../shared/constants'
import type {ShopifyPreviewImage, ShopifyVideoSource} from '../shared/types'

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
  // Player, status, Resync, Shopify details and "Used by" above the raw fields.
  components: {input: VideoAssetInput},
  // The header above shows all of this; the raw values stay one click away.
  fieldsets: [{name: 'data', title: 'Shopify data', options: {collapsible: true, collapsed: true}}],
  fields: [
    defineField({type: 'string', name: 'status', fieldset: 'data'}),
    defineField({type: 'string', name: 'filename', fieldset: 'data'}),
    defineField({type: 'string', name: 'mimeType', fieldset: 'data'}),
    defineField({type: 'number', name: 'fileSize', fieldset: 'data'}),
    defineField({type: 'text', name: 'error', rows: 2, fieldset: 'data'}),
    defineField({type: 'datetime', name: 'leaseUntil', fieldset: 'data'}),
    defineField({type: 'string', name: 'shopifyFileId', fieldset: 'data'}),
    defineField({type: 'string', name: 'shopifyMetaobjectId', fieldset: 'data'}),
    defineField({type: 'string', name: 'handle', fieldset: 'data'}),
    defineField({type: VIDEO_DATA_TYPE, name: 'video', fieldset: 'data'}),
  ],
  preview: {
    select: {
      title: 'filename',
      status: 'status',
      poster: 'video.previewImage',
      sources: 'video.sources',
    },
    prepare({
      title,
      status,
      poster,
      sources,
    }: {
      title?: string
      status?: string
      poster?: ShopifyPreviewImage
      sources?: ShopifyVideoSource[]
    }) {
      return {
        title: title || 'Shopify video',
        subtitle: status && status !== 'ready' ? status : undefined,
        // Plays inline in search, lists and reference fields, at the lowest quality.
        media: createElement(VideoMedia, {video: {previewImage: poster, sources}}),
      }
    },
  },
})

export const schemaTypes = [previewImage, videoSource, videoData, videoAsset]
