import type { Element, ElementContent, Properties, Root, RootContent } from "hast";
import type {
  Expression,
  Identifier,
  Node as EstreeNode,
  Program,
  AssignmentProperty,
  Statement,
} from "estree-jsx";
import type {
  MdxJsxAttribute,
  MdxJsxFlowElementHast,
  MdxJsxTextElementHast,
} from "mdast-util-mdx-jsx";
import type { MdxFlowExpressionHast, MdxTextExpressionHast } from "mdast-util-mdx-expression";
import type { MdxjsEsmHast } from "mdast-util-mdxjs-esm";
import type { VFile } from "vfile";
import type { Options as ToHastOptions } from "mdast-util-to-hast";
import { defaultFootnoteBackContent, defaultFootnoteBackLabel } from "mdast-util-to-hast";
import { fromJs } from "esast-util-from-js";
import acornJsx from "acorn-jsx";
import { toEstree } from "hast-util-to-estree";
import { toJsxRuntime, type Jsx } from "hast-util-to-jsx-runtime";
import { visit as visitEstree } from "estree-util-visit";
import { visit } from "unist-util-visit";

type Lookup = (file: VFile) => string | undefined;

type Settings = {
  getSourceInstanceId: Lookup;
  getSourceId: Lookup;
  getSourceContext: (file: VFile) => Readonly<Record<string, unknown>> | undefined;
  remarkRehypeOptions: Readonly<ToHastOptions> | null | undefined;
  sources: Readonly<Record<string, unknown>>;
  baseUrl: string | URL | null | undefined;
};

/** a node of the backlinks, made at compile time, drawn at run time */
type Drawn = string | { t: string; p: Record<string, unknown>; c?: Drawn[] };

type Item = { id: string; n: number; backrefs: Drawn[] };

/** the numbers of the footnotes, from the composed tree, in the scope of the article */
export type FootnotesData = {
  refs: Record<string, { n: number; href: string }>;
  items: Item[];
};

/** in the scope of the article, and a prop of each use of an imported document */
export const DATA = "__footnotes";

/** the definitions of a document, as functions, exported from it */
const DEFS = "__footnoteDefs";

const LABEL_ID = "footnote-label";

type JsxElement = MdxJsxFlowElementHast | MdxJsxTextElementHast;
type HastNode = Root | RootContent;

const program = (code: string): Program =>
  fromJs(code, { module: true, plugins: [acornJsx()] } as Parameters<typeof fromJs>[1]);

const textExpression = (code: string): MdxTextExpressionHast => ({
  type: "mdxTextExpression",
  value: code,
  data: { estree: program(code) },
});

const flowExpression = (code: string, estree = program(code)): MdxFlowExpressionHast => ({
  type: "mdxFlowExpression",
  value: code,
  data: { estree },
});

const attribute = (name: string, value: string): MdxJsxAttribute => ({
  type: "mdxJsxAttribute",
  name,
  value,
});

const expressionAttribute = (name: string, code: string): MdxJsxAttribute => ({
  type: "mdxJsxAttribute",
  name,
  value: {
    type: "mdxJsxAttributeValueExpression",
    value: code,
    data: { estree: program(code) },
  },
});

const isElement = (node: HastNode, tagName?: string): node is Element =>
  node.type === "element" && (tagName === undefined || node.tagName === tagName);

const isSection = (node: HastNode): node is Element =>
  isElement(node, "section") && "dataFootnotes" in node.properties;

const isJsx = (node: HastNode): node is JsxElement =>
  node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement";

/**
 * the names that the imports and exports of a document declare,
 * and the default imports with their specifiers
 */
function declarationsOf(tree: Root) {
  const names = new Set<string>();
  const imports = new Map<string, string>();

  for (const node of tree.children) {
    if (node.type !== "mdxjsEsm") continue;

    for (const statement of (node as MdxjsEsmHast).data?.estree?.body ?? []) {
      if (statement.type === "ImportDeclaration") {
        for (const specifier of statement.specifiers) {
          names.add(specifier.local.name);
          if (specifier.type === "ImportDefaultSpecifier")
            imports.set(specifier.local.name, String(statement.source.value));
        }
      } else if (statement.type === "ExportNamedDeclaration" && statement.declaration) {
        visitEstree(statement.declaration, (node, key) => {
          if (node.type === "Identifier" && (key === "id" || key === undefined))
            names.add(node.name);
        });
      }
    }
  }

  return { names, imports };
}

