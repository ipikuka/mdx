import { describe, expect, test } from "vitest";
import dedent from "dedent";

import { type TocItem } from "../src/serialize.js";

import { routers } from "./utils/index.js";

const baseUrl = "https://example.com/article.mdx";

const ids = (html: string) => [...html.matchAll(/<h[2-6] id="([^"]*)"/g)].map((m) => m[1]);
const values = (items: TocItem[] | undefined) => items?.map((item) => item.value);

/**
 * every link of the toc has the ID of a heading on the page, in the same order
 */
function expectTocMatchesIds(html: string, items: TocItem[] | undefined) {
  expect(items?.map((item) => item.href)).toEqual(ids(html).map((id) => `#${id}`));
}

const article = dedent`
  import Note from "./note.mdx";

  # Article

  <Note />
`;

const modes = ["compile-once", "compile-per-occurrence"] as const;

/**
 * the prefix of the heading IDs of an imported document, only with "compile-per-occurrence"
 */
const prefix = (mode: (typeof modes)[number], name: string) =>
  mode === "compile-per-occurrence" ? `${name}-` : "";

describe.each(Object.keys(routers))("export const in a heading, in the %s router", (router) => {
  const run = routers[router];

  // ******************************************
  test("2. in the article, without sources", async () => {
    const source = 'export const name = "local";\n\n## Hi {name}';

    const { html, toc, error } = await run(source, {});

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["hi-local"]);
    expect(values(toc)).toEqual(["Hi local"]);
    expectTocMatchesIds(html, toc);
  });

  // ******************************************
  test("10. the name in the scope and in the article: an error that names it", async () => {
    const source = 'export const name = "local";\n\n## Hi {name}';
    const message = /Identifier 'name' has already been declared\n"name" is also in "scope"/;

    // "serialize" compiles, the page throws while it renders
    if (router === "pages") {
      await expect(run(source, { scope: { name: "scoped" } })).rejects.toThrow(message);
    } else {
      const { error } = await run(source, { scope: { name: "scoped" } });
      expect(error?.message).toMatch(message);
    }
  });

  describe.each(modes)("with %s", (mode) => {
    const p = (name: string) => prefix(mode, name);

    // ******************************************
    test("1. in an imported document", async () => {
      const { html, toc, error } = await run(article, {
        mdxOptions: { baseUrl },
        sources: {
          "https://example.com/note.mdx": 'export const name = "local";\n\n## Hi {name}',
        },
        sourcesCompilation: mode,
      });

      expect(error).toBeUndefined();
      expect(ids(html)).toEqual([`${p("note")}hi-local`]);
      expect(values(toc)).toEqual(["Hi local"]);
      expectTocMatchesIds(html, toc);
    });

    // ******************************************
    test("3. the frontmatter of an imported document doesn't change", async () => {
      const { html, toc, error } = await run(article, {
        parseFrontmatter: true,
        mdxOptions: { baseUrl },
        sources: {
          "https://example.com/note.mdx": "---\nname: fm\n---\n\n## Hi {frontmatter.name}",
        },
        sourcesCompilation: mode,
      });

      expect(error).toBeUndefined();
      expect(ids(html)).toEqual([`${p("note")}hi-fm`]);
      expect(values(toc)).toEqual(["Hi fm"]);
      expectTocMatchesIds(html, toc);
    });

    // ******************************************
    test("4. a name only in the scope doesn't change", async () => {
      const { html, toc, error } = await run(article, {
        scope: { name: "scoped" },
        mdxOptions: { baseUrl },
        sources: { "https://example.com/note.mdx": "## Hi {name}" },
        sourcesCompilation: mode,
      });

      expect(error).toBeUndefined();
      expect(ids(html)).toEqual([`${p("note")}hi-scoped`]);
      expect(values(toc)).toEqual(["Hi scoped"]);
      expectTocMatchesIds(html, toc);
    });

    // ******************************************
    test("6. two imported documents, the same name, different values", async () => {
      const source = dedent`
        import Note from "./note.mdx";
        import Other from "./other.mdx";

        # Article

        <Note />

        <Other />
      `;

      const { html, toc, error } = await run(source, {
        mdxOptions: { baseUrl },
        sources: {
          "https://example.com/note.mdx": 'export const name = "one";\n\n## Hi {name}',
          "https://example.com/other.mdx": 'export const name = "two";\n\n## Hi {name}',
        },
        sourcesCompilation: mode,
      });

      expect(error).toBeUndefined();
      expect(ids(html)).toEqual([`${p("note")}hi-one`, `${p("other")}hi-two`]);
      expect(values(toc)).toEqual(["Hi one", "Hi two"]);
      expectTocMatchesIds(html, toc);
    });

    // ******************************************
    test("7. the article and an imported document, the same name, different values", async () => {
      const source = dedent`
        import Note from "./note.mdx";
        export const name = "art";

        # Article

        ## Hi {name}

        <Note />
      `;

      const { html, toc, error } = await run(source, {
        mdxOptions: { baseUrl },
        sources: {
          "https://example.com/note.mdx": 'export const name = "part";\n\n## Hi {name}',
        },
        sourcesCompilation: mode,
      });

      expect(error).toBeUndefined();
      expect(ids(html)).toEqual(["hi-art", `${p("note")}hi-part`]);
      expect(values(toc)).toEqual(["Hi art", "Hi part"]);
      expectTocMatchesIds(html, toc);
    });

    // ******************************************
    test("8. an object in an imported document", async () => {
      const { html, toc, error } = await run(article, {
        mdxOptions: { baseUrl },
        sources: {
          "https://example.com/note.mdx":
            'export const site = { name: "x" };\n\n## Hi {site.name}',
        },
        sourcesCompilation: mode,
      });

      expect(error).toBeUndefined();
      expect(ids(html)).toEqual([`${p("note")}hi-x`]);
      expect(values(toc)).toEqual(["Hi x"]);
      expectTocMatchesIds(html, toc);
    });

    // ******************************************
    test("5. the name in the scope and in an imported document: the value of the document", async () => {
      const { html, toc, error } = await run(article, {
        scope: { name: "scoped" },
        mdxOptions: { baseUrl },
        sources: {
          "https://example.com/note.mdx": 'export const name = "local";\n\n## Hi {name}',
        },
        sourcesCompilation: mode,
      });

      expect(error).toBeUndefined();
      expect(ids(html)).toEqual([`${p("note")}hi-local`]);
      expect(values(toc)).toEqual(["Hi local"]);
      expectTocMatchesIds(html, toc);
    });

    // ******************************************
    test("9. a value that can't be computed, the same name in the scope: the expression as it is written", async () => {
      const { html, toc, error } = await run(article, {
        scope: { name: "scoped" },
        mdxOptions: { baseUrl },
        sources: {
          "https://example.com/note.mdx": "export const name = String(1 + 1);\n\n## Hi {name}",
        },
        sourcesCompilation: mode,
      });

      expect(error).toBeUndefined();
      expect(ids(html)).toEqual([`${p("note")}hi-name`]);
      expect(values(toc)).toEqual(["Hi {name}"]); // not "Hi scoped"
      expectTocMatchesIds(html, toc);
    });
  });
});
