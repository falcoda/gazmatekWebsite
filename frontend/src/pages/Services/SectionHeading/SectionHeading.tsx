import "./SectionHeading.scss";

interface SectionHeadingProps {
  /** The section's `h2`. */
  title: string;
  /** Id of the `h2`, for the section's `aria-labelledby`. */
  titleId?: string;
  /** Short uppercase label above the title. */
  eyebrow?: string;
  /** Introduction, set beside the title on wide screens. */
  text?: string;
}

/**
 * Head of a band of the rental page: eyebrow and title on the left, the
 * introduction aligned to their baseline on the right.
 */
const SectionHeading = ({
  title,
  titleId,
  eyebrow,
  text,
}: Readonly<SectionHeadingProps>) => (
  <div className="sectionHeading">
    <div className="headingMain">
      {eyebrow && <p className="headingEyebrow">{eyebrow}</p>}
      <h2 id={titleId} className="headingTitle">
        {title}
      </h2>
    </div>
    {text && <p className="headingText">{text}</p>}
  </div>
);

export default SectionHeading;