/** a name or a member path ("a.b.c") whose value is known: in the scope or the frontmatter, not declared in the document */
function knownValue(
  code: string,
  values: Readonly<Record<string, unknown>> | undefined,
  locals: ReadonlySet<string>,
): string | undefined {
  const path = code.trim();
  if (!/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(path)) return undefined;

  const keys = path.split(".");
  if (locals.has(keys[0])) return undefined;

  let value: unknown = values;
  for (const key of keys) {
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, key))
      return undefined;
    value = (value as Record<string, unknown>)[key];
  }

  return typeof value === "string" || typeof value === "number" ? String(value) : undefined;
}

/**
 * what a definition looks like: case, quotes, markup and link targets count; IDs and whitespace don't;
 * "dynamic" is set if it has a value that is known only at run time, or a component of the document itself
 */
function contentOf(
  node: HastNode,
  state: {
    dynamic: boolean;
    values: Readonly<Record<string, unknown>> | undefined;
    locals: ReadonlySet<string>;
  },
): string {
  const children = (nodes: readonly HastNode[]) =>
    nodes.map((n) => contentOf(n, state)).join("");

  switch (node.type) {
    case "text":
      return node.value.normalize("NFC");
    case "element": {
      const properties = { ...node.properties, id: undefined };
      return `<${node.tagName}${JSON.stringify(properties)}>${children(node.children)}</>`;
    }
    case "mdxJsxFlowElement":
    case "mdxJsxTextElement": {
      if (node.name && state.locals.has(node.name.split(".")[0])) state.dynamic = true;

      const attributes = node.attributes.map((a) => {
        if (a.type === "mdxJsxExpressionAttribute") {
          state.dynamic = true;
          return `{${a.value}}`;
        }
        if (a.value !== null && typeof a.value === "object") {
          const value = knownValue(a.value.value, state.values, state.locals);
          if (value === undefined) state.dynamic = true;
          return `${a.name}=${JSON.stringify(value ?? `{${a.value.value}}`)}`;
        }
        return `${a.name}=${JSON.stringify(a.value)}`;
      });

      return `<${node.name}${JSON.stringify(attributes)}>${children(node.children)}</>`;
    }
    case "mdxTextExpression":
    case "mdxFlowExpression": {
      const value = knownValue(node.value, state.values, state.locals);
      if (value !== undefined) return value;

      state.dynamic = true;
      return `{${node.value}}`;
    }
    /* v8 ignore next 2 */
    default:
      return "";
  }
}

/** the estrees of the expressions in a definition, also in the attributes */
function estreesOf(node: Element): Program[] {
  const estrees: Program[] = [];

  visit(node, (child: HastNode) => {
    if (child.type === "mdxTextExpression" || child.type === "mdxFlowExpression") {
      if (child.data?.estree) estrees.push(child.data.estree);
    } else if (isJsx(child)) {
      for (const a of child.attributes) {
        const estree =
          a.type === "mdxJsxExpressionAttribute"
            ? a.data?.estree
            : a.value !== null && typeof a.value === "object"
              ? a.value.data?.estree
              : undefined;
        if (estree) estrees.push(estree);
      }
    }
  });

  return estrees;
}

/** the props of a use are not there in the "Footnotes" section of the article */
function usesProps(estrees: readonly Program[]): boolean {
  let found = false;

  for (const estree of estrees) {
    visitEstree(estree, (node, key, _, ancestors) => {
      const parent = ancestors.at(-1);
      if (
        node.type === "Identifier" &&
        (node.name === "props" || node.name === "_props") &&
        !(parent?.type === "MemberExpression" && key === "property") &&
        !(parent?.type === "Property" && key === "key")
      )
        found = true;
    });
  }

  return found;
}

/** the lowercase tags become "_t.tag", so that the components of the user replace them */
function mapTags(expression: EstreeNode, tags: Set<string>) {
  visitEstree(expression, (node) => {
    if (node.type !== "JSXOpeningElement" && node.type !== "JSXClosingElement") return;
    if (node.name.type !== "JSXIdentifier" || !/^[a-z][a-z0-9]*$/.test(node.name.name)) return;

    tags.add(node.name.name);
    node.name = {
      type: "JSXMemberExpression",
      object: { type: "JSXIdentifier", name: "_t" },
      property: { type: "JSXIdentifier", name: node.name.name },
    };
  });
}

