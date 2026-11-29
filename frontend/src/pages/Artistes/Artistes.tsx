import "./Artistes.scss";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import SearchBar from "@/components/SearchBar/SearchBar";
import SeoHead from "@/components/SeoHead/SeoHead";
import type { AppLanguage } from "@/i18n/config";

import Container from "../../components/Container/Container";
import Section from "../../components/Section/Section";
import { ARTISTS, getFeaturedArtists } from "../../content/artists";
import ArtistCard from "./ArtistCard/ArtistCard";
import ArtistSpotlight from "./ArtistSpotlight/ArtistSpotlight";

gsap.registerPlugin(ScrollTrigger);

const featuredArtists = getFeaturedArtists();

const Artistes: React.FC = () => {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? "fr") as AppLanguage;
  const gridRef = useRef<HTMLDivElement>(null);
  const pageTitle = t("artists.pageTitle");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredArtists = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return ARTISTS;
    return ARTISTS.filter(
      (artist) =>
        artist.name.toLowerCase().includes(query) ||
        artist.styles.some((style) => style.toLowerCase().includes(query)),
    );
  }, [searchQuery]);

  const entranceContextRef = useRef<gsap.Context | null>(null);
  const previousFilteredRef = useRef(filteredArtists);

  // Card entrance animation, set up once for the initial grid.
  //
  // It must never replay while someone is using the search field. It used to
  // re-run on every filter change, fading all ~40 cards back in from opacity 0
  // in a single ~4s stagger. On iOS, WebKit reads a tap that lands while
  // content is becoming visible as a hover and drops the click, so after
  // clearing the search with the x the field took three taps before the
  // keyboard opened. Batching per viewport also keeps each animation short:
  // only the cards that scroll in together fade in, not the whole grid.
  //
  // Scoped to this grid on purpose: killing every ScrollTrigger would also
  // disable the scroll animations owned by other components.
  useEffect(() => {
    const grid = gridRef.current;

    if (!grid) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion) return;

    const context = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>(".artistCard");

      gsap.set(cards, { y: 60, opacity: 0 });

      ScrollTrigger.batch(cards, {
        start: "top 92%",
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, {
            y: 0,
            opacity: 1,
            duration: 0.6,
            stagger: 0.08,
            ease: "power2.out",
            overwrite: true,
          }),
      });
    }, grid);

    entranceContextRef.current = context;

    return () => {
      context.revert();
      entranceContextRef.current = null;
    };
  }, []);

  // The first search ends the entrance animation for good: every card is
  // shown as is, so nothing fades in under the next tap, and no card that
  // moved up in the filtered grid is left hidden behind a stale trigger.
  useEffect(() => {
    if (previousFilteredRef.current === filteredArtists) return;

    previousFilteredRef.current = filteredArtists;
    entranceContextRef.current?.revert();
  }, [filteredArtists]);

  return (
    <Container className="artistesPage">
      <SeoHead
        title={t("seo.artistsTitle")}
        description={t("seo.artistsDescription")}
        language={language}
      />

      <section className="hero">
        <div className="heroContent">
          <h1 className="title">{pageTitle}</h1>
          <p className="subtitle">{t("artists.pageSubtitle")}</p>
        </div>
      </section>

      {featuredArtists.length > 0 && (
        <Section className="spotlightSection">
          <ArtistSpotlight artists={featuredArtists} />
        </Section>
      )}

      <Section className="gridSection">
        <div className="gridHeader">
          <h2 className="sectionLabel">{t("artists.allTitle")}</h2>
          <SearchBar value={searchQuery} onChange={setSearchQuery} />
        </div>
        {filteredArtists.length === 0 ? (
          <p className="noResults">{t("artists.searchNoResults")}</p>
        ) : (
          <div ref={gridRef} className="grid">
            {filteredArtists.map((artist) => (
              <ArtistCard key={artist.id} artist={artist} />
            ))}
          </div>
        )}
      </Section>
    </Container>
  );
};

export default Artistes;
