import "./FaqList.scss";

import { FiChevronDown } from "react-icons/fi";

export interface FaqEntry {
  question: string;
  answer: string;
}

interface FaqListProps {
  items: readonly FaqEntry[];
}

/**
 * Questions and answers, each answer folded in a native `<details>`: it opens
 * with the keyboard and its text stays in the HTML for crawlers.
 */
const FaqList = ({ items }: Readonly<FaqListProps>) => (
  <div className="faqList">
    {items.map((item) => (
      <details key={item.question} className="faqItem">
        <summary className="faqQuestion">
          <span>{item.question}</span>
          <FiChevronDown className="faqChevron" aria-hidden="true" />
        </summary>
        <p className="faqAnswer">{item.answer}</p>
      </details>
    ))}
  </div>
);

export default FaqList;
