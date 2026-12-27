import { describe, expect, test } from "vitest";
import dedent from "dedent";

import { routers } from "./utils/index.js";

const baseUrl = "https://example.com/article.mdx";

/**
 * A tag with children, such as <Card>...</Card>, is not a use with its own name in next-mdx-remote-client:
 * it is compiled as a copy for each document that imports it; its children are uses
 */
const article = dedent`
  import Card from "./card.mdx";
  import Avatar from "./avatar.mdx";
  import Box from "./box.mdx";

  # Article

  ## Card

  Main text[^c].

  <Card>
    <Avatar />
  </Card>

  <Box />

  [^c]: Main definition.
`;

const sources = {
  "https://example.com/card.mdx": dedent`
    ## Card

    Card text[^c], [to card](#card).

    {_props.children}

    [^c]: Card definition.
  `,
  "https://example.com/avatar.mdx": "## Avatar",
  // Box has another <Card>...</Card>, so another copy
  "https://example.com/box.mdx": dedent`
    import Card from "./card.mdx";

    <Card>
      Box content
    </Card>
  `,
};

const ids = (html: string) => [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);

const duplicates = (html: string) =>
  ids(html).filter((id, index) => ids(html).indexOf(id) !== index);

describe.each(Object.keys(routers))("a tag with children, in the %s router", (router) => {
  const run = routers[router];

  // ******************************************
  test("with compile-per-occurrence, each copy gets its own name", async () => {
    const { html, error } = await run(article, { mdxOptions: { baseUrl }, sources });

    expect(error).toBeUndefined();

    // every ID is unique on the page
    expect(duplicates(html)).toEqual([]);

    // the article keeps its IDs
    expect(ids(html)).toEqual(
      expect.arrayContaining(["card", "user-content-fn-c", "footnote-label"]),
    );

    // the children are uses
    expect(ids(html)).toContain("avatar-avatar");

    // the copy of the article, and the copy of Box
    for (const name of ["card.import", "card.import-1"]) {
      expect(ids(html)).toEqual(
        expect.arrayContaining([
          `${name}-card`,
          `${name}-user-content-fn-c`,
          `${name}-user-content-fnref-c`,
          `${name}-footnote-label`,
        ]),
      );
      // the link goes to the heading of the same copy
      expect(html).toContain(`href="#${name}-card"`);
    }
  });

  // ******************************************
  test("two tags with children in one document share a copy, so its IDs come twice", async () => {
    const { html, error } = await run(
      dedent`
        import Card from "./card.mdx";

        <Card>
          One
        </Card>

        <Card>
          Two
        </Card>
      `,
      { mdxOptions: { baseUrl }, sources },
    );

    expect(error).toBeUndefined();
    expect(duplicates(html)).toContain("card.import-card");
  });

  // ******************************************
  test("with compile-once, a copy gets no name", async () => {
    const { html, error } = await run(article, {
      mdxOptions: { baseUrl },
      sources,
      sourcesCompilation: "compile-once",
    });

    expect(error).toBeUndefined();
    expect(ids(html).some((id) => id.includes(".import"))).toBe(false);
  });
});
