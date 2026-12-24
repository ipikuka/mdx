import { describe, expect, test } from "vitest";
import * as React from "react";
import ReactDOMServer from "react-dom/server";
import dedent from "dedent";

import { MDXClient, type MDXComponents } from "../src/index.js";
import { serialize, type SerializeOptions, type TocItem } from "../src/serialize.js";
import { evaluate, type EvaluateOptions } from "../src/rsc.js";

type Options = SerializeOptions & EvaluateOptions;

type Outcome = { html: string; toc?: TocItem[]; error?: Error };

/**
 * The same source and options, in the "pages" router (serialize + MDXClient)
 * and in the "app" router (evaluate).
 */
const routers: Record<
  string,
  (source: string, options?: Options, components?: MDXComponents) => Promise<Outcome>
> = {
  pages: async (source, options, components) => {
    const result = await serialize<Record<string, unknown>>({ source, options });

    if ("error" in result) return { html: "", error: result.error };

    const html = ReactDOMServer.renderToStaticMarkup(
      <MDXClient {...result} components={components} />,
    );

    return { html, toc: result.scope.toc };
  },
  app: async (source, options, components) => {
    const { content, scope, error } = await evaluate({ source, options, components });

    if (error) return { html: "", error };

    return { html: ReactDOMServer.renderToStaticMarkup(content), toc: scope.toc };
  },
};

const ids = (html: string) => [...html.matchAll(/<h\d id="([^"]*)"/g)].map((m) => m[1]);
const toc = (items: TocItem[] | undefined) =>
  items?.map(({ value, href }) => `${value} ${href}`);

const baseUrl = "https://example.com/article.mdx";

const article = dedent`
  import Note from "./note.mdx";

  # My article

  <Note />

  <Note />
`;

