import { describe, expect, test } from "vitest";

import { serialize, type SerializeOptions } from "../src/serialize.js";
import { evaluate } from "../src/rsc.js";

const sources = { "https://example.com/note.mdx": "Note" };

const scopeOf = {
  serialize: async (source: string, mdxOptions: SerializeOptions["mdxOptions"]) => {
    const result = await serialize({ source, options: { sources, mdxOptions } });
    if ("error" in result) throw result.error;
    return result.scope as Record<string, unknown>;
  },
  evaluate: async (source: string, mdxOptions: SerializeOptions["mdxOptions"]) => {
    const { scope, error } = await evaluate({ source, options: { sources, mdxOptions } });
    if (error) throw error;
    return scope as Record<string, unknown>;
  },
};

describe.each(Object.entries(scopeOf))("__footnotes in the scope, with %s", (_, scopeFor) => {
  test.each([
    ["md", "without footnotes", "Hi", false],
    ["md", "with a footnote", "Hi[^1].\n\n[^1]: Note.", false],
    ["mdx", "without footnotes", "Hi", true],
    ["mdx", "with a footnote", "Hi[^1].\n\n[^1]: Note.", true],
    ["detect", "without footnotes", "Hi", true],
    [undefined, "without footnotes", "Hi", true],
  ] as const)("format %s, %s", async (format, _, source, expected) => {
    const scope = await scopeFor(source, {
      baseUrl: `https://example.com/article.${format === "md" ? "md" : "mdx"}`,
      ...(format && { format }),
    });

    expect("__footnotes" in scope).toBe(expected);
    expect(Object.values(scope)).not.toContain(undefined);
  });
});
