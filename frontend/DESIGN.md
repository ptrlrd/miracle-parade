---
name: Miracle Parade
description: An unofficial game wiki for a tiny planet. A warm off-white page under deep indigo starry bands, with one gold lantern for the thing that matters on each page.
colors:
  night: "#171238"
  night-2: "#251e56"
  night-3: "#352b70"
  night-line: "#473e7e"
  night-ink: "#f8f0f4"
  night-soft: "#c4bde6"
  lantern: "#f5b841"
  lantern-glow: "#ffd98a"
  lantern-press: "#e6a52b"
  lantern-text: "#8a4a00"
  lantern-wash: "#fdf3dc"
  lantern-ink: "#1d1846"
  ground: "#f6f1f5"
  ground-deep: "#ece5ee"
  surface: "#fefbfa"
  peach: "#f6e3d8"
  peach-deep: "#ebcdbc"
  ink: "#1d1846"
  ink-soft: "#4a4577"
  line: "#dad0de"
  line-strong: "#7d729f"
  panel-edge: "#dfd5e3"
  focus: "#2c2394"
  danger: "#b3172a"
typography:
  display:
    fontFamily: "Fraunces, Noto Serif, Georgia, serif"
    fontWeight: 600
    fontFeature: "SOFT 100"
  text:
    fontFamily: "Nunito Sans, system-ui, sans-serif"
    fontWeight: 400
rounded:
  tag: "6px"
  control: "8px"
  tile: "10px"
  panel: "14px"
  callout: "22px"
components:
  button-primary:
    backgroundColor: "{colors.lantern}"
    textColor: "{colors.lantern-ink}"
    rounded: "{rounded.control}"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.control}"
  details:
    backgroundColor: "{colors.ground-deep}"
    textColor: "{colors.ink}"
    rounded: "{rounded.callout}"
  where-callout:
    backgroundColor: "{colors.lantern-wash}"
    textColor: "{colors.ink}"
    rounded: "{rounded.callout}"
---

# Design System: Miracle Parade

## Overview

**Creative North Star: "Lantern hour"**

The hour after sunset in a village under the Starsea. The reading surface is a warm off-white with deep indigo ink, so long text stays easy. The header, the page-title band, the Neighbors strip and the footer are night sky with a thin field of stars. The one thing that matters on a page is lit like a lantern: gold. Depth comes from the contrast between day and night, never from boxes or shadows.

The owner chose this direction on 2026-12-21 after three rounds of mockups. The approved mockups live in `vibes/c2/` (outside the repo); they are the layout reference. The previous look (starry sky ground, dotted cream sheets, leaf-marked headings, green leaf buttons, solid drop edges) is gone, and `lib/design-tokens.test.ts` keeps its utilities out.

**Key characteristics**
- Warm off-white `ground` with indigo `ink`; content sits directly on it, with no sheet around a page.
- Night bands (`band-night`) for the header, page titles, the home Neighbors strip and the footer.
- Gold `lantern` for the primary action and the active marker. Amber `lantern-text` is the only amber used as text on light.
- Fraunces (soft axis) for headings, Nunito Sans for text.
- Rectangular controls, 8px radius. Never pills.
- Line icons (Lucide, 1.75 stroke) on stat rows; no stock icon in a colored square.
- No shadows on cards. The one soft glow is the home season panel.

## Colors

All tokens live in `app/globals.css`; components use token utilities only. Raw hex and Tailwind palette classes fail `lib/design-tokens.test.ts`.

### Roles (light)
- **Night** (`night`, `night-2`, `night-3`, `night-line`, `night-ink`, `night-soft`): bands. `night-ink` text is 15.9:1, `night-soft` 10.0:1 on `night`.
- **Lantern** (`lantern`, `lantern-glow`, `lantern-press`, `lantern-wash`, `lantern-ink`): the action fill, its hover, the warm callout wash. `lantern-ink` on `lantern` is 9.3:1. `lantern` itself is never text on a light surface (1.6:1); amber text on light is `lantern-text` (6.2:1 on `ground`, 5.6:1 on `ground-deep`, 6.2:1 on `lantern-wash`).
- **Ground** (`ground`, `ground-deep`, `surface`, `peach`, `peach-deep`): the page, the inset panel and Details sidebar, raised fields and menus, hover wash and the furniture shelf plank.
- **Ink** (`ink`, `ink-soft`, `line`, `line-strong`): text 14.8:1 and secondary text 7.8:1 on `ground`; `line` is a decorative hairline, `line-strong` is the 3:1 edge for controls.
- **Pick** (`pick`, `pick-ink`): the selected state of chips, segmented controls and tabs (ink fill). Selected never uses gold; gold means "do this".

