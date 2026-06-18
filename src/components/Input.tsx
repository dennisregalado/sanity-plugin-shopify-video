import {Card} from '@sanity/ui'
import {memo, Suspense} from 'react'

import {useAssetDocumentValues} from '../hooks/useAssetDocumentValues'
import {useClient} from '../hooks/useClient'
import {useDialogState} from '../hooks/useDialogState'
import type {ShopifyVideoInputProps, ShopifyVideoPluginConfig} from '../util/types'
import ErrorBoundaryCard from './ErrorBoundaryCard'
import {InputFallback} from './Input.styled'
import Uploader from './Uploader'

export interface InputProps extends ShopifyVideoInputProps {
  config: ShopifyVideoPluginConfig
}

const Input = (props: InputProps) => {
  const client = useClient()
  const assetDocumentValues = useAssetDocumentValues(props.value?.asset)
  const [dialogState, setDialogState] = useDialogState()

  if (assetDocumentValues.error) {
    throw assetDocumentValues.error
  }

  return (
    <Card>
      <ErrorBoundaryCard schemaType={props.schemaType}>
        <Suspense fallback={<InputFallback />}>
          {assetDocumentValues.isLoading ? (
            <InputFallback />
          ) : (
            <Uploader
              {...props}
              config={props.config}
              onChange={props.onChange}
              client={client}
              asset={assetDocumentValues.value}
              dialogState={dialogState}
              setDialogState={setDialogState}
            />
          )}
        </Suspense>
      </ErrorBoundaryCard>
    </Card>
  )
}

export default memo(Input)