/** the backlinks, as remark-rehype makes them, and how they are drawn at run time */
function backlinksOf(
  options: Readonly<ToHastOptions> | null | undefined,
  index: number,
  refs: readonly string[],
) {
  const label = options?.footnoteBackLabel ?? defaultFootnoteBackLabel;
  const content = options?.footnoteBackContent ?? defaultFootnoteBackContent;

  const draw = (type: unknown, props: Record<string, unknown>): Drawn => {
    const { children, ...p } = props;
    const list: unknown[] =
      children === undefined ? [] : Array.isArray(children) ? children : [children];
    return { t: String(type), p, c: list as Drawn[] };
  };
  const jsx = draw as unknown as Jsx;

  return refs.flatMap((ref, k): Drawn[] => {
    let children = typeof content === "string" ? content : content(index, k + 1);
    if (typeof children === "string") children = { type: "text", value: children };

    const link: Element = {
      type: "element",
      tagName: "a",
      properties: {
        href: `#${ref}`,
        dataFootnoteBackref: "",
        ariaLabel: typeof label === "string" ? label : label(index, k + 1),
        className: ["data-footnote-backref"],
      },
      children: Array.isArray(children) ? children : [children],
    };

    return [" ", toJsxRuntime(link, { Fragment: "", jsx, jsxs: jsx }) as unknown as Drawn];
  });
}

/**
 * Creates the plugins that put the footnotes of all documents of one evaluation into one "Footnotes"
 * section at the end of the article, with "sources" and "compile-per-occurrence". Each definition stays
 * a function in its own document, so it can use the components, imports, "export const" and the scope
 * of its document; the numbers come from the composed tree, in reading order.
 *
 * - rehypeFootnotes (each document): the section goes; its definitions become `export const __footnoteDefs`;
 *   the references get their number and target from `__footnotes`; the uses of the imported documents get
 *   `__footnotes` as a prop; the article gets the one section.
 * - rehypeNumberFootnotes (only the composed tree): numbers the references in reading order, makes the
 *   definitions that look the same one entry, and writes `__footnotes` into `file.data`.
 * - recmaFootnotes (each document): adds the `__footnoteDefs` of the imported documents to its own.
 *
 * A document that is not a use, such as `Card` in `<Card>...</Card>`, keeps its own section.
 */
