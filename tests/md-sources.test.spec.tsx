import { describe, expect, test } from "vitest";
import dedent from "dedent";

import { routers } from "./utils/index.js";

const baseUrl = "https://example.com/article.mdx";

const article = dedent`
  import Note from "./note.md";

  ## Main

  Main text[^1].

  <Note />

  <Note />

  [^1]: Main note.
`;

/**
 * Markdown, not MDX: a comment is fine, and {1 + 1} is text
 */
const sources = {
  "https://example.com/note.md": dedent`
    <!-- a comment -->

    ## Partial

    Partial text[^1], {1 + 1}, [to partial](#partial).

    [^1]: Partial note.
  `,
};

const attributes = (html: string, name: string) =>
  [...html.matchAll(new RegExp(` ${name}="([^"]*)"`, "g"))].map((m) => m[1]);

const headings = (html: string) =>
  [...html.matchAll(/<h2 id="([^"]*)"/g)]
    .map((m) => m[1])
    .filter((id) => id !== "footnote-label");

describe.each(Object.entries(routers))(
  'a ".md" document in sources with format "detect", in %s',
  (_, render) => {
    test("is Markdown, with its own IDs and one footnotes section", async () => {
      const { html, toc, error } = await render(article, {
        sources,
        mdxOptions: { baseUrl, format: "detect" },
      });

      expect(error).toBeUndefined();
      expect(html).not.toContain("a comment");
      expect(html).toContain("Partial text");
      expect(html).toContain("{1 + 1}");

      expect(headings(html)).toEqual(["main", "note-partial", "note-1-partial"]);
      expect(attributes(html, "href")).toContain("#note-1-partial");
      expect(toc?.map((item) => item.href)).toEqual([
        "#main",
        "#note-partial",
        "#note-1-partial",
        "#footnote-label",
      ]);

      expect(html.match(/<section data-footnotes/g)).toHaveLength(1);
      expect([...html.matchAll(/<li id="([^"]*)">/g)].map((m) => m[1])).toEqual([
        "user-content-fn-1",
        "note-user-content-fn-1",
      ]);

      const ids = attributes(html, "id");
      expect(new Set(ids).size).toBe(ids.length);
    });

    test('with "compile-once", each document keeps its own section', async () => {
      const { html, error } = await render(article, {
        sources,
        sourcesCompilation: "compile-once",
        mdxOptions: { baseUrl, format: "detect" },
      });

      expect(error).toBeUndefined();
      expect(headings(html)).toEqual(["main", "partial", "partial"]);
      expect(html.match(/<section data-footnotes/g)).toHaveLength(3);
    });

    test('with format "mdx", the ".md" document is MDX, and the comment is an error', async () => {
      const { error } = await render(article, { sources, mdxOptions: { baseUrl } });

      expect(error?.message).toMatch(/error compiling MDX in note\.md/);
    });
  },
);
