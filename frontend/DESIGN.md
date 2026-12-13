---
name: Miracle Parade
description: An unofficial game wiki for a tiny planet. Pale paper sheets on a night sky of stars and Kookoos, under a slate menu bar, in Trixie's colors.
colors:
  action-green: "#2f7d49"
  action-green-press: "#276a3e"
  action-ink: "#ffffff"
  action-green-bright: "#58b25a"
  action-green-bright-press: "#4c9f4e"
  action-bright-ink: "#12151c"
  highlight-gold: "#f0c27a"
  bar: "#414d60"
  bar-raise: "#2f3a4b"
  bar-ink: "#f5f8fc"
  sky-top: "#161b29"
  sky-mid: "#1b2233"
  sky-low: "#202a3d"
  sky-ink: "#f5f8fc"
  sky-muted: "#b8c7d8"
  sky-link: "#f5a8b8"
  sheet: "#f5f8fc"
  sheet-border: "#ffffff"
  paper: "#ffffff"
  chip: "#fbfcfe"
  panel: "#e3ebf5"
  panel-edge: "#cfdae8"
  line: "#cfdae8"
  line-strong: "#6b7c92"
  sheet-ink: "#12151c"
  sheet-muted: "#4d5b6c"
  sheet-link: "#a12d55"
  note: "#fbefd9"
  neighbors-bright: "#f48aa6"
  neighbors-deep: "#c2416b"
  gallery-bright: "#6dbb5c"
  gallery-deep: "#37803d"
  furniture-bright: "#a67be0"
  furniture-deep: "#7d4fc4"
  recipes-bright: "#f2815b"
  recipes-deep: "#c2502a"
  starsea-bright: "#4f7fe6"
  starsea-deep: "#2f62cf"
  tag-positive: "#d9f0cf"
  tag-notice: "#d5e6f7"
  tag-warning: "#fbe6c2"
  danger: "#c41c2b"
  tile-pink: "#ffe1ea"
  tile-blue: "#a9cff0"
  tile-green: "#dff3d6"
  tile-plum: "#efe3ff"
  tile-yellow: "#fbe6c2"
  tile-coral: "#ffe3d6"
  hour-on: "#c2416b"
  art-ink: "#3b2e27"
  planet-light: "#b7ef8f"
  planet: "#58b25a"
  planet-shade: "#2f7d49"
typography:
  hero:
    fontFamily: "Baloo 2, Zen Maru Gothic, Nunito, sans-serif"
    fontSize: "clamp(2.25rem, 1.3rem + 4.2vw, 3.75rem)"
    fontWeight: 800
    lineHeight: 0.98
  title:
    fontFamily: "Baloo 2, Zen Maru Gothic, Nunito, sans-serif"
    fontSize: "clamp(2rem, 1.5rem + 2.2vw, 2.875rem)"
    fontWeight: 800
    lineHeight: 1.02
  heading:
    fontFamily: "Baloo 2, Zen Maru Gothic, Nunito, sans-serif"
    fontSize: "clamp(1.375rem, 1.25rem + 0.6vw, 1.6875rem)"
    fontWeight: 800
    lineHeight: 1.12
  headline:
    fontFamily: "Baloo 2, Zen Maru Gothic, Nunito, sans-serif"
    fontSize: "clamp(1.3125rem, 1.22rem + 0.4vw, 1.5rem)"
    fontWeight: 800
    lineHeight: 1.1
  subhead:
    fontFamily: "Baloo 2, Zen Maru Gothic, Nunito, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 800
    lineHeight: 1.15
  lead:
    fontFamily: "Nunito, Zen Maru Gothic, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.6
  small:
    fontFamily: "Nunito, Zen Maru Gothic, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.45
  body:
    fontFamily: "Nunito, Zen Maru Gothic, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
  fine:
    fontFamily: "Nunito, Zen Maru Gothic, system-ui, sans-serif"
    fontSize: "0.84375rem"
    fontWeight: 600
    lineHeight: 1.42
  micro:
    fontFamily: "Nunito, Zen Maru Gothic, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    fontFeature: "tnum"
rounded:
  tag: "8px"
  control: "16px"
  tile: "20px"
  panel: "22px"
  sheet: "30px"
  pill: "999px"
  leaf: "18px 18px 18px 5px"
  leaf-sm: "14px 14px 14px 4px"
spacing:
  gutter: "clamp(0.75rem, 0.1rem + 2.8vw, 1.5rem)"
  block: "20px"
  sheet-padding: "26px"
  header: "60px"
  tabbar: "64px"
