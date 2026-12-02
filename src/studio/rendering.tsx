import Input from '../components/Input'
import VideoThumbnail from '../components/VideoThumbnail'
import type {ShopifyPreviewImage, VideoAssetStatus} from '../shared/types'
import type {ShopifyVideoInputProps, ShopifyVideoPluginConfig} from './types'

interface PreviewSelection {
  filename?: string
  status?: VideoAssetStatus
  previewImage?: ShopifyPreviewImage
}

export function shopifyVideoFieldRendering(config: ShopifyVideoPluginConfig) {
  return {
    components: {
      input: (props: ShopifyVideoInputProps) => (
        <Input
          {...props}
          // Per-field overrides: `options: {acceptedMimeTypes: ['video/mp4']}`
          config={{...config, ...(props.schemaType.options as Partial<ShopifyVideoPluginConfig>)}}
        />
      ),
    },
    preview: {
      select: {
        filename: 'asset.filename',
        status: 'asset.status',
        previewImage: 'asset.video.previewImage',
      },
      prepare: ({filename, status, previewImage}: PreviewSelection) => ({
        title: filename || 'Shopify video',
        subtitle: status && status !== 'ready' ? status : undefined,
        media: previewImage?.url ? (
          <VideoThumbnail asset={{video: {id: '', sources: [], previewImage}}} width={64} />
        ) : null,
      }),
    },
  }
}
