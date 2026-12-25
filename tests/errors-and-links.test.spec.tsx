import { describe, expect, test } from "vitest";

import { routers } from "./utils/index.js";

describe.each(Object.keys(routers))("errors and links in the %s router", (router) => {
  const run = routers[router];

  // ******************************************
  test.each([
    ["[100% done](https://example.com)", '<a href="https://example.com">100% done</a>'],
    [
      '[link](https://example.com "50% off")',
      '<a href="https://example.com" title="50% off">link</a>',
    ],
    ["![100% width](image.png)", '<img src="image.png" alt="100% width"/>'],
    ["[bad](#%E0)", '<a href="#%E0">bad</a>'],
    [
      "[encoded](https://example.com/a%20b?q=%23x)",
      '<a href="https://example.com/a%20b?q=%23x">encoded</a>',
    ],
  ])("a percent sign is kept as it is: %s", async (source, expected) => {
    const { html, error } = await run(source, {});

    expect(error).toBeUndefined();
    expect(html).toContain(expected);
  });

  // ******************************************
  test("the error of a plugin that throws is in error.cause, with the stack", async () => {
    function rehypeThrow() {
      return () => {
        throw new Error("The plugin failed");
      };
    }

    const { error } = await run("# Title", { mdxOptions: { rehypePlugins: [rehypeThrow] } });

    expect(error?.message).toContain("[next-mdx-remote-client] error compiling MDX:");
    expect(error?.message).toContain("The plugin failed");

    // an Error in the "app" router; a plain object in the "pages" router, since it is serialized
    const cause = error?.cause as { message?: string; stack?: string } | undefined;

    expect(cause?.message).toBe("The plugin failed");
    expect(cause?.stack).toContain("errors-and-links.test.spec.tsx");
  });
});