components:
  button-primary:
    backgroundColor: "{colors.action-green}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.leaf}"
    padding: "0 18px"
    height: "40px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.leaf}"
    padding: "0 18px"
    height: "40px"
  chip:
    backgroundColor: "{colors.chip}"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.pill}"
    padding: "0 11px"
    height: "32px"
  chip-selected:
    backgroundColor: "{colors.action-green}"
    textColor: "{colors.action-ink}"
  nav-pill-current:
    backgroundColor: "{colors.action-green}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.pill}"
    height: "38px"
  sheet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.sheet}"
    padding: "26px"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.panel}"
    padding: "16px"
  infobox-header:
    backgroundColor: "{colors.gallery-deep}"
    textColor: "#ffffff"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.sheet-ink}"
    rounded: "{rounded.pill}"
    height: "40px"
---

# Design System: Miracle Parade

## Overview

**Creative North Star: "A game wiki on a starry sky"**

Miracle Parade looks like a wiki that belongs to its game: rounded, friendly and bright, in the spirit of Nookipedia with a modern hand. The page is the sky: a blue-black night with drawn stars and small outlined Kookoos in the open spaces. A slate menu bar hangs from the top with rounded bottom corners. All content sits on pale, dotted paper sheets with big radii, a white border and a solid drop edge. Inside a sheet, mist-blue panels and tiles group things. The colors come from Trixie: night wing, slate feather, horn pink, feather blue, tassel gold. A light version (`data-theme="light"`) swaps the night for a pale feather-blue sky with slate-blue stars and Kookoos and a rose headline accent, and keeps everything else; the site follows the system setting until the visitor picks Dark or Light in the More menu.

The approved static mock is the source of truth for this look. The system it replaced (the "Collection Album": pine-teal cloth, bone plates, a serif display face, section colour boards, stamps and catalogue numbers) is gone, and a test keeps its utilities out.

**Key characteristics**
- Cream sheets on the sky; oat panels on the sheets; nothing else is a container.
- One planet green for pressing and for "this one": buttons, the current nav pill, a selected tab or chip, the found mark. Trixie's horn pink stays for links on the sky and the headline accent, never a control. Gold is only a highlight: search matches, text selection, map markers.
- Baloo 2 for headings, navigation and buttons; Nunito for text. Japanese uses Zen Maru Gothic for both.
- Solid drop edges instead of blurred shadows.
- Original drawn art on pastel rounded tiles; neighbors in round portraits.
- Entity pages are wiki articles: breadcrumb, folder tabs, lead sentence, contents, leaf-marked sections, a coloured infobox.

## Colors

Tokens live in `app/globals.css` and are named by purpose. Components use token utilities only; raw hex and Tailwind palette classes fail `lib/design-tokens.test.ts`.

### Surfaces
- **Sky** (`--ground`, `-mid`, `-low`, `-glow`): the page. Text on it is `--ground-ink`, secondary `--ground-muted`, links `--ground-link`. The hero's accent word uses `--ground-accent` (yellow at night, burnt orange by day).
- **Bar** (`--bar`, `--bar-raise`): the menu bar and the phone tab bar; slate. Text is `--bar-ink`.
- **Sheet** (`--sheet`, with `--paper` lighter and `--panel`, `--panel-edge` darker): pale blue-white. Text is `--sheet-ink`, secondary `--sheet-muted`, links `--sheet-link`.

A surface sets the contextual utilities for everything inside it: `text-ink`, `text-muted`, `border-rule`, `border-rule-strong`, `bg-raise`, `outline-focus` and the `link` utility. The page is sky; the `sheet` utility and the `on-sheet` / `on-bar` classes switch context.

### Action
`--action` is planet green. On paper it is the deep green with white text; on the sky and the menu bar it is the brighter `--planet` green with ink text, so a filled control stands 3:1 off the bar. `--action-press` is the darker step for hover, the pressed state and borders. Filled buttons have no edge or shadow. Links on paper are the deep rose `--sheet-link`; links on the sky are horn pink. `--highlight` is the gold, never a control.

