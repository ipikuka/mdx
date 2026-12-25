import { describe, expect, test } from "vitest";

import { routers } from "./utils/index.js";

const D = "{process.env.HOME}";

describe.each(Object.keys(routers))("dangerous expressions in the %s router", (router) => {
  const run = routers[router];

  // ******************************************
  test("the emptied table cell is kept, the next cells don't shift", async () => {
    const { html, error } = await run(`| h1 | h2 | h3 |\n|--|--|--|\n| a | ${D} | c |`, {});

    expect(error).toBeUndefined();
    expect(html.replace(/\n/g, "")).toContain("<td>a</td><td></td><td>c</td>");
  });

  // ******************************************
  test("a link is removed if its text is only a dangerous expression", async () => {
    const { html, error } = await run(`a [${D}](https://example.com) b`, {});

    expect(error).toBeUndefined();
    expect(html).not.toContain("<a");
  });

  // ******************************************
  test("a link is kept if it has another text", async () => {
    const { html, error } = await run(`[go ${D}](https://example.com)`, {});

    expect(error).toBeUndefined();
    expect(html).toContain('<a href="https://example.com">go');
  });
});
