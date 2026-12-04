import "./RentalFaq.scss";

import { useId } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";

import FaqList, { type FaqEntry } from "@/components/FaqList/FaqList";
import { translateList } from "@/i18n/translateList";

import SectionHeading from "../SectionHeading/SectionHeading";

/** The entries as schema.org `FAQPage` structured data. */
const toFaqSchema = (items: readonly FaqEntry[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: item.answer },
  })),
});

/**
 * The questions organisers ask before hiring (audience, sound engineer, how
 * to ask), and the same entries as `FAQPage` JSON-LD.
 */
const RentalFaq = () => {
  const { t } = useTranslation();
  const titleId = useId();
  const items = translateList<FaqEntry>(t, "rentalPage.faq.items");

  return (
    <section id="questions" className="rentalFaq" aria-labelledby={titleId}>
      <Helmet>
        <script type="application/ld+json">
          {JSON.stringify(toFaqSchema(items))}
        </script>
      </Helmet>
      <div className="faqWrap">
        <SectionHeading
          eyebrow={t("rentalPage.faq.label")}
          title={t("rentalPage.faq.title")}
          titleId={titleId}
        />
        <FaqList items={items} />
      </div>
    </section>
  );
};

export default RentalFaq;
