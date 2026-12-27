import { describe, expect, test } from "vitest";
import React from "react";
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

    [^s]: Shared   definition.
    [^2]: Note two.
  `,
};

const attributes = (html: string, name: string) =>
  [...html.matchAll(new RegExp(` ${name}="([^"]*)"`, "g"))].map((m) => m[1]);

const ids = (html: string) => attributes(html, "id");

/**
 * the footnote references, as [their number, their target]
 */
const references = (html: string) =>
  [
    ...html.matchAll(
      /<a [^>]*href="#([^"]*)" id="[^"]*" data-footnote-ref="true"[^>]*>(\d+)<\/a>/g,
    ),
  ].map((m) => [Number(m[2]), m[1]]);

/**
 * the entries of the section, as [their ID, their text without the backlinks]
 */
const entries = (html: string) =>
  [...html.matchAll(/<li id="([^"]*)">(.*?)<\/li>/gs)].map((m) => [
    m[1],
    m[2]
      .replace(/<a [^>]*data-footnote-backref[^>]*>.*?<\/a>/g, "")
      .replace(/<[^>]+>/g, "")
      .trim(),
  ]);

const backlinks = (html: string) =>
  [
    ...html.matchAll(/<a [^>]*href="#([^"]*)" data-footnote-backref="" aria-label="([^"]*)"/g),
  ].map((m) => [m[1], m[2]]);

/**
 * the page has every ID once, and every footnote link has a target
 */
function expectAConsistentPage(html: string) {
  expect(ids(html).filter((id, index) => ids(html).indexOf(id) !== index)).toEqual([]);

  for (const [, target] of references(html)) expect(ids(html)).toContain(target);
  for (const [target] of backlinks(html)) expect(ids(html)).toContain(target);
  for (const id of attributes(html, "aria-describedby")) expect(ids(html)).toContain(id);

  expect(html.match(/data-footnotes/g)).toHaveLength(1);
}

