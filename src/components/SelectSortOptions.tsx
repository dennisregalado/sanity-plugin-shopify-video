import {CheckmarkIcon} from '@sanity/icons/Checkmark'
import {SortIcon} from '@sanity/icons/Sort'
import {Button} from '@sanity/ui'
import {Menu, MenuButton, MenuItem} from '@sanity/ui/menu'
import {type PopoverProps} from '@sanity/ui/popover'
import {useId} from 'react'

import {ASSET_SORT_OPTIONS, type SortOption} from '../hooks/useAssets'

/** As the Studio's own menus: below the button, right-aligned, as wide as its items. */
export const CONTEXT_MENU_POPOVER_PROPS: PopoverProps = {
  placement: 'bottom-end',
  portal: true,
  constrainSize: true,
}

/** The sort menu; its button says the current order. */
export function SelectSortOptions(props: {sort: SortOption; setSort: (s: SortOption) => void}) {
  const id = useId()

  return (
    <MenuButton
      button={
        <Button
          icon={SortIcon}
          text={ASSET_SORT_OPTIONS[props.sort]?.label}
          mode="bleed"
          padding={2}
          fontSize={1}
          aria-label="Sort"
        />
      }
      id={id}
      menu={
        <Menu>
          {Object.entries(ASSET_SORT_OPTIONS).map(([type, {label}]) => (
            <MenuItem
              key={type}
              onClick={() => props.setSort(type as SortOption)}
              text={label}
              iconRight={type === props.sort ? CheckmarkIcon : true}
              pressed={type === props.sort}
            />
          ))}
        </Menu>
      }
      popover={CONTEXT_MENU_POPOVER_PROPS}
    />
  )
}