export function createFootnotes(settings: Settings) {
  const { getSourceInstanceId, getSourceId, getSourceContext, remarkRehypeOptions } = settings;

  /** the definition that a reference goes to */
  const targets = new Map<string, string>();
  /** what a definition looks like */
  const looks = new Map<string, string>();
  /** the imported documents of a document, whose definitions recma brings up */
  const importsOf = new WeakMap<VFile, string[]>();

  const roleOf = (file: VFile) =>
    getSourceInstanceId(file) !== undefined
      ? "use"
      : getSourceId(file) === undefined
        ? "article"
        : "copy";

  const isSource = (specifier: string, file: VFile): boolean => {
    if (Object.hasOwn(settings.sources, specifier)) return true;

    const sourceId = getSourceId(file);
    const base =
      sourceId !== undefined && URL.canParse(sourceId) ? sourceId : String(settings.baseUrl);
    if (!URL.canParse(specifier, base)) return false;

    return Object.hasOwn(settings.sources, new URL(specifier, base).href);
  };

  function rehypeFootnotes() {
    return (tree: Root, file: VFile): undefined => {
      const role = roleOf(file);
      if (role === "copy") return;

      const data = role === "article" ? DATA : `_props.${DATA}`;
      const values = getSourceContext(file);

      if (
        role === "article" &&
        values &&
        (Object.hasOwn(values, DATA) || Object.hasOwn(values, DEFS))
      ) {
        file.fail(
          `The scope can't have "${DATA}" or "${DEFS}", since the footnotes use these names.`,
        );
      }

      const { names: locals, imports } = declarationsOf(tree);
      importsOf.set(
        file,
        [...new Set(imports.values())].filter((specifier) => isSource(specifier, file)),
      );

      // the definitions become functions of this document
      const definitions: [string, Expression][] = [];
      const index = tree.children.findIndex(isSection);

      if (index !== -1) {
        const [section] = tree.children.splice(index, 1) as [Element];
        const list = section.children.find((child) => isElement(child, "ol")) as Element;

        for (const item of list.children) {
          if (!isElement(item, "li")) continue;

          const id = String(item.properties.id);

          if (usesProps(estreesOf(item))) {
            file.fail(
              `The footnote "${id}" uses "props", which a footnote can't see, since it is shown in the "Footnotes" section of the article.`,
            );
          }

          // the backlinks of remark-rehype go; the article draws them
          visit(item, "element", (node, i, parent) => {
            if (parent && i !== undefined && "dataFootnoteBackref" in node.properties) {
              parent.children.splice(i, 1);
              return i;
            }
            return undefined;
          });

          const tail = item.children.findLast(
            (child) => child.type !== "text" || child.value.trim(),
          );
          const paragraph = tail && isElement(tail, "p") ? tail : undefined;
          const last = paragraph?.children.at(-1);
          if (last?.type === "text") last.value = last.value.trimEnd();

          const state = { dynamic: false, values, locals };
          const look = item.children
            .map((child) => contentOf(child, state))
            .join("")
            .replace(/\s+/g, " ")
            .replace(/\s+(?=<\/>)/g, "")
            .trim();
          // a value that is known only at run time can be another one in another document
          looks.set(id, state.dynamic ? `${getSourceId(file) ?? ""}\u0000${look}` : look);

          // the backlinks go at the end of the last paragraph, as remark-rehype puts them
          if (paragraph) paragraph.children.push(textExpression("_b"));
          else item.children.push(flowExpression("_b"));

          const estree = toEstree({ type: "root", children: item.children });
          definitions.push([
            id,
            (estree.body[0] as Statement & { expression: Expression }).expression,
          ]);
        }
      }

      const tags = new Set<string>();
      for (const [, expression] of definitions) mapTags(expression, tags);
      const defaults = [...tags].map((tag) => `${tag}: "${tag}", `).join("");

      const esm = program(
        `export const ${DEFS} = {${definitions
          .map(
            ([id], i) =>
              `${JSON.stringify(id)}: (_c = {}, _b) => { const _t = {${defaults}..._c}; return __definition${i}; }`,
          )
          .join(", ")}};`,
      );
      visitEstree(esm, (node, key, _, ancestors) => {
        const match = node.type === "Identifier" && /^__definition(\d+)$/.exec(node.name);
        if (match && key)
          (ancestors.at(-1) as unknown as Record<string, unknown>)[key] =
            definitions[Number(match[1])][1];
      });
      // after the imports of the document, so that the definitions see them
      tree.children.push({
        type: "mdxjsEsm",
        value: "",
        data: { estree: esm },
      } as MdxjsEsmHast);

      visit(tree, (node: HastNode) => {
        // a reference: its number and target come from the composed tree
        if (isElement(node, "a") && "dataFootnoteRef" in node.properties) {
          const id = String(node.properties.id);
          targets.set(id, String(node.properties.href).slice(1));

          const reference = node as unknown as MdxJsxTextElementHast;
          reference.type = "mdxJsxTextElement";
          reference.name = "a";
          reference.attributes = [
            expressionAttribute("href", `${data}?.refs[${JSON.stringify(id)}]?.href`),
            attribute("id", id),
            attribute("data-footnote-ref", "true"),
            attribute("aria-describedby", LABEL_ID),
          ];
          reference.children = [textExpression(`${data}?.refs[${JSON.stringify(id)}]?.n`)];
          delete (node as Partial<Element>).tagName;
          delete (node as Partial<Element>).properties;
          return;
        }

        // a use of an imported document gets the numbers
        const specifier = isJsx(node) && node.name ? imports.get(node.name) : undefined;
        if (isJsx(node) && specifier !== undefined && isSource(specifier, file)) {
          node.attributes.push(expressionAttribute(DATA, data));
        }
      });

      if (role === "article") tree.children.push(sectionOf(remarkRehypeOptions));
    };
  }

  function rehypeNumberFootnotes() {
    return (tree: Root, file: VFile): undefined => {
      const entries = new Map<string, { id: string; n: number; refs: string[] }>();
      const refs: FootnotesData["refs"] = {};

      visit(tree, (node: HastNode) => {
        if (node.type !== "mdxJsxTextElement" || node.name !== "a") return;

        const id = node.attributes.find(
          (a) => a.type === "mdxJsxAttribute" && a.name === "id",
        )?.value;
        const target = typeof id === "string" ? targets.get(id) : undefined;
        if (typeof id !== "string" || target === undefined) return;

        const look = looks.get(target) ?? target;
        let entry = entries.get(look);
        if (!entry) entries.set(look, (entry = { id: target, n: entries.size + 1, refs: [] }));

        entry.refs.push(id);
        refs[id] = { n: entry.n, href: `#${entry.id}` };
      });

      const items = [...entries.values()].map(({ id, n, refs }): Item => ({
        id,
        n,
        backrefs: backlinksOf(remarkRehypeOptions, n - 1, refs),
      }));

      file.data[DATA] = { refs, items } satisfies FootnotesData;

      // the heading of the section, only for the table of contents
      if (items.length > 0) tree.children.push(labelOf(remarkRehypeOptions));
    };
  }

  function recmaFootnotes() {
    return (tree: Program, file: VFile): undefined => {
      if (roleOf(file) === "copy") return;

      const locals: string[] = [];

      for (const statement of tree.body) {
        if (statement.type !== "VariableDeclaration") continue;

        const [declaration] = statement.declarations;
        if (
          declaration.init?.type !== "AwaitExpression" ||
          declaration.id.type !== "ObjectPattern"
        )
          continue;

        const local = `${DEFS}${locals.length}`;
        const property: AssignmentProperty = {
          type: "Property",
          kind: "init",
          method: false,
          shorthand: false,
          computed: false,
          key: { type: "Identifier", name: DEFS } satisfies Identifier,
          value: { type: "Identifier", name: local } satisfies Identifier,
        } as AssignmentProperty;
        declaration.id.properties.push(property);
        locals.push(local);
      }

      const index = tree.body.findIndex((statement) => statement.type === "ReturnStatement");

      if (locals.length === 0 || index === -1) {
        const specifiers = importsOf.get(file) ?? [];
        if (specifiers.length > 0) {
          file.fail(
            `The footnotes of ${specifiers.map((s) => JSON.stringify(s)).join(", ")} can't reach the article: the compiled code has no \`const {…} = await import(…)\` for it, or no \`return\`. next-mdx-remote-client may have changed how it compiles imports.`,
          );
        }
        return;
      }

      tree.body.splice(
        index,
        0,
        program(`Object.assign(${DEFS}, ${locals.join(", ")});`).body[0],
      );
    };
  }

  return { rehypeFootnotes, rehypeNumberFootnotes, recmaFootnotes };
}

