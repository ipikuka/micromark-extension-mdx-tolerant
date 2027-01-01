# micromark-extension-mdx-tolerant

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

**`micromark-extension-mdx-tolerant`** is a [micromark][micromark] extension to parse, in [MDX][mdx], the `<` sequences that can never be JSX as text, the unclosed `<br>` and `<hr>` as JSX elements, and optionally the custom id `{#id}` as text, instead of throwing an error.

## When should I use this?

In MDX, every `<` starts JSX. So `a << b`, `a <= b`, `a<-b` or `I <3 you` throw an error, and an unclosed `<br>` or `<hr>`, which is fine in markdown, is an open tag without its closing tag. Every `{` starts an expression, so the custom id in `## Usage {#custom}` throws an error too; that one is tolerated with the option [`tolerateCustomIdInBraces`](#options).

You may need to use **`micromark-extension-mdx-tolerant`** when the MDX content is written by people who write markdown, not JSX, and you want these to work as they do in markdown.

This package is the syntax extension only. It is used with [`mdast-util-mdx-tolerant`][mdast-util-mdx-tolerant], which turns its tokens into nodes. If you use remark or `@mdx-js/mdx`, use [`remark-mdx-tolerant`][remark-mdx-tolerant] instead, which includes both.

## Install

This package is [ESM only][esm].
In Node.js (version 20+), install with [npm][]:

```sh
npm install micromark-extension-mdx-tolerant
```

In Deno with [`esm.sh`][esmsh]:

```js
import {mdxTolerant} from 'https://esm.sh/micromark-extension-mdx-tolerant'
```

In browsers with [`esm.sh`][esmsh]:

```html
<script type="module">
  import {mdxTolerant} from 'https://esm.sh/micromark-extension-mdx-tolerant?bundle'
</script>
```

## Use

```js
import {fromMarkdown} from 'mdast-util-from-markdown'
import {mdxFromMarkdown} from 'mdast-util-mdx'
import {mdxjs} from 'micromark-extension-mdxjs'
import {mdxTolerant} from 'micromark-extension-mdx-tolerant'
import {mdxTolerantFromMarkdown} from 'mdast-util-mdx-tolerant'

const tree = fromMarkdown('a << b, c <= d<br>e\n\n<hr>', {
  extensions: [mdxjs(), mdxTolerant()],
  mdastExtensions: [mdxFromMarkdown(), mdxTolerantFromMarkdown()]
})
```

Yields (positions removed):

```js
{
  type: 'root',
  children: [
    {
      type: 'paragraph',
      children: [
        {type: 'text', value: 'a << b, c <= d'},
        {type: 'mdxJsxTextElement', name: 'br', attributes: [], children: []},
        {type: 'text', value: 'e'}
      ]
    },
    {type: 'mdxJsxFlowElement', name: 'hr', attributes: [], children: []}
  ]
}
```

Without **`micromark-extension-mdx-tolerant`**, the same input throws an error at `<<`: *Unexpected character `<` (U+003C) before name*.

## API

This package exports the identifier [**`mdxTolerant`**][api-mdxTolerant]. There is no default export.

### `mdxTolerant`

**`mdxTolerant(options?)`**

Creates an extension for `micromark` to tolerate, in MDX, the `<` sequences that can never be JSX, the unclosed lowercase `<br>` and `<hr>`, and optionally the custom id `{#id}`.

Use it **after** the MDX extension ([`micromark-extension-mdxjs`][micromark-extension-mdxjs] or [`micromark-extension-mdx-jsx`][micromark-extension-mdx-jsx]), as `@mdx-js/mdx` does with the remark plugins after `remark-mdx`.

###### Parameters

- `options` ([`Options`](#options), optional)

###### Returns

Extension for `micromark` that can be passed in `extensions` ([`Extension`][micromark-extension]).

### `Options`

- `tolerateCustomIdInBraces` (`boolean`, default: `false`) — keep a custom id, `{#id}`, as text instead of throwing an error.

```js
mdxTolerant({tolerateCustomIdInBraces: true})
```

## Syntax

The extension handles exactly three groups of input, and nothing else.

**1. Literal `<` sequences**, kept as text:

| Input | Example | Result |
| --- | --- | --- |
| `<<` (or longer) | `a << b` | text `a << b` |
| `<=` | `a <= b` | text `a <= b` |
| `<-` | `a<-b` | text `a<-b` |
| `<` + digit | `I <3 you` | text `I <3 you` |

Only the `<` run is in the token, what follows is parsed as usual. A line starting with such a sequence is a paragraph, and it does not interrupt the paragraph before it, so `x\n<< y` is one paragraph.

**2. Unclosed, lowercase void tags**, `<br>` and `<hr>`, read as if they were self-closing:

| Input | Same as |
| --- | --- |
| `<br>`, `<br >` | `<br />` |
| `<hr>`, `<hr >` | `<hr />` |
| `a<br>b` | `a<br />b` |
| `a <br> <hr> b` | `a <br /> <hr /> b` |
| `<br> <hr>` | `<br /> <hr />` |
| `<br> <Comp />`, `<br> {1}` | `<br /> <Comp />`, `<br /> {1}` |

Spaces or tabs are allowed between the name and `>`, nothing else. The result is exactly what MDX makes for `<br />` and `<hr />`, so the next plugins and the components can not tell them apart. A line of tags is read as MDX reads it too: like `<br /> <hr />`, the line `<br> <hr>` ends the paragraph before it, and with text on it, `<br> text`, it is a paragraph.

One case is left to MDX: a line that has only JSX tags on it, like `<Comp /> <br>`. MDX reads all of its tags, so `<br>` there is an open tag without its closing tag. Write `<br />` in such a line, or put `<br>` on its own line. With any text on the line, it is a paragraph and `<br>` is fine:

| Input | Result |
| --- | --- |
| `<Comp /> <br>` | error, only tags on the line |
| `<Comp /> <br> text` | a paragraph, fine |
| `<b>bold</b> <br>` | a paragraph, fine (`bold` is text) |
| `<Comp />` and `<br>` on the next line | fine |

**3. A custom id**, `{#id}`, kept as text, only with the option `tolerateCustomIdInBraces`:

| Input | Result |
| --- | --- |
| `## Usage {#custom}` | a heading with the text `Usage {#custom}` |
| `text {#custom}` | a paragraph with the text `text {#custom}` |

A `#` can not start an expression in JavaScript, so `{#id}` is always an error in MDX. The id has no spaces and no braces, and does not start with `!`. Making it the id of the heading is not done here, it is a matter of plugins like [`remark-custom-header-id`][remark-custom-header-id].

### Left to MDX

These are left to MDX on purpose, it either handles them or reports a clear error:

*   self-closing forms, `<br/>`, `<br />`, `<hr />`: valid JSX already, and MDX makes the same element of them;
*   any uppercase letter, `<BR>`, `<Br />`, `<HR>`: in MDX a capitalized name is a component reference, so `<Br />` must reach the user's component; an unclosed `<BR>` stays an error, as in any MDX;
*   a void tag with its closing tag right after it, `<br></br>`, `<hr> </hr>`: valid JSX;
*   attributes, `<br class="x">`, and a tag split over lines, `<br\n>`;
*   an unclosed tag that could be real JSX, `a <b`: stays an error;
*   `<` + space, `a < b`: MDX already parses it as text;
*   `{#id}` at the start of a line, where MDX reads a block expression, and `{#a b}` or `{#}`: stay errors, as any `{#id}` without the option.

Code (fenced and inline), other expressions `{…}`, ESM and blockquote markers are other constructs, so the extension never runs inside them.

## Tokens

The extension creates these tokens, registered in the `TokenTypeMap` of `micromark-util-types`:

*   `mdxTolerantLiteral`
    — the `<` run of a literal sequence, `<<`, or `<` of `<=`, `<-` and `<` + digit; or a custom id, `{#id}`, with its braces
*   `mdxTolerantVoidText`
    — a `<br>` or `<hr>` in a paragraph
*   `mdxTolerantVoidFlow`
    — a `<br>` or `<hr>` in a line of tags, as MDX reads a line of JSX; the spaces between the tags are `whitespace` tokens

[`mdast-util-mdx-tolerant`][mdast-util-mdx-tolerant] turns `mdxTolerantVoidText` into an `mdxJsxTextElement` and `mdxTolerantVoidFlow` into an `mdxJsxFlowElement`, the nodes MDX makes for `<br />` and `<hr />`.

## Notes

The extension changes how micromark reads `<` at the start of a line in MDX: the flow construct of `micromark-extension-mdx-jsx` (`mdxJsxFlowTag`) is disabled by name and wrapped. The wrapper declines for the first two groups above, and runs the original construct otherwise, unchanged. A line that starts with `<br>` or `<hr>` is read by the extension itself, in the same way as the original construct reads a line: tags, spaces and expressions up to the end of the line, and real JSX in it is given to the original construct.

Without the MDX extension, in plain markdown, the extension does nothing: markdown parses `<` as usual, `<br>` and `<hr>` stay HTML, and `{#id}` is text already.

The typography, like `«` for `<<` or `≤` for `<=`, is not done here. It is a matter of plugins working on text nodes.

## Types

This package is fully typed with TypeScript (using JSDoc). It exports the types `Options` and `MdxTolerantTokenType` and registers its token types in the `TokenTypeMap` of `micromark-util-types`. The package has no JavaScript runtime dependencies.

## Compatibility

This package is ESM-only and works with `micromark` version 4+, `micromark-extension-mdxjs` version 3+ and `micromark-extension-mdx-jsx` version 3+. No Node.js built-in modules are used in the implementation.

## My Plugins

I like to contribute the Unified / Remark / MDX ecosystem, so I recommend you to have a look my plugins.

### Support My Work ([become a sponsor](https://github.com/sponsors/ipikuka) 🚀)

If you find **`micromark-extension-mdx-tolerant`** or any of my projects is useful and helpful, please consider supporting my work. Your sponsorship means a lot to me and keeps these projects alive and updated! 💖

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

<!-- Definitions -->

[npm]: https://docs.npmjs.com/cli/install
[esm]: https://gist.github.com/sindresorhus/a39789f98801d908bbc7ff3ecc99d99c
[esmsh]: https://esm.sh
[micromark]: https://github.com/micromark/micromark
[micromark-extension]: https://github.com/micromark/micromark#syntaxextension
[micromark-extension-mdxjs]: https://github.com/micromark/micromark-extension-mdxjs
[micromark-extension-mdx-jsx]: https://github.com/micromark/micromark-extension-mdx-jsx
[mdx]: https://mdxjs.com
[mdast-util-mdx-tolerant]: https://www.npmjs.com/package/mdast-util-mdx-tolerant
[remark-mdx-tolerant]: https://www.npmjs.com/package/remark-mdx-tolerant
[remark-custom-header-id]: https://www.npmjs.com/package/remark-custom-header-id
[api-mdxTolerant]: #mdxtolerant

[badge-npm-version]: https://img.shields.io/npm/v/micromark-extension-mdx-tolerant
[badge-npm-download]:https://img.shields.io/npm/dt/micromark-extension-mdx-tolerant
[url-npm-package]: https://www.npmjs.com/package/micromark-extension-mdx-tolerant
[url-github-package]: https://github.com/ipikuka/micromark-extension-mdx-tolerant

[badge-license]: https://img.shields.io/github/license/ipikuka/micromark-extension-mdx-tolerant
[url-license]: https://github.com/ipikuka/micromark-extension-mdx-tolerant/blob/main/LICENSE

[badge-publish-to-npm]: https://github.com/ipikuka/micromark-extension-mdx-tolerant/actions/workflows/publish.yml/badge.svg
[url-publish-github-actions]: https://github.com/ipikuka/micromark-extension-mdx-tolerant/actions/workflows/publish.yml

[badge-typescript]: https://img.shields.io/npm/types/micromark-extension-mdx-tolerant
[url-typescript]: https://www.typescriptlang.org/

[badge-codecov]: https://codecov.io/gh/ipikuka/micromark-extension-mdx-tolerant/graph/badge.svg
[url-codecov]: https://codecov.io/gh/ipikuka/micromark-extension-mdx-tolerant

[badge-type-coverage]: https://img.shields.io/badge/dynamic/json.svg?label=type-coverage&prefix=%E2%89%A5&suffix=%&query=$.typeCoverage.atLeast&uri=https%3A%2F%2Fraw.githubusercontent.com%2Fipikuka%2Fmicromark-extension-mdx-tolerant%2Fmaster%2Fpackage.json