- **Islet map** (`map-land-0` to `map-land-7`, `map-water`, `map-pool`, `map-sea`, `map-shallow`, `map-sand`, `map-path`, `map-field`, `map-rim`, `map-cliff`, `map-wall`, `map-fall`): the ground, water and line colors of the islet maps, mixed from the tokens above. The map pictures carry the same colors flattened, so the legend swatches match them; change both together. The tilted pictures shade the same colors, so they need drawing again too. A tilted map shows a step as a wall and a waterfall as stripes, so those two legend swatches follow the view: `map-cliff` lines top-down, `map-wall` tilted (the middle tone of the drawn walls, which the pictures mix from `art-clay`). The open part of a pond stays exactly `map-water` in both views, so it never reads as `map-sea`. Low ground is `map-land-0`, and each step up moves one tone.
- **Islet map pins** (`lib/islet-icons.ts`): a round `paper` coin with an `ink` ring holds the game picture, on pins, in the spot list and in the legend. The ring is dashed while a spot is not confirmed. A kind without a picture, or one whose picture fails to load, keeps its drawn sign. Puzzle spots, buildings and market stalls have no picture in the game; game pieces stay drawn because their color is a puzzle clue; a planted crop is a dot, because its squares are too close together for pictures. A pin or a landmark badge never covers another one, the place of any spot or landmark, or a crop dot: where it would, `lib/islet-pins.ts` moves it aside on a stalk that ends at its real place. A stalk never runs under another pin or badge, or over a crop dot or another place. Spots within a few pixels of each other are one place: their pins stand side by side or one above the other on one stalk, 44 px apart so each keeps its own tap target. The end of a spot's stalk is always `highlight`, so it reads apart from landmark stalks, which end in `ink`, and from crop dots. On the tilted map a dashed stalk means the place is behind higher ground; a landmark's dot is then `paper` too, while a spot's stays `highlight`.

Old token names stay where the role maps cleanly: `ground`, `sheet` (now the raised surface), `paper`, `chip`, `panel`, `line`, `bar` (the night band), `action` (the lantern), `section-*` hues, `tag-*`, `tile-*`, `art-*`. Section hues remain for tool pages and are a phase 2 cleanup.

