# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Players of Petit Planet (HoYoverse's cozy life-sim), in two situations:

- **Mid-play lookup on a phone.** The game is open; the player wants one fact in seconds: where a fish spawns, what a neighbor likes, what a recipe needs.
- **Planning on desktop.** Browsing and comparing: what is out this season, what to collect next, which gifts to prepare.

A second audience is contributors: players who sign in with Discord and are granted edit rights to fill in or correct data and write guides.

## Product Purpose

Miracle Parade (miracleparade.com) is an unofficial community wiki, database and information hub for Petit Planet. It exists so players can find accurate game data fast and so the community can keep that data correct. Success is a player getting the answer on the first page they land on, and trusting it.

## Positioning

A database of the game's facts, with a community editing layer on top for what the data does not contain. Every fact is either from the game or reviewed, and only content verifiable in the released game is shown.

## Operating Context

- Lookups happen alongside the running game, usually one-handed on a phone, often at night.
- The game has seasons, time of day, weather, planetoids and neighbors with birthdays and gift preferences; players plan around these.
- The game's clock and each player's planet state are not known to the site, so time-sensitive tools take the player's own input.
- Contributors coordinate with the owner on Discord.

## Capabilities and Constraints

- Sections: Neighbors, Omnidex (fish, bugs, critters, crops, forage, cooked dishes), Furniture, Recipes, Starsea (planetoids), Guides, Tools, Changelog.
- Global search, filterable directories with grid and table views, entity pages cross-linked in both directions.
- One look in Trixie's colors, dark (a night sky) or light (a pale sky), with Kookoos flying among the stars. It follows the system setting until the visitor picks one.
- All languages the game ships; interface and editorial text machine-translated from English as a base, human edits take precedence.
- Released content only. Entities not yet verified in game are hidden.
- Planned, not built: Discord sign-in with roles, edits with a review queue and revision history, per-user trackers, patch changelog from data updates.
- Mobile-first, with a richer desktop layout.
- Stack: Next.js App Router, React, TypeScript, Tailwind CSS 4, next-intl.
- Current data is invented sample data and current art is generated placeholder art. Real data is loaded by the data import.
- Undecided: whether the automated editor account is disclosed to contributors; monetization (ads, Patreon, Ko-fi are intended later).

## Brand Commitments

- Name: Miracle Parade. Descriptor: "The wiki, database, and information hub of Petit Planet".
- Unofficial fan site. It must never be mistakable for an official HoYoverse property: no official logo, wordmark, characters or art used as site branding, and a visible disclaimer.
- Inspired by the game's cozy celestial world, not a copy of the official site.
- The owner's stated failure conditions for a polished result: it reads as a generic dashboard; it reads as a cluttered wiki; it reads as a clone of the official site; it reads as childish.
- Personality is strongest on the home page; lookup pages (lists, tables, filters) stay calmer so scanning is fast.

## Evidence on Hand

- No real game data, icons, portraits or screenshots are available to the frontend yet. Do not present sample entries as real.
- No testimonials, user counts or traffic figures exist. Do not invent any.
- Reference screenshots of the official site and an existing fan wiki were captured for direction only and are not assets.

## Product Principles

1. The answer first: a lookup should end on the page the player lands on.
2. Trust is the product: show what is known, mark what is unknown, never show what is unverified.
3. A tool with a home: expressive where the player arrives, restrained where the player works.
4. Its own identity: of the game's world, never passing as the game's publisher.
5. Built to be edited: every fact has a place a contributor can correct it.

## Accessibility & Inclusion

- WCAG AA contrast in both themes, enforced by a test on the design tokens.
- Full keyboard operation for search, filters and navigation; reduced-motion respected.
- Must work in every language the game ships, including CJK scripts.
