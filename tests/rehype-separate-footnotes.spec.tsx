import { describe, expect, test } from "vitest";
import type { Element, Root } from "hast";
import { VFile } from "vfile";

import { createRehypeSeparateFootnotes } from "../src/lib/rehype-separate-footnotes.js";

const a = (properties: Element["properties"]): Element => ({
  type: "element",
  tagName: "a",
  properties,
  children: [],
});

/**
 * the footnotes as remark-rehype generates them, with a few unusual properties
 */
const tree = (): Root => ({
  type: "root",
  children: [
    {
      type: "element",
      tagName: "p",
      properties: {},
      children: [
        a({
          href: "#user-content-fn-1",
          id: "user-content-fnref-1",
          dataFootnoteRef: true,
          ariaDescribedBy: ["footnote-label", "other"],
        }),
        a({ href: "https://example.com", dataFootnoteRef: true }), // no ID, not a fragment
        a({ href: "#usage", id: "link" }), // not a footnote link
      ],
    },
    {
      type: "element",
      tagName: "section",
      properties: { dataFootnotes: true, className: ["footnotes"] },
      children: [
        { type: "text", value: "\n" },
        { type: "element", tagName: "h2", properties: { id: "footnote-label" }, children: [] },
        { type: "element", tagName: "p", properties: { id: "kept" }, children: [] },
        {
          type: "element",
          tagName: "ol",
          properties: {},
          children: [
            { type: "text", value: "\n" },
            {
              type: "element",
              tagName: "li",
              properties: { id: "user-content-fn-1" },
              children: [
                {
                  type: "element",
                  tagName: "span",
                  properties: { id: "in-definition" },
                  children: [],
                },
                a({ href: "#user-content-fnref-1", dataFootnoteBackref: "" }),
              ],
            },
          ],
        },
      ],
    },
  ],
});

const run = (name: string | undefined) => {
  const root = tree();
  createRehypeSeparateFootnotes(() => name)()(root, new VFile());
  return JSON.stringify(root);
};

describe("rehypeSeparateFootnotes", () => {
  test("the footnotes that remark-rehype generates get the name, nothing else changes", () => {
    const result = run("note");

    expect(result).toContain(
      '"href":"#note-user-content-fn-1","id":"note-user-content-fnref-1"',
    );
    expect(result).toContain('"ariaDescribedBy":["note-footnote-label","other"]');
    expect(result).toContain('"href":"https://example.com"');
    expect(result).toContain('"href":"#usage","id":"link"');
    expect(result).toContain('"id":"note-footnote-label"');
    expect(result).toContain('"id":"kept"');
    expect(result).toContain('"id":"note-user-content-fn-1"');
    expect(result).toContain('"id":"in-definition"');
    expect(result).toContain('"href":"#note-user-content-fnref-1"');
  });

  test("does nothing without a name", () => {
    expect(run(undefined)).toBe(JSON.stringify(tree()));
  });
});
