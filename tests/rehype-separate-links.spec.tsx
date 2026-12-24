import { describe, expect, test } from "vitest";
import type { Root } from "hast";
import { VFile } from "vfile";

import { createRehypeSeparateLinks } from "../src/lib/rehype-separate-links.js";

const tree = (): Root => ({
  type: "root",
  children: [
    { type: "element", tagName: "h2", properties: { id: "note-usage" }, children: [] },
    {
      type: "element",
      tagName: "p",
      properties: {},
      children: [
        { type: "element", tagName: "a", properties: { href: "#usage" }, children: [] },
        { type: "element", tagName: "a", properties: { href: "#%E0" }, children: [] },
        {
          type: "element",
          tagName: "a",
          properties: { href: "https://example.com" },
          children: [],
        },
        { type: "text", value: "text" },
      ],
    },
  ],
});

const hrefs = (root: Root) =>
  (root.children[1] as { children: { properties?: { href?: string } }[] }).children.map(
    (child) => child.properties?.href,
  );

describe("rehypeSeparateLinks", () => {
  test("a link to an ID of the same use gets the name, others don't change", () => {
    const root = tree();
    createRehypeSeparateLinks(() => "note")()(root, new VFile());

    expect(hrefs(root)).toEqual(["#note-usage", "#%E0", "https://example.com", undefined]);
  });

  test("does nothing without a name", () => {
    const root = tree();
    createRehypeSeparateLinks(() => undefined)()(root, new VFile());

    expect(hrefs(root)).toEqual(["#usage", "#%E0", "https://example.com", undefined]);
  });
});