### Dark scheme
`data-theme="dark"` (saved choice, else the system preference; light is the default). The ground becomes `night` (#171238), the inset panel #1f1a4a, the raised surface #251e56, ink flips to `night-ink`, secondary text `night-soft`, amber text becomes the lantern itself, the Where wash becomes #35290f, the hills fade into the ground. Bands keep their stars and are separated by a 1px `night-line` rule. Tag and rarity pastels become deep tints with light ink. The share cards and server-made images keep their own palette (`lib/share-card/palette.ts`).

## Typography

Headings: Fraunces with the SOFT axis at 100 and automatic optical size, weight 600 (hero 560 to 700 for the gold word). Text: Nunito Sans 400 with 700 for labels. Body 17px at 1.6; labels 14 to 15px in sentence case, never tiny uppercase. `font-extrabold` resolves to 700 on purpose.

Per script (only the page's own locale loads its face, all `display: swap`): Russian headings Noto Serif (Cyrillic), text Nunito Sans (Cyrillic); Japanese Noto Serif JP headings over the Japanese system sans; Korean Noto Serif KR; Simplified and Traditional Chinese Noto Serif SC and TC; Thai Noto Serif Thai. Vietnamese uses the extended Nunito Sans slice.

Scale: 13, 15, 17, 20, 28, 36, a fluid title up to 60px and a fluid hero up to 68px.

## Layout

One centered column, 1288px with a fluid gutter. Page types:

- **Home**: night hero with the only hills, afterglow and constellation; H1 with "Starsea" upright bold gold; search; the season panel (the one glow). Then the Today strip with line icons, Browse as an index of rows, everything else as ruled columns, the Neighbors night band, recent changes.
- **Entity**: night title band (crumbs, picture and title side by side, tags, Mark found and Share). Then a stat row where "Where" (or the first fact) is a flat `lantern-wash` callout and larger, an "On this page" sticky bar, the article, and a flat inset Details sidebar (`ground-deep`, no shadow). On phones the crumbs collapse to one back link and Details comes after the article, with a jump link in the bar.
- **Guide**: night title band; the Contents rail on the right at 1280px and up as a constellation list (the one place nodes appear on inner pages), a sticky horizontal jump bar below.
- **Browse list**: night band with the title, the count and the search; one toolbar row with Filters and the Grid/Table toggle on phones (the Sort control moves into the filters sheet there), filters beside the list on desktop; items stand on a peach shelf line with an even two-line name height.

Inner pages end flat. Hills, afterglow and the constellation appear on the home page only.

## Layers

One ordered set of `--z-index-*` tokens in `app/globals.css`, used as `z-bar`, `z-dock` and so on. A numeric z-index fails `lib/design-tokens.test.ts`. From the lowest to the highest:

| Token | What sits there |
|---|---|
| `under`, `cover`, `lift`, `edge` | Parts of one piece: a backdrop behind it, the stretched card link, a control above that link, a pinned table column |
| `bar` | Rows pinned under the header: the jump row, Market filters, the studio stage and tabs, Back to top |
| `drop` | A small menu opened from the page |
| `dock` | Bars at the bottom of the window: the studio bar, the cooking list, the phone tab bar |
| `float` | The Ask button and its window, hover previews |
| `notice` | Consent, install and sign-in notices, short status messages |
| `header` | The site header with everything it opens: Browse, languages, notifications |
| `full` | A layer that takes the whole window, such as the Ask window on a phone |
| `skip` | The skip link |

The header is its own stacking context, so a menu inside it is only as high as `header`; the value on the menu itself does not reach the page. Dialogs (the phone menu, search, studio dialogs) use the browser's top layer and sit above all of these.

## Components

- **Menus**: `app/components/shell/menu-groups.ts` holds the groups for both menus, seven entries or fewer each. A tool sits in the group of the thing it is for; Tools lists them all. An open menu always fits the window: its content scrolls inside it, with an arrow while there is more below. On a phone each group is one compact panel of 40px icons, four across, or fewer where a name needs the room (measured in `label-width.ts`); a name takes two lines at most and never breaks inside a word.
- **Buttons**: rectangular, 8px, 44px tall. Primary lantern with `lantern-ink`; secondary `raise` fill; quiet. No pills, no colored nav dots, no corner brackets.
- **Chips and tags**: `chip` fill, selected is `pick`. Tags are 6px rectangles.
- **Inputs**: `paper` fill with a 1px `line-strong` ring, 48px (44px compact).
- **Navigation**: header 56px on phones, 64px from 1024px; the active section has a 3px lantern underline; the phone tab bar is flat with a lantern bar above the active tab.
- **Tables**: `TableFrame` and `.wiki-table`: a 2px ink rule under the header, hairline rows, no box. Under 640px rows stack as label and value pairs; keep that.
- **Callout**: `lantern-wash`, 22px radius (`radius-callout`), no edge. The Details sidebar and the Beat Boogie song picker use the same 22px.
- **Toasts, dialogs and menus** sit on `sheet` (`surface`) with a 1px `line` edge and the soft `shadow-pop`; they are the only things that float.

## Do and don't

Do: put content directly on `ground`; use a night band for a page title; light one thing per page with lantern; use `lantern-text` for amber text; use Lucide line icons on stats; keep the answer above the fold on phones.

Don't: put hills, afterglow or the constellation on an inner page; use pills; add colored nav dots or L-shaped corner brackets; add shadows to inner cards; use gold as a selected state; use `lantern` as text on a light surface; put a rounded card around every block; print "Unknown"; use emoji or add game art that is not already served from the CDN.
