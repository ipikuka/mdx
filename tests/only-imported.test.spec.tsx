import { describe, expect, test } from "vitest";
import dedent from "dedent";

import { routers } from "./utils/index.js";

const baseUrl = "https://example.com/article.mdx";

/**
 * Avatar is only imported: it is given to Card as a value, not placed as an element
 */
const article = dedent`
  import Avatar from "./avatar.mdx";
  import Card from "./card.mdx";
  import Box from "./box.mdx";

  # Article

  ## Usage

  Main text[^1].

  <Card components={{ Avatar }} />

  <Box />

  [^1]: Main definition.
`;

const sources = {
  "https://example.com/avatar.mdx": dedent`
    ## Usage

    Avatar text[^1], [to usage](#usage).

    [^1]: Avatar definition.
  `,
  "https://example.com/card.mdx": "<Avatar />",
  // Box imports Avatar itself, so it has another copy
  "https://example.com/box.mdx": dedent`
    import Avatar from "./avatar.mdx";

    <Wrap components={{ Avatar }} />
  `,
};

const Wrap = ({ components }: { components: { Avatar: React.ComponentType } }) => (
  <components.Avatar />
);

const ids = (html: string) => [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);

const duplicates = (html: string) =>
  ids(html).filter((id, index) => ids(html).indexOf(id) !== index);

describe.each(Object.keys(routers))(
  "a document that is only imported, in the %s router",
  (router) => {
    const run = routers[router];

    // ******************************************
    test("with compile-per-occurrence, each copy gets its own name", async () => {
      const { html, error } = await run(
        article,
        { mdxOptions: { baseUrl }, sources },
        { Wrap },
      );

      expect(error).toBeUndefined();

      // every ID is unique on the page
      expect(duplicates(html)).toEqual([]);

      // the article keeps its IDs
      expect(ids(html)).toEqual(
        expect.arrayContaining(["usage", "user-content-fn-1", "footnote-label"]),
      );

      // the copy of the article, and the copy of Box
      for (const name of ["avatar.import", "avatar.import-1"]) {
        expect(ids(html)).toEqual(
          expect.arrayContaining([
            `${name}-usage`,
            `${name}-user-content-fn-1`,
            `${name}-user-content-fnref-1`,
            `${name}-footnote-label`,
          ]),
        );
        // the link goes to the heading of the same copy
        expect(html).toContain(`href="#${name}-usage"`);
      }
    });

    // ******************************************
    test("one copy that is rendered twice has the same IDs twice", async () => {
      const { html, error } = await run(
        dedent`
        import Avatar from "./avatar.mdx";
        import Card from "./card.mdx";

        <Card components={{ Avatar }} />

        <Card components={{ Avatar }} />
      `,
        { mdxOptions: { baseUrl }, sources },
      );

      expect(error).toBeUndefined();
      expect(duplicates(html)).toContain("avatar.import-usage");
    });

    // ******************************************
    test("with compile-once, a copy gets no name", async () => {
      const { html, error } = await run(
        article,
        { mdxOptions: { baseUrl }, sources, sourcesCompilation: "compile-once" },
        { Wrap },
      );

      expect(error).toBeUndefined();
      expect(ids(html).some((id) => id.includes(".import"))).toBe(false);
    });
  },
);