describe.each(Object.keys(routers))("footnotes in the %s router", (router) => {
  const run = routers[router];

  describe.each(Object.entries(notes))("an imported document used twice, %s", (_, note) => {
    // ******************************************
    test("with compile-per-occurrence, all footnotes are in one section of the article", async () => {
      const { html, toc, error } = await run(article, {
        mdxOptions: { baseUrl },
        sources: { "https://example.com/note.mdx": note },
      });

      expect(error).toBeUndefined();
      expectAConsistentPage(html);

      // the table of contents has the one "Footnotes" heading
      expect(toc?.map((item) => [item.value, item.href])).toEqual([
        ["Footnotes", "#footnote-label"],
      ]);

      // the same definition is one entry, numbered in reading order
      expect(entries(html)).toEqual([
        ["user-content-fn-1", "Shared definition."],
        ["note-user-content-fn-2", "Note two."],
      ]);

      expect(references(html)).toEqual([
        [1, "user-content-fn-1"],
        [1, "user-content-fn-1"],
        [2, "note-user-content-fn-2"],
        [1, "user-content-fn-1"],
        [2, "note-user-content-fn-2"],
      ]);

      // a backlink for each reference, as remark-rehype labels them
      expect(backlinks(html)).toEqual([
        ["user-content-fnref-1", "Back to reference 1"],
        [expect.stringMatching(/^note-user-content-fnref-/), "Back to reference 1-2"],
        [expect.stringMatching(/^note-1-user-content-fnref-/), "Back to reference 1-3"],
        ["note-user-content-fnref-2", "Back to reference 2"],
        ["note-1-user-content-fnref-2", "Back to reference 2-2"],
      ]);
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

  // ******************************************
  test("a definition can have components, the scope, imports and export const", async () => {
    const source = dedent`
      import Note from "./note.mdx";
      import Intro from "./intro.mdx";

      export const stamp = () => "2026-12-28";

      # Article

      Guide[^a], stamp[^b].

      <Note />

      <Intro />

      [^a]: See <Badge color="blue">the guide</Badge>.
      [^b]: Stamp: {stamp()}.
    `;

    const sources = {
      "https://example.com/note.mdx": dedent`
        import Avatar from "./avatar.mdx";
        export const team = "Docs";
        export const year = 2000 + 26;

        Guide[^1], owner[^2], team[^3], year[^4], avatar[^5].

        [^1]: See <Badge color="blue">the guide</Badge>.
        [^2]: Written by {owner}.
        [^3]: Team: <Badge color="green">{team}</Badge>.
        [^4]: Year: {year}.
        [^5]: Shown with <Avatar />.
      `,
      // nested: the uses of Note in Intro get the numbers too
      "https://example.com/intro.mdx": dedent`
        import Note from "./note.mdx";

        Intro[^i], [link](https://example.com)[^o].

        <Note />

        [^i]: Intro *text*.
        [^o]: Written by Talat.
      `,
      "https://example.com/avatar.mdx": "<span>(avatar)</span>",
    };

    const Badge = (props: { color: string; children?: React.ReactNode }) => (
      <span className={`badge-${props.color}`}>{props.children}</span>
    );
    const a = (props: React.ComponentProps<"a">) => <a data-custom="" {...props} />;

    const { html, error } = await run(
      source,
      { mdxOptions: { baseUrl }, sources, scope: { owner: "Talat" } },
      { Badge, a },
    );

    expect(error).toBeUndefined();
    expectAConsistentPage(html);

    expect(entries(html)).toEqual([
      ["user-content-fn-a", "See the guide."],
      ["user-content-fn-b", "Stamp: 2026-12-28."],
      ["note-user-content-fn-2", "Written by Talat."],
      ["note-user-content-fn-3", "Team: Docs."],
      ["note-user-content-fn-4", "Year: 2026."],
      ["note-user-content-fn-5", "Shown with (avatar)."],
      ["intro-user-content-fn-i", "Intro text."],
    ]);

    // the components of the user draw the definitions and the backlinks
    expect(html).toContain('<span class="badge-blue">the guide</span>');
    expect(html).toContain('<span class="badge-green">Docs</span>');
    expect(html).toMatch(
      /<a data-custom="" href="#user-content-fnref-a" data-footnote-backref=""/,
    );

    // "Written by {owner}." in Note and "Written by Talat." in Intro look the same
    expect(references(html).filter(([n]) => n === 3)).toHaveLength(3);
  });

  // ******************************************
  test("expressions in attributes, member paths, and a definition that doesn't end with a paragraph", async () => {
    const note = (text: string) => dedent`
      export const extra = { tone: "dark" };

      Text[^1], more[^2], list[^3], anchor[^4].

      [^1]: ${text}
      [^2]: <Badge {...extra}>spread</Badge> and {site.missing}.
      [^3]:
          > quoted
      [^4]: <a id="custom-anchor" href="#somewhere">anchor</a>
    `;

    const Badge = (props: { color?: string; children?: React.ReactNode }) => (
      <span className={`badge-${props.color ?? "none"}`}>{props.children}</span>
    );

    const { html, error } = await run(
      dedent`
        import Note from "./note.mdx";
        import Other from "./other.mdx";

        <Note />

        <Other />
      `,
      {
        mdxOptions: { baseUrl },
        sources: {
          "https://example.com/note.mdx": note(
            "Site <Badge color={site.color}>{site.name}</Badge>.",
          ),
          // the same, with the values written out: it looks the same
          "https://example.com/other.mdx": note('Site <Badge color="blue">Example</Badge>.'),
        },
        scope: { site: { name: "Example", color: "blue" } },
      },
      { Badge },
    );

    expect(error).toBeUndefined();
    expectAConsistentPage(html);

    expect(entries(html)).toEqual([
      ["note-user-content-fn-1", "Site Example."],
      ["note-user-content-fn-2", "spread and ."],
      ["note-user-content-fn-3", "quoted"],
      ["note-user-content-fn-4", "anchor"],
      // a definition with a value that is known only at run time is another entry in another document
      ["other-user-content-fn-2", "spread and ."],
    ]);

    // the backlink of a definition that doesn't end with a paragraph is after it
    expect(html).toMatch(/<\/blockquote>\s+<a [^>]*href="#note-user-content-fnref-3"/);
  });

  // ******************************************
  test("the keys of sources can be bare names", async () => {
    const { html, error } = await run(
      dedent`
        import Note from "note";

        Main[^1].

        <Note />

        [^1]: Main.
      `,
      { mdxOptions: { baseUrl }, sources: { note: "Note[^1].\n\n[^1]: Note." } },
    );

    expect(error).toBeUndefined();
    expect(entries(html)).toEqual([
      ["user-content-fn-1", "Main."],
      ["note-user-content-fn-1", "Note."],
    ]);
  });

  // ******************************************
  test("the options of remark-rehype for the footnotes are kept", async () => {
    const { html, toc, error } = await run(article, {
      mdxOptions: {
        baseUrl,
        remarkRehypeOptions: {
          footnoteLabel: "Notes",
          footnoteLabelTagName: "h3",
          footnoteLabelProperties: { className: ["label"] },
          footnoteBackLabel: (index: number, k: number) => `Back ${index + 1}.${k}`,
          footnoteBackContent: "^",
        },
      },
      sources: { "https://example.com/note.mdx": notes["the same label"] },
    });

    expect(error).toBeUndefined();
    expect(html).toContain('<h3 class="label" id="footnote-label">Notes</h3>');
    expect(backlinks(html).map(([, label]) => label)).toEqual([
      "Back 1.1",
      "Back 1.2",
      "Back 1.3",
      "Back 2.1",
      "Back 2.2",
    ]);
    expect(html).toMatch(/data-footnote-backref=""[^>]*>\^<\/a>/);
    expect(toc?.map((item) => [item.value, item.href])).toEqual([["Notes", "#footnote-label"]]);
  });

  // ******************************************
  test.each<[string, true | string[] | undefined]>([
    ["true", true],
    ["a list", ["toc"]],
    ["undefined", undefined],
  ])("the numbers go into the scope too, with vfileDataIntoScope %s", async (_, fields) => {
    const { html, error } = await run(article, {
      mdxOptions: { baseUrl },
      sources: { "https://example.com/note.mdx": notes["the same label"] },
      vfileDataIntoScope: fields,
    });

    expect(error).toBeUndefined();
    expect(references(html).map(([n]) => n)).toEqual([1, 1, 2, 1, 2]);
  });

  // ******************************************
  test("without footnotes, there is no section", async () => {
    const { html, toc, error } = await run(article.replace(/\[\^1\]/g, ""), {
      mdxOptions: { baseUrl },
      sources: { "https://example.com/note.mdx": "Note text." },
    });

    expect(error).toBeUndefined();
    expect(html).not.toContain("data-footnotes");
    expect(toc).toEqual([]);
  });

  // ******************************************
  test("a definition can't use the props of its document", async () => {
    const { error } = await run(article, {
      mdxOptions: { baseUrl },
      sources: { "https://example.com/note.mdx": "Text[^1].\n\n[^1]: {_props.name}." },
    });

    expect(error?.message).toMatch(/note\.mdx/);
    expect(error?.message).toMatch(/uses "props", which a footnote can't see/);
  });

  // ******************************************
  test("the scope can't have the names that the footnotes use", async () => {
    const { error } = await run(article, {
      mdxOptions: { baseUrl },
      sources: { "https://example.com/note.mdx": notes["the same label"] },
      scope: { __footnotes: 1 },
    });

    expect(error?.message).toMatch(/The scope can't have "__footnotes" or "__footnoteDefs"/);
  });
});
