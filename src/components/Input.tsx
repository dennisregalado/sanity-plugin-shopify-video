import {Card} from '@sanity/ui'
import {memo} from 'react'

import {useAssetDocument} from '../hooks/useAssetDocument'
import {useClient} from '../hooks/useClient'
import {useDialogState} from '../hooks/useDialogState'
import type {ShopifyVideoInputProps, ShopifyVideoPluginConfig} from '../studio/types'
import ErrorBoundaryCard from './ErrorBoundaryCard'
import {InputFallback} from './Input.styled'
import Uploader from './Uploader'

export interface InputProps extends ShopifyVideoInputProps {
  config: ShopifyVideoPluginConfig
}

const Input = (props: InputProps) => {
  const client = useClient()
  const asset = useAssetDocument(props.value?.asset)
  const [dialogState, setDialogState] = useDialogState()

  if (asset.error) {
    throw asset.error
  }

  return (
    <Card>
      <ErrorBoundaryCard schemaType={props.schemaType}>
        {asset.isLoading ? (
          <InputFallback />
        ) : (
          <Uploader
            config={props.config}
            onChange={props.onChange}
            path={props.path}
            readOnly={props.readOnly}
            client={client}
            asset={asset.value}
            dialogState={dialogState}
            setDialogState={setDialogState}
          />
        )}
      </ErrorBoundaryCard>
    </Card>
  )
}

export default memo(Input)
