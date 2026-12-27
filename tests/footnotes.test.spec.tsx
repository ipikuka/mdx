import { describe, expect, test } from "vitest";
import dedent from "dedent";

import { routers } from "./utils/index.js";

const baseUrl = "https://example.com/article.mdx";

const article = dedent`
  import Note from "./note.mdx";

  # Article

  Main text[^1].

  <Note />

  <Note />

  [^1]: Shared definition.
`;

/**
 * the definition "Shared definition." is the same as in the article, with the same or another label
 */
const notes = {
  "the same label": dedent`
    Note text[^1] and[^2].

    [^1]: Shared definition.
    [^2]: Note two.
  `,
  "another label": dedent`
    Note text[^s] and[^2].

    [^s]: Shared definition.
    [^2]: Note two.
  `,
};

const attributes = (html: string, name: string) =>
  [...html.matchAll(new RegExp(` ${name}="([^"]*)"`, "g"))].map((m) => m[1]);

const ids = (html: string) => attributes(html, "id");

/**
 * the footnote links and backlinks
 */
const footnoteHrefs = (html: string) =>
  [...html.matchAll(/<a href="#([^"]*)"[^>]* data-footnote-(?:ref|backref)=/g)].map(
    (m) => m[1],
  );

describe.each(Object.keys(routers))("footnotes in the %s router", (router) => {
  const run = routers[router];

  describe.each(Object.entries(notes))("an imported document used twice, %s", (_, note) => {
    // ******************************************
    test("with compile-per-occurrence, each use has its own footnote IDs", async () => {
      const { html, toc, error } = await run(article, {
        mdxOptions: { baseUrl },
        sources: { "https://example.com/note.mdx": note },
      });

      expect(error).toBeUndefined();

      // the toc has the "Footnotes" heading of each use and of the article, with their IDs
      expect(toc?.map((item) => [item.value, item.href])).toEqual([
        ["Footnotes", "#note-footnote-label"],
        ["Footnotes", "#note-1-footnote-label"],
        ["Footnotes", "#footnote-label"],
      ]);

      // every ID is unique on the page
      expect(new Set(ids(html)).size).toBe(ids(html).length);

      // every footnote link, backlink and aria-describedby has a target
      for (const href of footnoteHrefs(html)) expect(ids(html)).toContain(href);
      for (const id of attributes(html, "aria-describedby")) expect(ids(html)).toContain(id);

      expect(ids(html).filter((id) => id.endsWith("footnote-label"))).toEqual([
        "note-footnote-label",
        "note-1-footnote-label",
        "footnote-label",
      ]);

      // the article keeps the IDs of remark-rehype
      expect(ids(html)).toContain("user-content-fn-1");
      expect(ids(html)).toContain("user-content-fnref-1");
      expect(ids(html).filter((id) => /^note-user-content-fn-/.test(id))).toHaveLength(2);
      expect(ids(html).filter((id) => /^note-1-user-content-fn-/.test(id))).toHaveLength(2);

      // the link of the heading of the footnote section goes to it
      expect(html).toContain('href="#note-1-footnote-label"');
    });

    // ******************************************
    test("with compile-once, the uses share one compiled document", async () => {
      const { html, error } = await run(article, {
        mdxOptions: { baseUrl },
        sources: { "https://example.com/note.mdx": note },
        sourcesCompilation: "compile-once",
      });

      expect(error).toBeUndefined();
      expect(ids(html).filter((id) => id === "footnote-label")).toHaveLength(3);
    });
  });
});
