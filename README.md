# @ipikuka/mdx

**A robust Next.js newsletter `Next.js Weekly` is sponsoring me** 💖
[![NextjsWeekly banner](https://raw.githubusercontent.com/ipikuka/next-mdx-remote-client/main/assets/next-js-weekly.png)](https://nextjsweekly.com/)

A warm thanks 🙌 to [@ErfanEbrahimnia](https://github.com/ErfanEbrahimnia), [@avitorio](https://github.com/avitorio), [@recepkyk](https://github.com/recepkyk), and [@LSeaburg](https://github.com/LSeaburg) for the [support](https://github.com/sponsors/ipikuka) 💖

---

[![npm version][badge-npm-version]][url-npm-package]
[![npm downloads][badge-npm-download]][url-npm-package]
[![publish to npm][badge-publish-to-npm]][url-publish-github-actions]
[![code-coverage][badge-codecov]][url-codecov]
[![type-coverage][badge-type-coverage]][url-github-package]
[![typescript][badge-typescript]][url-typescript]
[![license][badge-license]][url-license]

This package is **an opinionated wrapper** of **[next-mdx-remote-client][next-mdx-remote-client]**. It ships `next-mdx-remote-client` as a dependency, so you don't need to install it separately.

## When should I use this?

**`@ipikuka/mdx`** is battery-included and plug-and-play. You don't need to add any remark, rehype or recma plugins, because I included them already according to my expertise. You can still add your own plugins, they run after mine. If you think a plugin is missing, let me know by opening an issue.

The **plugins** and the **handlers** used in **`@ipikuka/mdx`** come from [**`@ipikuka/plugins`**](https://github.com/ipikuka/plugins/), which provides **`remarkPlugins`**, **`rehypePlugins`**, **`recmaPlugins`** and **`remarkRehypeOptions.handlers`**.

Thanks to **`@ipikuka/plugins`**, markdown/MDX content will support:
+ **bold texts**, **italic texts**, **strikethrough texts**, **links**, **autolinks**,
+ **marked texts** in colors, **inserted texts**, **subscripts**, **superscripts**,
+ **smart quotes and dashes**, **guillemets**, **symbols** such as ©, ™, ≤, × and ±,
+ **emojis** such as `:rocket:`, **emoticons** such as `:)`,
+ **abbreviations**,
+ **centered paragraphs**, **aligned paragraphs**, **paragraphs with a class**,
+ **headings**, **custom heading IDs**, **autolink for headings**,
+ **table of contents (TOC)**,
+ **lists**, **task lists**, **blockquotes**, **horizontal rules**, **tables**, **definition lists**,
+ **footnotes**, **inline footnotes**,
+ **containers**, **admonitions**, **callouts**, **details**,
+ **highlighted and numbered code fences**, **diff code fences**, **code titles**,
+ **enhanced markdown image syntax**, **figures with captions**, **videos and audio**, **image sizes and attributes**,
+ **values in links, images and inline code**, in MDX,
+ **removed dangerous expressions** such as `{process.env.KEY}`, in MDX.

To see what you can write in markdown and MDX, and what you get on the page for each syntax, see [**What you can write**](https://github.com/ipikuka/plugins/#what-you-can-write) in **`@ipikuka/plugins`**.

## Installation

This package is suitable for ESM module only. In Node.js (^22.18.0 || >=24.11.0), install with npm:

```bash
npm install @ipikuka/mdx
```

or

```bash
yarn add @ipikuka/mdx
```

> [!NOTE]
> The version 2 is in beta, since it uses the beta of `next-mdx-remote-client` for the [imported documents](#imported-documents). Install it with `npm install @ipikuka/mdx@beta`.

## Usage

This package is peer dependent on `react` and `react-dom`, so it is assumed that you have already installed them. The `next-mdx-remote-client` comes with `@ipikuka/mdx` as a dependency.

### Example with `Next.js` pages router

**`@ipikuka/mdx`** provides a **`serialize`** function. The `serialize` function is an opinionated wrapper of the `serialize` function of the **`next-mdx-remote-client`** which is a set of light utilities allowing MDX to be loaded within `getStaticProps` or `getServerSideProps` and hydrated correctly on the client.

**`@ipikuka/mdx`** provides also **`hydrate`** function and **`MDXClient`** component for "pages" router.

See for more details about [**`next-mdx-remote-client`**](https://github.com/ipikuka/next-mdx-remote-client?tab=readme-ov-file#the-part-associated-with-nextjs-pages-router).

```js
import { serialize } from "@ipikuka/mdx/serialize";
import { MDXClient } from "@ipikuka/mdx";

import ErrorComponent from "../components/ErrorComponent";
import { TableOfComponent, Test } from "../mdxComponents";

const components = {
  TableOfComponent,
  Test,
  wrapper: ({ children }) => <div className="mdx-wrapper">{children}</div>,
};

export default function Page({ mdxSource }) {
  if ("error" in mdxSource) {
    return <ErrorComponent error={mdxSource.error} />;
  }

  return <MDXClient {...mdxSource} components={components} />;
}

export async function getStaticProps() {
  const source = `---
title: My Article
---
<TableOfComponent toc={toc} />

Some **bold** and ==marked== text in MDX.

~|> Centered paragraph (thanks to remark-flexible-paragraphs)

With a component <Test />

::: tip The Title of The Container
The content of the tip (thanks to remark-flexible-containers)
:::
`;

  const mdxSource = await serialize({
    source,
    options: { parseFrontmatter: true },
  });

  return { props: { mdxSource } };
}
```

### Example with `Next.js` app router

The **`@ipikuka/mdx`** provides **`evaluate`** function and **`MDXRemote`** component for "app" router.

See for more details about [**`next-mdx-remote-client`**](https://github.com/ipikuka/next-mdx-remote-client?tab=readme-ov-file#the-part-associated-with-nextjs-app-router).

```js
import { Suspense } from "react";
import { MDXRemote } from "@ipikuka/mdx/rsc";

import { ErrorComponent, LoadingComponent } from "../components";
import { TableOfComponent, Test } from "../mdxComponents";

const components = {
  TableOfComponent,
  Test,
  wrapper: ({ children }) => <div className="mdx-wrapper">{children}</div>,
};

export default async function Page() {
  const source = `---
title: My Article
---
<TableOfComponent toc={toc} />

Some **bold** and ==marked== text in MDX.

~|> Centered paragraph (thanks to remark-flexible-paragraphs)

With a component <Test />

::: tip The Title of The Container
The content of the tip (thanks to remark-flexible-containers)
:::
`;

  return (
    <Suspense fallback={<LoadingComponent />}>
      <MDXRemote
        source={source}
        options={{ parseFrontmatter: true }}
        components={components}
        onError={ErrorComponent}
      />
    </Suspense>
  );
}
```

## What the wrapper does

Beside the plugins, **`serialize`** and **`evaluate`** of **`@ipikuka/mdx`** do these for you:

- **The table of contents** of the document is in the `scope` as `toc`, so you can use `{toc}` in MDX, and it is in the result as `scope.toc`. The type of an item is exported as `TocItem`. Headings of depth 1 are not in it.
- **A heading with a value**, such as `## {frontmatter.title}` or `## What is new in {version}`, gets an ID and an entry in the table of contents with the value, not with an empty text. The values come from the `export const` of the same document, such as `export const name = "ipikuka"` for `## Welcome to {name} blog`, then from the frontmatter and the `scope`. In an imported document, a heading gets the values of its own document. A value that can't be known before the page runs, such as `export const name = getName()`, is not used; the expression is kept as it is written, so `## Hi {name}` gets the ID `hi-name` and the text `Hi {name}` in the table of contents, also if the `scope` has the same name. If the same name is in the `scope` and in an `export const` of an imported document, the imported document uses its own value. If it is in an `export const` of the article itself, JavaScript throws `Identifier 'name' has already been declared`, and the message adds `"name" is also in "scope". Rename one of them.`: with `evaluate` at once, and with `serialize` while the page renders.
- **Your plugins** in `mdxOptions.remarkPlugins`, `rehypePlugins` and `recmaPlugins` run **after** the plugins of `@ipikuka/plugins`. They don't replace them.
- **Your handlers** in `mdxOptions.remarkRehypeOptions.handlers` are merged with the handlers of `@ipikuka/plugins`. For the same node type, yours win.
- **The format** `"md"` uses the plugins for markdown. Any other format, also no format, uses the plugins for MDX.

### Find the plugin that throws

If the MDX can't be compiled, the result has an `error`. Its `message` tells what went wrong, and `error.cause` is the original error. If a plugin threw it, `error.cause.stack` shows the file and the line of that plugin, also for the plugins of `@ipikuka/plugins`:

```js
if (error) console.error(error.cause?.stack);
```

In the pages router, `error.cause` is a plain object, not an `Error`, because `serialize` returns a result that can be sent to the page. Its `stack` shows the file paths of your server, so don't pass `error.cause` to the browser in production. See [Find the plugin that throws](https://github.com/ipikuka/next-mdx-remote-client/blob/experimental/README.md#find-the-plugin-that-throws) in **`next-mdx-remote-client`**.

## Imported documents

**`next-mdx-remote-client`** can compose an article with the MDX documents that it imports, with the option `sources`. See its [source composition guide](https://github.com/ipikuka/next-mdx-remote-client/blob/experimental/docs/source-composition.md).

**`@ipikuka/mdx`** prepares the plugins for it, you don't need to wrap any plugin:

- With **`sources`**, the table of contents has the headings of the imported documents too.
- **An imported document reads its props as `props`**, as in `@mdx-js/mdx`: `<Note color="red" />` in the article is `{props.color}` in `note.mdx`, and `{props.children}` are the children of the tag. So `props` can't be a key of the `scope`; the props of the document hide it.
- With **`sources`**, the default of **`sourcesCompilation`** is **`"compile-per-occurrence"`** in `@ipikuka/mdx` (in `next-mdx-remote-client`, it is `"compile-once"`). Each use of an imported document is compiled on its own and gets its own heading IDs. If an article uses `<Note />` twice, the heading `## Usage` of `note.mdx` gets the IDs `note-usage` and `note-1-usage`, and the table of contents links to both. See [IDs and links in an imported document](#ids-and-links-in-an-imported-document). See the [source instance composition guide](https://github.com/ipikuka/next-mdx-remote-client/blob/experimental/docs/source-instance-composition.md).
- If you give **`sourcesCompilation: "compile-once"`**, each imported document is compiled once and all its uses are the same, also their heading IDs. It is faster, and the page of the `pages` router is smaller.
- With **`format: "detect"`**, a document of `sources` whose key ends with `.md` is Markdown, such as `"https://example.com/note.md"`, and the others are MDX. Its headings get the name of the use, and its footnotes are in the one "Footnotes" section, as in MDX. With `"mdx"` or without `format`, all documents of `sources` are MDX, also `note.md`. With `"md"`, the article itself is Markdown and can't import a document.
- If an import is not found in **`sources`** or **`modules`**, for example because of a wrong path or `baseUrl`, Node.js tries to load it itself. Give **`debug: { nativeImports: true }`** to print each such import to the console of the server while you develop. See [`debug`](https://github.com/ipikuka/next-mdx-remote-client/blob/experimental/README.md#debug) in **`next-mdx-remote-client`**.

```js
import { MDXRemote } from "@ipikuka/mdx/rsc";

const source = `import Note from "./note.mdx";

# My article

<Note />

<Note />
`;

export default async function Page() {
  return (
    <MDXRemote
      source={source}
      options={{
        sources: { "https://example.com/note.mdx": "## Usage" },
        mdxOptions: { baseUrl: "https://example.com/article.mdx" },
      }}
    />
  );
}
```

> [!WARNING]
> **The heading IDs of an imported document can change when you edit the article.** The names of the uses are given in order: `note`, `note-1`, `note-2`. If you add a `<Note />` at the top, it becomes `note`, and the old `note` becomes `note-1`. The table of contents stays correct, but a link that someone saved may now go to another heading. The IDs that you write in an imported document, such as `{#custom}`, get the name too, so they change the same way. If links from outside must keep working, use `sourcesCompilation: "compile-once"`.

> [!NOTE]
> **Only a simple tag that stands alone is a use with its own IDs**, such as `<Note />`, `<Note color="red" />` or `<Note>content</Note>` on its own line, in a list item or in a container. A tag in a line of text (`Some text <Note /> more text`) or a tag in an expression (`{items.map((item) => <Note key={item} />)}`) still renders, but it shares the compiled document of a use, as with `"compile-once"`.

### What an imported document is for

An imported document is a small part that many articles can share, such as a note at the top, an author box or a "Read more" block at the end. It is not a second article. `@ipikuka/mdx` makes these work in it:

- **Markdown**, with **components** such as `<Badge>` and the values of its **frontmatter**, **`export const`** and the **scope**.
- **Headings**, which are in the table of contents and get the name of the use in their IDs.
- **Links** to its own headings, which go to the headings of the same use.
- **Footnotes**, which are in the one "Footnotes" section of the article, also when their definitions are MDX.

Use it as a simple tag that stands alone, such as `<Note />`, `<Note color="red" />`, or `<Card>…</Card>` with children, which `card.mdx` shows where it has `{props.children}`. Other ways, such as a tag in a line of text or in an expression, or a document passed as a value (`<Card components={{ Avatar }} />`), still render, but their IDs, links and footnotes are not always right.

### IDs and links in an imported document

With `"compile-per-occurrence"`, the name of the use is put in front of the IDs of the headings in an imported document, and the links in it go to the headings of the same use. If an article uses `<Note />` twice, and `note.mdx` is:

```mdx
## Usage

## Other {#custom}

[to usage](#usage) [to custom](#custom) [to the end](#the-end)
```

| In `note.mdx` | First `<Note />` | Second `<Note />` |
| --- | --- | --- |
| `## Usage` | `note-usage` | `note-1-usage` |
| `## Other {#custom}` | `note-custom` | `note-1-custom` |
| `[to usage](#usage)` | `#note-usage` | `#note-1-usage` |
| `[to custom](#custom)` | `#note-custom` | `#note-1-custom` |
| `[to the end](#the-end)`, a heading of the article | `#the-end` | `#the-end` |

The footnotes of each use get the name too:

| In `note.mdx` | First `<Note />` | Second `<Note />` | The article |
| --- | --- | --- | --- |
| a footnote `[^1]` | `note-user-content-fn-1` | `note-1-user-content-fn-1` | `user-content-fn-1` |
| its reference | `note-user-content-fnref-1` | `note-1-user-content-fnref-1` | `user-content-fnref-1` |

Only the IDs that `remark-rehype` creates for the footnotes get the name, not the IDs written in a footnote.

### One "Footnotes" section

With `"compile-per-occurrence"`, the footnotes of all documents are in one "Footnotes" section at the end of the article, numbered in reading order, with the heading `footnote-label`. The table of contents has this one heading.

```mdx
import Note from "./note.mdx";

Main text[^1].

<Note />

<Note />

[^1]: Shared definition.
```

If `note.mdx` is `Note text[^s] and[^2].` with `[^s]: Shared definition.` and `[^2]: Note two.`, the page has:

```
Main text¹  Note text¹ and²  Note text¹ and²

Footnotes
1. Shared definition. ↩ ↩² ↩³
2. Note two. ↩ ↩²
```

- **Definitions that look the same are one entry**, in all documents and with any label. Case, quotes, dashes, markup and link targets count; IDs, `*a*` or `_a_`, line breaks and spaces don't. The entry keeps the ID of the first definition, here `user-content-fn-1`, and has a backlink for each reference.
- **A definition is MDX**, as in its own document: components such as `<Badge>`, the imports and `export const` of its document, and the scope. A value that is known only at run time, such as `{today}` with `export const today = new Date().getFullYear()`, is fine; such a definition is one entry only with the same definition of the same document.
- **A definition can't use `props`**, such as `{props.name}`, since the section is not in the use. It is an error.
- The options `footnoteLabel`, `footnoteLabelTagName`, `footnoteLabelProperties`, `footnoteBackLabel` and `footnoteBackContent` of `remarkRehypeOptions` are kept.
- The numbers are in the scope of the result as `__footnotes`, next to `toc`. The names `__footnotes` and `__footnoteDefs` can't be in your scope.

With `"compile-once"`, without `sources` or with the format `md`, each document keeps its own section, as `remark-gfm` makes it, and the scope has no `__footnotes`.

A heading of the article itself doesn't get a name. With `"compile-once"`, nothing changes.

A tag with children is a use too. Its children belong to the document that has the tag, not to `card.mdx`:

```mdx
import Card from "./card.mdx";
import Avatar from "./avatar.mdx";

<Card>
  <Avatar />
</Card>

<Card />
```

| In this example | The ID |
| --- | --- |
| `## Card` in `card.mdx`, in `<Card>…</Card>` | `card-card` |
| `## Avatar` in `avatar.mdx`, the child | `avatar-avatar` |
| `## Card` in `card.mdx`, in `<Card />` | `card-1-card` |

The table of contents has them in this order, since the children take the place of `{props.children}`. Write `{props.children}` alone in the braces: with `{props.open && props.children}`, the children can appear on the page, but their headings are not in the table of contents.

These are not separated yet:

- **The links and IDs written as JSX**, such as `<a href="#usage">` or `<div id="usage">`, and the IDs of the elements that are not headings.
- **The IDs that your own rehype plugins create**, since they run after the plugins of `@ipikuka/mdx`.

`@ipikuka/mdx` doesn't check that all IDs on the page are unique. For example, a heading `## Note usage` in the article gets the ID `note-usage`, the same as the first use of `## Usage` in `note.mdx`.

The options `modules` (in `evaluate`, `MDXRemote`, `hydrate` and `MDXClient`) and `enableModuleResolution` (in `serialize`) of `next-mdx-remote-client` are passed as they are. See its [module resolution guide](https://github.com/ipikuka/next-mdx-remote-client/blob/experimental/docs/module-resolution.md).

## Exports

**`@ipikuka/mdx`** exports only the basic functions and components, opinionated:

| Entry | Exports |
| --- | --- |
| `@ipikuka/mdx` or `@ipikuka/mdx/csr` | `MDXClient`, `MDXClientLazy`, `hydrate`, `hydrateLazy`, `MDXProvider` |
| `@ipikuka/mdx/serialize` | `serialize` |
| `@ipikuka/mdx/rsc` | `MDXRemote`, `evaluate` |
| `@ipikuka/mdx/utils` | `getFrontmatter` |

If you need something else of `next-mdx-remote-client`, use `next-mdx-remote-client` directly.

## Options

**`@ipikuka/mdx`** has the same options as **`next-mdx-remote-client`**. See **[next-mdx-remote-client][next-mdx-remote-client]**.

## Types

**`@ipikuka/mdx`** is fully typed with [TypeScript][url-typescript]. It exports the types of the options and the results of `next-mdx-remote-client` for its own exports, and `TocItem`.

## Compatibility

It is a **`Nextjs`** compatible package.

## Security

This package has the same security concerns with **[next-mdx-remote-client][next-mdx-remote-client]**.

## My Plugins

I like to contribute the Unified / Remark / MDX ecosystem, so I recommend you to have a look my plugins.

### Support My Work ([become a sponsor](https://github.com/sponsors/ipikuka) 🚀)

If you find **`@ipikuka/plugins`** or any of my projects is useful and helpful, please consider supporting my work. Your sponsorship means a lot to me and keeps these projects alive and updated! 💖

My sponsors are going to be featured at the very top of the page and proudly displayed on my [Sponsor Wall](https://github.com/sponsors/ipikuka).

Thank you for supporting open source! 🙌

### My Remark Plugins

- [`remark-flexible-code-titles`](https://www.npmjs.com/package/remark-flexible-code-titles)
  – Remark plugin to add titles or/and containers for the code blocks with customizable properties
- [`remark-flexible-containers`](https://www.npmjs.com/package/remark-flexible-containers)
  – Remark plugin to add custom containers with customizable properties in markdown
- [`remark-flexible-paragraphs`](https://www.npmjs.com/package/remark-flexible-paragraphs)
  – Remark plugin to add custom paragraphs with customizable properties in markdown
- [`remark-flexible-markers`](https://www.npmjs.com/package/remark-flexible-markers)
  – Remark plugin to add custom `mark` element with customizable properties in markdown
- [`remark-flexible-toc`](https://www.npmjs.com/package/remark-flexible-toc)
  – Remark plugin to expose the table of contents via `vfile.data` or via an option reference
- [`remark-ins`](https://www.npmjs.com/package/remark-ins)
  – Remark plugin to add `ins` element in markdown
- [`remark-underline-u`](https://www.npmjs.com/package/remark-underline-u)
  – Remark plugin to add `u` element in markdown
- [`remark-guillemets`](https://www.npmjs.com/package/remark-guillemets)
  – Remark plugin to turn paired `<<` `>>` into guillemets `«` `»` with a customizable inner space, the same way in markdown and MDX
- [`remark-mdx-tolerant`](https://www.npmjs.com/package/remark-mdx-tolerant)
  – Remark plugin to tolerate the `<` sequences that can never be JSX (`<<`, `<=`, `<-`, `<3`), the unclosed `<br>` and `<hr>`, and optionally the custom id `{#id}` in MDX, instead of throwing an error
- [`remark-mdx-remove-esm`](https://www.npmjs.com/package/remark-mdx-remove-esm)
  – Remark plugin to remove import and/or export statements (mdxjsEsm)
- [`remark-mdx-remove-expressions`](https://www.npmjs.com/package/remark-mdx-remove-expressions)
  – Remark plugin to remove MDX expressions within curlybraces {} in MDX content

### My Rehype Plugins

- [`rehype-pre-language`](https://www.npmjs.com/package/rehype-pre-language)
  – Rehype plugin to add language information as a property to `pre` element
- [`rehype-code-meta`](https://www.npmjs.com/package/rehype-code-meta)
  – Rehype plugin to copy `code.data.meta` to `code.properties.metastring`
- [`rehype-highlight-code-lines`](https://www.npmjs.com/package/rehype-highlight-code-lines)
  – Rehype plugin to add line numbers to code blocks and allow highlighting of desired code lines
- [`rehype-image-toolkit`](https://www.npmjs.com/package/rehype-image-toolkit)
  – Rehype plugin to enhance Markdown image syntax `![]()` and Markdown/MDX media elements (`<img>`, `<audio>`, `<video>`) by auto-linking bracketed or parenthesized image URLs, wrapping them in `<figure>` with optional captions, unwrapping images/videos/audio from paragraph, parsing directives in title for styling and adding attributes, and dynamically converting images into `<video>` or `<audio>` elements based on file extension.
- [`rehype-flexible-slug`](https://www.npmjs.com/package/rehype-flexible-slug)
  – Rehype plugin to add IDs to headings with customizable prefixes
- [`rehype-flexible-toc`](https://www.npmjs.com/package/rehype-flexible-toc)
  – Rehype plugin to expose the table of contents via `vfile.data` or via an option reference

### My Recma Plugins

- [`recma-mdx-escape-missing-components`](https://www.npmjs.com/package/recma-mdx-escape-missing-components)
  – Recma plugin to set the default value `() => null` for the Components in MDX in case of missing or not provided so as not to throw an error
- [`recma-mdx-html-override`](https://www.npmjs.com/package/recma-mdx-html-override)
  – Recma plugin to allow selected raw HTML elements to be overridden via MDX components.
- [`recma-mdx-interpolate`](https://www.npmjs.com/package/recma-mdx-interpolate)
  – Recma plugin to enable interpolation of identifiers wrapped in curly braces within the `alt`, `src`, `href`, and `title` attributes of markdown link and image syntax in MDX.
- [`recma-mdx-change-props`](https://www.npmjs.com/package/recma-mdx-change-props)
  – Recma plugin to change the `props` parameter into the `_props` in the `function _createMdxContent(props) {/* */}` in the compiled source in order to be able to use `{props.foo}` like expressions. It is useful for the `next-mdx-remote` or `next-mdx-remote-client` users in `nextjs` applications.
- [`recma-mdx-change-imports`](https://www.npmjs.com/package/recma-mdx-change-imports)
  – Recma plugin to convert import declarations for assets and media with relative links into variable declarations with string URLs, enabling direct asset URL resolution in compiled MDX.
- [`recma-mdx-import-media`](https://www.npmjs.com/package/recma-mdx-import-media)
  – Recma plugin to turn media relative paths into import declarations for both markdown and html syntax in MDX.
- [`recma-mdx-import-react`](https://www.npmjs.com/package/recma-mdx-import-react)
  – Recma plugin to ensure getting `React` instance from the arguments and to make the runtime props `{React, jsx, jsxs, jsxDEV, Fragment}` is available in the dynamically imported components in the compiled source of MDX.
- [`recma-mdx-share-react`](https://www.npmjs.com/package/recma-mdx-share-react)
  – Recma plugin to share the React instance of the page with the components that MDX imports, so that they can use hooks and JSX.

### My Utilities and Unified Plugins

I also build low-level utilities and plugins for the Unified ecosystem that can be used across Remark, Rehype, Recma, and other unist-based abstract syntax trees (ASTs).

- [`unified-log-tree`](https://www.npmjs.com/package/unified-log-tree)
  – Unified plugin to log abstract syntax trees (ASTs) for debugging without mutating.
- [`unified-ast-transform`](https://www.npmjs.com/package/unified-ast-transform)
  – Utility to transform syntax trees with Unified-compatible transformers, without a processor.
- [`unified-mdx-expression-values`](https://www.npmjs.com/package/unified-mdx-expression-values)
  – Unified plugin wrapper to show the values of MDX expressions to the remark or rehype plugin it wraps, and to restore the expressions afterwards.
- [`unist-util-find-between`](https://www.npmjs.com/package/unist-util-find-between)
  – Unist utility to find the nodes between two nodes.
- [`hast-util-compose`](https://www.npmjs.com/package/hast-util-compose)
  – Hast utility to compose multiple independent trees into a single mutable tree without mutating the original trees.
- [`mdast-util-compose`](https://www.npmjs.com/package/mdast-util-compose)
  – Mdast utility to compose multiple independent trees into a single mutable tree without mutating the original trees.
- [`mdast-util-mdx-tolerant`](https://www.npmjs.com/package/mdast-util-mdx-tolerant)
  – Mdast utility to turn the tolerated MDX tokens into text and JSX element nodes, for `micromark-extension-mdx-tolerant`.
- [`micromark-extension-mdx-tolerant`](https://www.npmjs.com/package/micromark-extension-mdx-tolerant)
  – Micromark extension to parse the `<` sequences that can never be JSX (`<<`, `<=`, `<-`, `<3`) as text, the unclosed `<br>` and `<hr>` as JSX elements, and optionally the custom id `{#id}` as text in MDX.

## License

[MIT License](./LICENSE) © ipikuka

[unifiednpm]: https://www.npmjs.com/search?q=keywords:unified
[mdx-jsnpm]: https://www.npmjs.com/package/@mdx-js/mdx
[next-mdx-remote-client]: https://github.com/ipikuka/next-mdx-remote-client
[ipikukapluginsnpm]: https://www.npmjs.com/package/@ipikuka/plugins
[markdownnpm]: https://www.npmjs.com/search?q=keywords:markdown
[mdxnpm]: https://www.npmjs.com/search?q=keywords:mdx

[badge-npm-version]: https://img.shields.io/npm/v/@ipikuka/mdx
[badge-npm-download]:https://img.shields.io/npm/dt/@ipikuka/mdx

[url-npm-package]: https://www.npmjs.com/package/@ipikuka/mdx
[url-github-package]: https://github.com/ipikuka/mdx

[badge-license]: https://img.shields.io/github/license/ipikuka/mdx
[url-license]: https://github.com/ipikuka/mdx/blob/main/LICENSE

[badge-publish-to-npm]: https://github.com/ipikuka/mdx/actions/workflows/publish.yml/badge.svg
[url-publish-github-actions]: https://github.com/ipikuka/mdx/actions/workflows/publish.yml

[badge-typescript]: https://img.shields.io/npm/types/@ipikuka/mdx
[url-typescript]: https://www.typescriptlang.org

[badge-codecov]: https://codecov.io/gh/ipikuka/mdx/graph/badge.svg?token=PM2ZLJTBMN
[url-codecov]: https://codecov.io/gh/ipikuka/mdx

[badge-type-coverage]: https://img.shields.io/badge/dynamic/json.svg?label=type-coverage&prefix=%E2%89%A5&suffix=%&query=$.typeCoverage.atLeast&uri=https%3A%2F%2Fraw.githubusercontent.com%2Fipikuka%2Fmdx%2Fmain%2Fpackage.json