### Section hues
Each database section has three values, set by `section-<key>`: a bright hue (the mock's; leaf markers, tints), a deep hue that carries white text (infobox header and border) and a dark text hue for labels on tinted paper. Neighbors pink, Omni Gallery leaf green, Furniture plum, Recipes coral, Starsea blue.

### Status tags
Small filled pills that describe the state of data: green (added), blue (verified, curated), yellow (updated, corrected, sample). The word carries the meaning.

### Danger
`--danger` is the one red, for controls that report or take something down: the Report flag on market listings and admin Remove buttons. It is text and icon color on the sheet surfaces (`--sheet`, `--paper`, `--chip`, `--panel`), the same in both themes because sheets are; it is never a fill and never used on the sky or the bar.

### Tiles and art
Art sits on six pastels (`--tile-pink`, `-blue`, `-green`, `-plum`, `-yellow`, `-coral`) with a white edge. `tileTone()` picks one per type; neighbors spread over all six. Drawings keep their own fixed fills (`--art-*`) and one brown ink.

### Contrast
Every text and surface pair in `lib/design-tokens.test.ts` meets WCAG AA (4.5:1); focus rings, control outlines, the hour strip and the hero accent meet 3:1.

## Typography

- **Baloo 2** (`font-display`), weight 800: `h1` to `h3`, the wordmark, nav pills, buttons, tile names, table headers, infobox headers.
- **Nunito** (`font-sans`), base weight 600, bold 700 to 800 for emphasis and chips.
- **Zen Maru Gothic** follows both for Japanese, loaded in on-demand slices. Japanese headings break between phrases.
- Chinese (both scripts), Korean and Thai use the reader's system font for their script after the two Latin fonts, at base weight 500 because those fonts have no 600. Russian headings fall to Nunito, which has Cyrillic; Baloo 2 does not. Any element with its own `lang` gets the stack for that language.
- Tables, definition lists, times and `kbd` use tabular figures.

Roles, all as `text-*` utilities: hero (home headline only), title (`h1`), heading (article `h2`), headline (panel and card headings, the wordmark), subhead (`h3`, tile names), lead (1.0625rem), body, small (0.9375rem), fine (0.84375rem), micro (0.75rem). Components use these steps, not literal sizes. Prose is capped near 68ch.

## Layout

One centred column, about 1240px of content, with a fluid gutter. The bar is sticky. From 1280px it holds the wordmark, nav pills (Home, the five sections, Guides), the search pill, language and theme. Below that it holds the wordmark, search and a menu button; the five sections sit in a fixed bottom tab bar and the rest (Home, Guides, Tools, Changelog, language, theme) in a bottom sheet.

- **Home**: hero on the sky (headline, description, big search pill, real counts) beside the "Today on your planet" card; then one sheet with the browse tiles, a neighbors row, recent changes, the next birthday and the state of editing.
- **Directories**: one sheet. Title with the section's leaf, count badges, search, sort, view toggle, a filter panel (a bottom sheet below 1024px), then the grid of tiles or the wiki table. Starsea lists planetoid panels.
- **Articles**: breadcrumb on the sky, folder tabs, then one sheet in two columns: the article, and a 320px infobox. On a phone the infobox comes straight after the title and chips.

## Elevation and shape

Depth is a solid offset edge with no blur: `shadow-sheet` (10px), `shadow-drop` (6px), `shadow-bar`. Tiles carry a 4 to 5px bottom border instead. Only the search modal and hover cards add a soft shadow (`shadow-pop`).

Radii are large: sheets 30px (22px on phones), panels 22px, art tiles 20px, tables and controls 16px, tags 8px. Buttons, chips, inputs and nav pills are full pills. A dashed border always means "not recorded yet" or "planned".

## Components

- **Sheet** (`sheet` utility) and **panel** / **tile** utilities.
- **LeafHeading**: a heading with the leaf marker; `panel` variant for panels, `article` variant on a dotted rule. The leaf takes a section hue or the action yellow.
- **Buttons** (`buttonClasses`): leaf shaped (`leaf`, `leaf-sm`: three rounded corners and a tucked bottom-left, like the LeafHeading marker). Primary is flat planet green with white text, secondary a clear fill with a thin rule ring, quiet has no fill. Pressing darkens and shrinks slightly. Round icon buttons stay round.
- **Chips** (`chipClasses`): cream pill with a line border; selected is yellow with a tick. Used for filters and for the planner's radio groups. **Tag** is the static chip; **Badge** a filled count.
- **IconTile**: art on a pastel tile; round for neighbors.
- **EntityTile** (directory grid) and **RelTile** (related entries, with a hover card).
- **Wiki table** (`.wiki-table`): rounded, oat header, paper cells, sortable headers in directories.
- **Infobox** (`.infobox`): section-coloured header and border, the art, grouped label and value rows.
- **HourStrip**, state chips for seasons and weather, and the yellow **Note** callout.
- **FoundToggle**: a star until pressed, a yellow tick after; as a labelled pill on articles and a 40px dot on tiles and rows. Stored on the device.
- **UnknownSlip**: the dashed slip for a value nobody has recorded.
- **Status**: the data-state pill.
- **Search**: a cream pill in the bar and a big pill in the hero, both opening the modal (Ctrl K).

## Do and don't

- Do put content on a sheet, and group inside it with panels or tiles.
- Do use token utilities, and add any new colour to `app/globals.css` and to the contrast test.
- Do keep the answer first on an article: infobox and lead before anything else.
- Do show a missing value as the dashed Unknown slip.
- Don't render a control for a feature that is not built. Planned tabs are visibly disabled and say so.
- Don't print catalogue numbers, stamps or seals.
- Don't use emoji, the game's logo, its characters or its art. All art is original.
- Don't invent data or statistics. Counts come from the data layer.
- Don't use blurred card shadows, gradients on text, or serif type.
