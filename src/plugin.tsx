import Input from './components/Input'
import VideoThumbnail from './components/VideoThumbnail'
import type {
  ShopifyVideoInputProps,
  ShopifyVideoPluginConfig,
  VideoAssetDocument,
} from './util/types'

export function shopifyVideoCustomRendering(config: ShopifyVideoPluginConfig) {
  return {
    components: {
      input: (props: ShopifyVideoInputProps) => (
        <Input config={{...config, ...props.schemaType.options}} {...props} />
      ),
    },
    preview: {
      select: {
        filename: 'asset.filename',
        status: 'asset.status',
        handle: 'asset.handle',
        previewImage: 'asset.previewImage',
        sources: 'asset.sources',
      },
      prepare: (asset: Partial<VideoAssetDocument>) => {
        const {filename, handle, status} = asset
        return {
          title: filename || handle || 'Shopify video',
          subtitle: status ? `status: ${status}` : undefined,
          media: asset.previewImage?.url ? <VideoThumbnail asset={asset} width={64} /> : null,
        }
      },
    },
  }
}
