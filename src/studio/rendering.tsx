import Input from '../components/Input'
import VideoMedia from '../components/VideoMedia'
import type {ShopifyPreviewImage, ShopifyVideoSource, VideoAssetStatus} from '../shared/types'
import type {ShopifyVideoInputProps, ShopifyVideoPluginConfig} from './types'

interface PreviewSelection {
  filename?: string
  status?: VideoAssetStatus
  previewImage?: ShopifyPreviewImage
  sources?: ShopifyVideoSource[]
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
        sources: 'asset.video.sources',
      },
      prepare: ({filename, status, previewImage, sources}: PreviewSelection) => ({
        title: filename || 'Shopify video',
        subtitle: status && status !== 'ready' ? status : undefined,
        media: <VideoMedia video={{previewImage, sources}} />,
      }),
    },
  }
}
