import { describe, expect, test } from "vitest";
import dedent from "dedent";

import { routers } from "./utils/index.js";

const baseUrl = "https://example.com/article.mdx";

/**
 * A tag with children, such as <Card>...</Card>, is a use with its own name, as <Card /> is;
 * its children belong to the article, and take the place of {props.children} in card.mdx
 */
const article = dedent`
  import Card from "./card.mdx";
  import Avatar from "./avatar.mdx";

  ## Main

  Main text[^1].

  <Card>
    <Avatar />
  </Card>

  <Card />

  [^1]: Main note.
`;

const sources = {
  "https://example.com/card.mdx": dedent`
    ## Card

    Card text[^1], [to card](#card).

    {props.children}

    [^1]: Card note.
  `,
  "https://example.com/avatar.mdx": dedent`
    ## Avatar

    Avatar text[^1].

    [^1]: Avatar note.
  `,
};

const ids = (html: string) => [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
const headings = (html: string) => [...html.matchAll(/<h2 id="([^"]*)"/g)].map((m) => m[1]);

const duplicates = (html: string) =>
  ids(html).filter((id, index) => ids(html).indexOf(id) !== index);

describe.each(Object.keys(routers))("a tag with children, in the %s router", (router) => {
  const run = routers[router];

  // ******************************************
  test("is a use with its own IDs, and its children are in the place of props.children", async () => {
    const { html, toc, error } = await run(article, { mdxOptions: { baseUrl }, sources });

    expect(error).toBeUndefined();
    expect(duplicates(html)).toEqual([]);

    expect(headings(html)).toEqual(["main", "card-card", "avatar-avatar", "card-1-card"]);
    expect(toc?.map((item) => item.href)).toEqual([
      "#main",
      "#card-card",
      "#avatar-avatar",
      "#card-1-card",
      "#footnote-label",
    ]);

    // the link of each use goes to its own heading
    expect(html).toContain('href="#card-card"');
    expect(html).toContain('href="#card-1-card"');
  });

  // ******************************************
  test("its footnotes are in the one section of the article", async () => {
    const { html, error } = await run(article, { mdxOptions: { baseUrl }, sources });

    expect(error).toBeUndefined();
    expect(html.match(/<section/g)).toHaveLength(1);

    // the two Cards have the same definition, so it is one entry
    expect([...html.matchAll(/<li id="([^"]*)"/g)].map((m) => m[1])).toEqual([
      "user-content-fn-1",
      "card-user-content-fn-1",
      "avatar-user-content-fn-1",
    ]);
    expect(
      [...html.matchAll(/data-footnote-ref="true"[^>]*>(\d+)</g)].map((m) => m[1]),
    ).toEqual(["1", "2", "3", "2"]);
  });

  // ******************************************
  test("two tags with children are two uses", async () => {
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
    expect(duplicates(html)).toEqual([]);
    expect(headings(html)).toEqual(["card-card", "card-1-card"]);
  });

  // ******************************************
  test("with compile-once, the uses share their IDs", async () => {
    const { html, error } = await run(article, {
      mdxOptions: { baseUrl },
      sources,
      sourcesCompilation: "compile-once",
    });

    expect(error).toBeUndefined();
    expect(headings(html)).toEqual(["main", "card", "avatar", "card"]);
  });
});