describe.each(Object.keys(routers))("composition in the %s router", (router) => {
  const run = routers[router];

  // ******************************************
  test("the toc without sources", async () => {
    const { html, toc: items, error } = await run("# Title\n\n## Usage", {});

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["title", "usage"]);
    expect(toc(items)).toEqual(["Usage #usage"]); // h1 is not in the toc by default
  });

  // ******************************************
  test("a heading with a value, without sources", async () => {
    const source = dedent`
      ---
      title: Getting Started
      ---

      ## {frontmatter.title}

      ## What is new in {version}
    `;

    const {
      html,
      toc: items,
      error,
    } = await run(source, {
      parseFrontmatter: true,
      scope: { version: "2.4.0" },
    });

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["getting-started", "what-is-new-in-240"]);
    expect(toc(items)).toEqual([
      "Getting Started #getting-started",
      "What is new in 2.4.0 #what-is-new-in-240",
    ]);
  });

  // ******************************************
  test("compile-once: one toc with the headings of the imported documents", async () => {
    const {
      html,
      toc: items,
      error,
    } = await run(article, {
      sources: { "https://example.com/note.mdx": "## Usage" },
      sourcesCompilation: "compile-once",
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["my-article", "usage", "usage"]);
    expect(toc(items)).toEqual(["Usage #usage", "Usage #usage"]);
  });

  // ******************************************
  test("with sources, compile-per-occurrence is the default", async () => {
    const {
      html,
      toc: items,
      error,
    } = await run(article, {
      sources: { "https://example.com/note.mdx": "## Usage" },
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["my-article", "note-usage", "note-1-usage"]);
    expect(toc(items)).toEqual(["Usage #note-usage", "Usage #note-1-usage"]);
  });

  // ******************************************
  test("compile-per-occurrence: each use gets its own heading IDs", async () => {
    const {
      html,
      toc: items,
      error,
    } = await run(article, {
      sources: { "https://example.com/note.mdx": "## Usage" },
      sourcesCompilation: "compile-per-occurrence",
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["my-article", "note-usage", "note-1-usage"]);
    expect(toc(items)).toEqual(["Usage #note-usage", "Usage #note-1-usage"]);
  });

  // ******************************************
  test("compile-per-occurrence: a heading with a value in an imported document", async () => {
    const note = dedent`
      ---
      title: Usage
      ---

      ## {frontmatter.title}
    `;

    const {
      html,
      toc: items,
      error,
    } = await run(article, {
      parseFrontmatter: true,
      sources: { "https://example.com/note.mdx": note },
      sourcesCompilation: "compile-per-occurrence",
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["my-article", "note-usage", "note-1-usage"]);
    expect(toc(items)).toEqual(["Usage #note-usage", "Usage #note-1-usage"]);
  });

  // ******************************************
  test("a missing component in an imported document is escaped", async () => {
    const { html, error } = await run(article, {
      sources: { "https://example.com/note.mdx": "## Usage\n\n<Missing />\n\nText" },
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(html).not.toContain("Missing");
    expect(html.match(/<p>Text<\/p>/g)).toHaveLength(2);
  });

  // ******************************************
  test("sources in markdown format", async () => {
    const {
      html,
      toc: items,
      error,
    } = await run("# Title\n\n## Usage", {
      sources: { "https://example.com/note.mdx": "## Note" },
      mdxOptions: { baseUrl, format: "md" },
    });

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["title", "usage"]);
    expect(toc(items)).toEqual(["Usage #usage"]); // h1 is not in the toc by default
  });

  // ******************************************
  test("the plugins of the user run after the opinionated plugins", async () => {
    const seen: string[] = [];

    const rehypeSeeIds =
      () => (tree: { children: Array<{ properties?: { id?: string } }> }) => {
        for (const node of tree.children)
          if (node.properties?.id) seen.push(node.properties.id);
      };

    const { error } = await run("# Title", { mdxOptions: { rehypePlugins: [rehypeSeeIds] } });

    expect(error).toBeUndefined();
    expect(seen).toEqual(["title"]); // the slug plugin has already run
  });

  // ******************************************
  test("the remark and recma plugins of the user run too", async () => {
    const seen: string[] = [];

    const remarkSee = () => () => void seen.push("remark");
    const recmaSee = () => () => void seen.push("recma");

    const { error } = await run("# Title", {
      mdxOptions: { remarkPlugins: [remarkSee], recmaPlugins: [recmaSee] },
    });

    expect(error).toBeUndefined();
    expect(seen).toEqual(["remark", "recma"]);
  });

  // ******************************************
  test("the handlers are merged, the handlers of the user win", async () => {
    const source = "Term\n: Definition\n\n**bold**";

    const { html, error } = await run(source, {
      mdxOptions: {
        remarkRehypeOptions: {
          handlers: {
            strong: (state, node: Parameters<typeof state.all>[0]) => ({
              type: "element",
              tagName: "b",
              properties: {},
              children: state.all(node),
            }),
          },
        },
      },
    });

    expect(error).toBeUndefined();
    expect(html).toContain("<dl>"); // the handlers of remark-definition-list are kept
    expect(html).toContain("<b>bold</b>"); // the handler of the user
  });
});

/**
 * the IDs on the page, and the links that are not the links of rehype-autolink-headings
 */
const allIds = (html: string) => [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
const links = (html: string) => [...html.matchAll(/<a href="([^"]*)">/g)].map((m) => m[1]);

/**
 * no duplicate ID, and every link of the page and of the toc has a target
 */
function expectSeparated(html: string, items: TocItem[] | undefined) {
  const pageIds = allIds(html);
  expect(pageIds).toEqual([...new Set(pageIds)]);

  const hrefs = [...html.matchAll(/href="#([^"]*)"/g)].map((m) => m[1]);
  for (const href of [...hrefs, ...(items ?? []).map((item) => item.href.slice(1))]) {
    expect(pageIds).toContain(href);
  }
}

const articleWithEnd = dedent`
  import Note from "./note.mdx";

  # My article

  <Note />

  <Note />

  ## The end
`;

const noteWithLinks = dedent`
  ## Usage

  ## Other {#custom}

  [to usage](#usage) [to custom](#custom) [to the end](#the-end)
`;

describe.each(Object.keys(routers))("separated IDs and links in the %s router", (router) => {
  const run = routers[router];

  // ******************************************
  test("each use has its own heading IDs, also the IDs written in it", async () => {
    const {
      html,
      toc: items,
      error,
    } = await run(articleWithEnd, {
      sources: { "https://example.com/note.mdx": noteWithLinks },
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual([
      "my-article",
      "note-usage",
      "note-custom",
      "note-1-usage",
      "note-1-custom",
      "the-end",
    ]);
    expect(html).not.toContain("note-note-");
    expect(toc(items)).toEqual([
      "Usage #note-usage",
      "Other #note-custom",
      "Usage #note-1-usage",
      "Other #note-1-custom",
      "The end #the-end",
    ]);
    expectSeparated(html, items);
  });

  // ******************************************
  test("the links reach the headings of the same use, a link to the article doesn't change", async () => {
    const { html, error } = await run(articleWithEnd, {
      sources: { "https://example.com/note.mdx": noteWithLinks },
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(links(html)).toEqual([
      "#note-usage",
      "#note-custom",
      "#the-end",
      "#note-1-usage",
      "#note-1-custom",
      "#the-end",
    ]);
  });

  // ******************************************
  test("a link inside JSX", async () => {
    const note = "## Usage\n\n<div>\n\n[to usage](#usage)\n\n</div>";

    const { html, error } = await run(article, {
      sources: { "https://example.com/note.mdx": note },
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(links(html)).toEqual(["#note-usage", "#note-1-usage"]);
  });

  // ******************************************
  test("the footnotes don't change", async () => {
    const note = "Text.[^1]\n\n[^1]: Footnote.";

    const { html, error } = await run(article, {
      sources: { "https://example.com/note.mdx": note },
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(html.match(/ id="user-content-fn-1"/g)).toHaveLength(2);
    expect(html.match(/ id="user-content-fnref-1"/g)).toHaveLength(2);
    expect(html.match(/ id="footnote-label"/g)).toHaveLength(2);
    expect(html.match(/href="#user-content-fn-1"/g)).toHaveLength(2);
    expect(html.match(/href="#user-content-fnref-1"/g)).toHaveLength(2);
    expect(html).not.toContain("note-user-content");
    expect(html).not.toContain("note-footnote-label");
  });

  // ******************************************
  test("compile-once: the IDs and the links don't change", async () => {
    const { html, error } = await run(articleWithEnd, {
      sources: { "https://example.com/note.mdx": noteWithLinks },
      sourcesCompilation: "compile-once",
      mdxOptions: { baseUrl },
    });

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["my-article", "usage", "custom", "usage", "custom", "the-end"]);
    expect(links(html)).toEqual([
      "#usage",
      "#custom",
      "#the-end",
      "#usage",
      "#custom",
      "#the-end",
    ]);
  });

  // ******************************************
  test("without sources: the IDs and the links don't change", async () => {
    const source = "## Usage\n\n## Other {#custom}\n\n[to usage](#usage) [to custom](#custom)";

    const { html, toc: items, error } = await run(source, {});

    expect(error).toBeUndefined();
    expect(ids(html)).toEqual(["usage", "custom"]);
    expect(links(html)).toEqual(["#usage", "#custom"]);
    expect(toc(items)).toEqual(["Usage #usage", "Other #custom"]);
    expect(items?.map((item) => item.content)).toEqual([
      [{ type: "text", value: "Usage" }],
      [{ type: "text", value: "Other" }],
    ]); // no icon of the heading link
    expectSeparated(html, items);
  });
});
