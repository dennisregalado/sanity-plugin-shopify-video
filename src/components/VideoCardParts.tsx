import {EllipsisHorizontalIcon} from '@sanity/icons/EllipsisHorizontal'
import {Box, Button, Card, Flex, Label, Text} from '@sanity/ui'
import {Menu, MenuButton} from '@sanity/ui/menu'
import {type ComponentType, type ReactNode, useId, useState} from 'react'
import {css, styled} from 'styled-components'

import FileTitle from './FileTitle'
import ProgressiveBlur from './ProgressiveBlur'

/**
 * The parts the video cards share: the masonry grid's and the field's. Hovering the card dims it
 * and fades in the overlay's icon, and shows the menu; keyboard focus does the same.
 */
export const videoCardStyles = css`
  position: relative;
  overflow: clip;

  /* Keyboard focus on the card's action (not its menu) shows the same. */
  &:hover [data-overlay],
  &:has(button:focus-visible):not(:has([data-card-menu] button:focus-visible)) [data-overlay] {
    background: rgb(0 0 0 / 0.45);
  }
  &:hover [data-overlay] svg,
  &:has(button:focus-visible):not(:has([data-card-menu] button:focus-visible)) [data-overlay] svg {
    opacity: 1;
    transform: scale(1);
  }

  [data-card-menu] {
    opacity: 0;
    transition: opacity 150ms ease;
  }
  &:hover [data-card-menu],
  &:focus-within [data-card-menu],
  [data-card-menu][data-open='true'] {
    opacity: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    [data-card-menu] {
      transition: none;
    }
  }
`

/** A button over the whole card: its main action. */
export const CardAction = styled.button.attrs({type: 'button'})`
  position: absolute;
  inset: 0;
  padding: 0;
  margin: 0;
  border: none;
  background: transparent;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--card-focus-ring-color);
    outline-offset: -2px;
  }
`

const OverlayRoot = styled.span`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 0);
  color: white;
  font-size: 2.5rem;
  transition: background 150ms ease;
  pointer-events: none;

  svg {
    opacity: 0;
    transform: scale(0.9);
    transition:
      opacity 150ms ease,
      transform 150ms ease;
    filter: drop-shadow(0 1px 4px rgb(0 0 0 / 0.4));
  }

  @media (prefers-reduced-motion: reduce) {
    &,
    svg {
      transition: none;
    }
  }
`

/** The hover dim, with the card action's icon in the middle. */
export function HoverOverlay({icon: Icon}: {icon: ComponentType}) {
  return (
    <OverlayRoot data-overlay aria-hidden>
      <Icon />
    </OverlayRoot>
  )
}

/** Like sanity-plugin-web-vitals' site card: a progressive blur and dark gradient behind the
 * title (cut before its extension when long) and the duration. Clicks fall through to the card. */
export function CardFooter({title, duration}: {title: string; duration?: string}) {
  return (
    <Card
      scheme="dark"
      tone="transparent"
      paddingTop={5}
      paddingX={3}
      paddingBottom={3}
      style={{position: 'relative', pointerEvents: 'none', background: 'transparent'}}
    >
      <ProgressiveBlur />
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to bottom, transparent, rgb(0 0 0 / 0.45) 35%, rgb(0 0 0 / 0.75))',
        }}
      />
      <Flex align="center" gap={3} style={{position: 'relative'}}>
        <FileTitle name={title} size={1} weight="medium" style={{flex: 1, minWidth: 0}} />
        {duration ? (
          <Text size={1} style={{flexShrink: 0, fontVariantNumeric: 'tabular-nums', opacity: 0.8}}>
            {duration}
          </Text>
        ) : null}
      </Flex>
    </Card>
  )
}

/**
 * More actions, as the Studio's own asset grid: top right, shown on hover or focus, or always
 * (the field's card, so it works on touch screens). `children` are the menu's items.
 */
export function CardMenu({
  title,
  alwaysVisible = false,
  children,
}: {
  title: string
  alwaysVisible?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <Card
      data-card-menu
      data-open={open || alwaysVisible}
      radius={2}
      shadow={1}
      style={{position: 'absolute', top: 8, right: 8, zIndex: 1}}
    >
      <MenuButton
        id={id}
        button={
          <Button
            icon={EllipsisHorizontalIcon}
            mode="bleed"
            padding={2}
            fontSize={1}
            aria-label={`More actions for ${title}`}
          />
        }
        menu={<Menu>{children}</Menu>}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        popover={{placement: 'bottom-end', portal: true, constrainSize: true}}
      />
    </Card>
  )
}

/** A muted group label inside a card menu, as the Mux input's "Replace". */
export function MenuLabel({children}: {children: ReactNode}) {
  return (
    <Box padding={2}>
      <Label muted size={1}>
        {children}
      </Label>
    </Box>
  )
}
