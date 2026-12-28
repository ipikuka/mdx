import { describe, expect, test } from "vitest";
import type { Root } from "hast";
import type { Program } from "estree-jsx";
import { fromJs } from "esast-util-from-js";
import { VFile } from "vfile";

import { createFootnotes } from "../src/lib/footnotes.js";

const footnotes = () =>
  createFootnotes({
    getSourceInstanceId: () => undefined,
    getSourceId: () => undefined,
    getSourceContext: () => undefined,
    remarkRehypeOptions: undefined,
    sources: { "./note.mdx": "Note text." },
    baseUrl: undefined,
  });

/** an article that imports "./note.mdx", or another module */
const article = (specifier: string): Root => ({
  type: "root",
  children: [
    {
      type: "mdxjsEsm",
      value: "",
      data: { estree: fromJs(`import Note from "${specifier}";`, { module: true }) },
    } as Root["children"][number],
  ],
});

const compiled = (code: string) =>
  fromJs(code, { module: true, allowReturnOutsideFunction: true }) as Program;

const run = (specifier: string, code: string) => {
  const { rehypeFootnotes, recmaFootnotes } = footnotes();
  const file = new VFile();
  rehypeFootnotes()(article(specifier), file);
  const program = compiled(code);
  recmaFootnotes()(program, file);
  return program;
};

describe("recmaFootnotes", () => {
  test("brings up the definitions of an imported document", () => {
    const program = run(
      "./note.mdx",
      `const {default: Note} = await _import("./note.mdx");\nreturn {};`,
    );

    expect(program.body).toHaveLength(3);
  });

  test.each([
    ["no `await import`", `const Note = _m.default;\nreturn {};`],
    ["no `return`", `const {default: Note} = await _import("./note.mdx");`],
  ])("fails if the compiled code has %s", (_, code) => {
    expect(() => run("./note.mdx", code)).toThrow(
      /The footnotes of "\.\/note\.mdx" can't reach the article/,
    );
  });

  test("does nothing in a document that imports no document", () => {
    const program = run("react", `const Note = _m.default;`);

    expect(program.body).toHaveLength(1);
  });
});