/** the heading of the section, as remark-rehype makes it */
function labelOf(options: Readonly<ToHastOptions> | null | undefined): Element {
  return {
    type: "element",
    tagName: options?.footnoteLabelTagName ?? "h2",
    properties: {
      ...structuredClone(options?.footnoteLabelProperties ?? { className: ["sr-only"] }),
      id: LABEL_ID,
    } as Properties,
    children: [{ type: "text", value: options?.footnoteLabel ?? "Footnotes" }],
  };
}

/** the one "Footnotes" section of the article, drawn only if there are footnotes */
function sectionOf(options: Readonly<ToHastOptions> | null | undefined): MdxFlowExpressionHast {
  const items = flowExpression(
    `<>{${DATA}.items.map((item) => <li key={item.id} id={item.id}>{${DEFS}[item.id]?.(_components, item.backrefs.map(__draw))}</li>)}</>`,
  );

  const section: Element = {
    type: "element",
    tagName: "section",
    properties: { dataFootnotes: true, className: ["footnotes"] },
    children: [
      labelOf(options),
      { type: "text", value: "\n" },
      {
        type: "element",
        tagName: "ol",
        properties: {},
        children: [items as unknown as ElementContent],
      },
      { type: "text", value: "\n" },
    ],
  };

  const jsx = (toEstree(section).body[0] as Statement & { expression: Expression }).expression;

  const code = `${DATA}?.items?.length ? (() => { const __draw = (node, key) => typeof node === "string" ? node : (() => { const Tag = _components[node.t] ?? node.t; return <Tag key={key} {...node.p}>{node.c?.map(__draw)}</Tag>; })(); return __section; })() : null`;
  const estree = program(code);

  visitEstree(estree, (node, key, _, ancestors) => {
    if (node.type === "Identifier" && node.name === "__section" && key)
      (ancestors.at(-1) as unknown as Record<string, unknown>)[key] = jsx;
  });

  return flowExpression(code, estree);
}
