import { describe, expect, test } from "vitest";
import dedent from "dedent";

import { routers } from "./utils/index.js";

const baseUrl = "https://example.com/article.mdx";

const article = dedent`
  import Note from "./note.mdx";

  <Note color="red" />

  <Note color="blue">
    Some **children**.
  </Note>
`;

const sources = {
  "https://example.com/note.mdx": dedent`
    Color: {props.color}

    {props.children}
  `,
};

describe.each(Object.keys(routers))(
  "the props of an imported document, in the %s router",
  (router) => {
    const run = routers[router];

    // ******************************************
    test.each(["compile-once", "compile-per-occurrence"] as const)(
      "are props, with %s",
      async (sourcesCompilation) => {
        const { html, error } = await run(article, {
          mdxOptions: { baseUrl },
          sources,
          sourcesCompilation,
        });

        expect(error).toBeUndefined();
        expect(html).toContain("<p>Color: red</p>");
        expect(html).toContain("<p>Color: blue</p>");
        expect(html).toContain("<strong>children</strong>");
      },
    );

    // ******************************************
    test("a props in the scope is hidden by the props of the document", async () => {
      const { html, error } = await run('Hi {props.name ?? "nobody"}', {
        scope: { props: { name: "scoped" } },
      });

      expect(error).toBeUndefined();
      expect(html).toBe("<p>Hi nobody</p>");
    });
  },
);
