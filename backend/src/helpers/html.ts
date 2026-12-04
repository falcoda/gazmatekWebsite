import sanitizeHtml from "sanitize-html";

const LINK_TARGET_BLANK = "_blank";

/**
 * Sanitizes blog HTML read from the CovalPress CMS before the server-side SEO
 * route (apps/blogSeo.ts) inlines it into a document served from this origin.
 * CovalPress already sanitizes on write; this is defence in depth, since
 * rendering remote HTML verbatim would otherwise be an XSS sink. The allowlist
 * covers what the CMS editor produces: headings, paragraphs, lists, links,
 * images, emphasis, quotes, code, tables, plus text alignment and text color
 * (via a tightly scoped `style` allowlist — see `allowedStyles`).
 */
const ALLOWED_TAGS = [
  "h1",
  "h2",
  "h3",
  "h4",
  "p",
  "a",
  "ul",
  "ol",
  "li",
  "blockquote",
  "strong",
  "em",
  "u",
  "s",
  "span",
  "code",
  "pre",
  "br",
  "hr",
  "img",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
];

export const sanitizeBlogHtml = (dirty: string): string =>
  sanitizeHtml(dirty, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      // The editor sets text-align (block nodes) and color (inline <span>) as
      // inline styles; allow the `style` attribute everywhere but constrain its
      // content to a safe allowlist via `allowedStyles` below.
      "*": ["style"],
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan", "scope"],
    },
    // Only the two CSS properties the toolbar produces survive — nothing else
    // (no `position`, `background`, `url(...)`, …), so the `style` attribute
    // cannot become an XSS or layout-hijack sink. `color` accepts hex / rgb(a)
    // / hsl(a) only.
    allowedStyles: {
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
        color: [
          /^#(?:[0-9a-fA-F]{3,4}){1,2}$/,
          /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$/,
          /^hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$/,
        ],
      },
    },
    // Only http(s), protocol-relative, and same-origin paths — blocks
    // javascript:/data: URLs in href/src.
    allowedSchemes: ["http", "https"],
    allowProtocolRelative: true,
    // Force safe rel on links that open a new tab.
    transformTags: {
      a: (tagName, attribs) => {
        if (attribs.target === LINK_TARGET_BLANK) {
          attribs.rel = "noopener noreferrer";
        }
        return { tagName, attribs };
      },
    },
  });

/**
 * Strips all tags to plain text. Used to derive a meta-description / excerpt
 * fallback and to estimate reading time from sanitized HTML.
 */
export const htmlToPlainText = (html: string): string =>
  sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replaceAll(/\s+/g, " ")
    .trim();

/** A truncated, single-line plain-text summary (for excerpt/meta fallbacks). */
export const summarizeHtml = (html: string, maxLength = 160): string => {
  const text = htmlToPlainText(html);
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
};
