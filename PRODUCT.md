# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **The party crowd**: tekno fans who follow Gazmatek's events. They come to see the next party, check the line-up and the resident artists, and now to buy merch or digital releases.
- **Artists and the scene**: the Belgian tekno and sound system community, who follow the collective, its artists and its releases, and judge its credibility.

Organisers renting the sound system exist (Services and Contact pages) but are not the primary audience of the site.

## Product Purpose

The website of Gazmatek System, a Belgian sound system collective (ASBL) active since 2016: underground tekno events, resident artists, sound system rental, and a webshop. Success means:

1. people discover the next event and come to it;
2. the shop sells merch and digital releases, which fund the sound system;
3. the site carries the collective's image and underground credibility.

## Positioning

A sound system collective run by its own crew, rooted in the Belgian free party and tekno scene, with its own artists, its own events and its own equipment. The site is the collective's voice, not a ticketing or promoter platform.

## Operating Context

- Visitors mostly arrive from social media (Instagram, Facebook, SoundCloud, YouTube), often on phones, around an upcoming event.
- Shared links matter: artist and event pages are previewed on social networks (server-side Open Graph tags).
- Bilingual site: French (default) and English, under `/fr/` and `/en/`.
- Shop flow: products in Medusa (admin at the shop API), payment through Mollie's hosted checkout, digital releases delivered by emailed download links, merch shipped (Belgium, EU, rest of the world) or collected at an event.

## Capabilities and Constraints

- Frontend: React 19 + Vite SPA, SCSS, GSAP animations, i18next; backend: Express (SEO, redirects, Open Graph); shop: Medusa v2 (`shop/`).
- Pages: home, about, artists (list + detail), events (hub, upcoming, archive, detail), services (rental), contact, terms, shop (list, product, cart, checkout, payment return, order confirmation).
- Content lives in code (`frontend/src/content/artists.ts`, `events.ts`) and, for the shop, in the Medusa admin.
- Undecided: VAT on shop sales; terms of sale and the withdrawal waiver for digital products.

## Brand Commitments

- The name **Gazmatek System** and the existing logo (`frontend/src/assets/svg/logo.svg`, `logoTypo.svg`) are non-negotiable.
- The **underground tone**: informal ("tu" in French), direct, rooted in free party and sound system culture. No corporate or promoter voice.

## Evidence on Hand

- 40 artist profiles with photos and FR/EN bios; 38 events with posters (`frontend/src/assets/img/artists`, `events`).
- Hero, team, equipment and about photography (`frontend/src/assets/img/`).
- Social channels: SoundCloud, Instagram, Facebook, YouTube (`frontend/src/config/socials.ts`).
- Shop: no real products, product photos or prices yet (two draft demo products only). Do not invent products, prices, testimonials or sales figures.

## Product Principles

1. The next event comes first: a visitor should always find what is coming up and how to get there.
2. The crew's voice over polish: the site sounds like the collective, never like a brand agency.
3. The shop serves the sound system: buying should feel like supporting the crew, and stay quick on a phone.
4. Credibility through real material: actual artists, events, photos and releases, never filler.
