/**
 * `local/no-magic-string-comparison`: a string literal compared against a value
 * (`page.kind === "blocked"`, `case "active":`) is a magic string. The allowed
 * values of a field must be declared once, as a named constant, and every
 * comparison goes through that constant (`page.kind === PAGE_KIND.BLOCKED`), so
 * a renamed or removed value is a compile error rather than a silent `false`.
 *
 * Declare the values `as const` and derive the type from them; TypeScript still
 * narrows a discriminated union on `x.kind === KIND.BLOCKED`:
 *
 *   export const PAGE_KIND = { BLOCKED: "blocked", PAGE: "page" } as const;
 *   export type PageKind = (typeof PAGE_KIND)[keyof typeof PAGE_KIND];
 *
 * Not reported, because the literal is not a domain value:
 * - the empty string (`value === ""`);
 * - `typeof x === "string"` and `switch (typeof x)`, which compare against the
 *   language's own type names.
 *
 * Shared by the CovalTech templates (backend and frontend of ads-saas and
 * website-template): keep the copies identical.
 */

const COMPARISON_OPERATORS = new Set(["===", "!==", "==", "!="]);

/** The literal text when `node` is a non-empty string literal, else null. */
const stringLiteralValue = (node) => {
  if (node.type === "Literal" && typeof node.value === "string") {
    return node.value === "" ? null : node.value;
  }

  if (node.type === "TemplateLiteral" && node.expressions.length === 0) {
    const text = node.quasis[0]?.value.cooked ?? "";
    return text === "" ? null : text;
  }

  return null;
};

const isTypeofExpression = (node) =>
  node.type === "UnaryExpression" && node.operator === "typeof";

export default {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow comparing against a string literal; compare against a named constant instead",
    },
    schema: [],
    messages: {
      magicString:
        'Magic string "{{ value }}": compare against a named constant (e.g. an `as const` object in helpers/constants) instead of a string literal.',
    },
  },

  create(context) {
    const report = (node, value) =>
      context.report({ node, messageId: "magicString", data: { value } });

    return {
      BinaryExpression(node) {
        if (!COMPARISON_OPERATORS.has(node.operator)) return;

        for (const [literal, other] of [
          [node.left, node.right],
          [node.right, node.left],
        ]) {
          const value = stringLiteralValue(literal);
          if (value !== null && !isTypeofExpression(other)) {
            report(literal, value);
          }
        }
      },

      SwitchStatement(node) {
        if (isTypeofExpression(node.discriminant)) return;

        for (const switchCase of node.cases) {
          const value = switchCase.test && stringLiteralValue(switchCase.test);
          if (value) report(switchCase.test, value);
        }
      },
    };
  },
};
