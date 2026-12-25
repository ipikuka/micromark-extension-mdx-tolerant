import assert from "node:assert/strict";
import test from "node:test";
import { parse, postprocess, preprocess } from "micromark";
import { mdxJsx } from "micromark-extension-mdx-jsx";
import { mdxjs } from "micromark-extension-mdxjs";
import { mdxTolerant } from "../src/index.js";

/** @typedef {import('micromark-util-types').Extension} Extension */

const TYPES = new Set([
  "paragraph",
  "mdxTolerantLiteral",
  "mdxTolerantVoidText",
  "mdxTolerantVoidFlow",
  "mdxJsxFlowTag",
  "mdxJsxTextTag",
  "mdxFlowExpression",
  "mdxTextExpression",
  "htmlFlow",
  "htmlText",
]);

/**
 * The tokens of interest, as `[type, source]`, in the order they start.
 *
 * @param {string} value
 * @param {Extension[]} [extensions]
 * @returns {Array<[string, string]>}
 */
function tokens(value, extensions = [mdxjs(), mdxTolerant()]) {
  const events = postprocess(
    parse({ extensions })
      .document()
      .write(preprocess()(value, undefined, true)),
  );

  /** @type {Array<[string, string]>} */
  const result = [];

  for (const [kind, token, context] of events) {
    if (kind === "enter" && TYPES.has(token.type)) {
      result.push([token.type, context.sliceSerialize(token)]);
    }
  }

  return result;
}

test("literal `<` sequences, kept as text", async function (t) {
  await t.test("should tokenize `<<`, `<=`, `<-` and `<` + digit", function () {
    assert.deepEqual(tokens("a << b"), [
      ["paragraph", "a << b"],
      ["mdxTolerantLiteral", "<<"],
    ]);
    assert.deepEqual(tokens("a <= b"), [
      ["paragraph", "a <= b"],
      ["mdxTolerantLiteral", "<"],
    ]);
    assert.deepEqual(tokens("a<-b"), [
      ["paragraph", "a<-b"],
      ["mdxTolerantLiteral", "<"],
    ]);
    assert.deepEqual(tokens("a <3 you"), [
      ["paragraph", "a <3 you"],
      ["mdxTolerantLiteral", "<"],
    ]);
  });

  await t.test("should put a run of `<` into one token", function () {
    assert.deepEqual(tokens("<<<"), [
      ["paragraph", "<<<"],
      ["mdxTolerantLiteral", "<<<"],
    ]);
  });

  await t.test("should start a paragraph at the start of a line", function () {
    assert.deepEqual(tokens("<<russian>>"), [
      ["paragraph", "<<russian>>"],
      ["mdxTolerantLiteral", "<<"],
    ]);
    assert.deepEqual(tokens("<= b"), [
      ["paragraph", "<= b"],
      ["mdxTolerantLiteral", "<"],
    ]);
  });

  await t.test("should not interrupt the paragraph before it", function () {
    assert.deepEqual(tokens("x\n<< y"), [
      ["paragraph", "x\n<< y"],
      ["mdxTolerantLiteral", "<<"],
    ]);
  });

  await t.test("should work in JSX children and blockquotes", function () {
    assert.deepEqual(tokens("<Comp>a << b</Comp>"), [
      ["paragraph", "<Comp>a << b</Comp>"],
      ["mdxJsxTextTag", "<Comp>"],
      ["mdxTolerantLiteral", "<<"],
      ["mdxJsxTextTag", "</Comp>"],
    ]);
    assert.deepEqual(tokens("<Comp>\na << b\n</Comp>"), [
      ["mdxJsxFlowTag", "<Comp>"],
      ["paragraph", "a << b"],
      ["mdxTolerantLiteral", "<<"],
      ["mdxJsxFlowTag", "</Comp>"],
    ]);
    assert.deepEqual(tokens("> a << b"), [
      ["paragraph", "a << b"],
      ["mdxTolerantLiteral", "<<"],
    ]);
  });
});

test("unclosed lowercase `<br>` and `<hr>`", async function (t) {
  await t.test("should tokenize a tag alone on its line as flow", function () {
    assert.deepEqual(tokens("<br>"), [["mdxTolerantVoidFlow", "<br>"]]);
    assert.deepEqual(tokens("<br  >"), [["mdxTolerantVoidFlow", "<br  >"]]);
    assert.deepEqual(tokens("<hr>"), [["mdxTolerantVoidFlow", "<hr>"]]);
    assert.deepEqual(tokens("<hr\t>  "), [["mdxTolerantVoidFlow", "<hr\t>"]]);
    assert.deepEqual(tokens("<br>\ntext"), [
      ["mdxTolerantVoidFlow", "<br>"],
      ["paragraph", "text"],
    ]);
  });

  await t.test("should tokenize a tag with text on its line as text", function () {
    assert.deepEqual(tokens("line<br>next"), [
      ["paragraph", "line<br>next"],
      ["mdxTolerantVoidText", "<br>"],
    ]);
    assert.deepEqual(tokens("a <hr > b"), [
      ["paragraph", "a <hr > b"],
      ["mdxTolerantVoidText", "<hr >"],
    ]);
    assert.deepEqual(tokens("<br> text"), [
      ["paragraph", "<br> text"],
      ["mdxTolerantVoidText", "<br>"],
    ]);
  });

  await t.test("should tokenize a line of tags as flow, as mdx-jsx does", function () {
    assert.deepEqual(tokens("<br> <br>"), [
      ["mdxTolerantVoidFlow", "<br>"],
      ["mdxTolerantVoidFlow", "<br>"],
    ]);
    assert.deepEqual(tokens("<br><hr>\t"), [
      ["mdxTolerantVoidFlow", "<br>"],
      ["mdxTolerantVoidFlow", "<hr>"],
    ]);
    assert.deepEqual(tokens("<br> <Comp />"), [
      ["mdxTolerantVoidFlow", "<br>"],
      ["mdxJsxFlowTag", "<Comp />"],
    ]);
    assert.deepEqual(tokens("<br> {1}"), [
      ["mdxTolerantVoidFlow", "<br>"],
      ["mdxFlowExpression", "{1}"],
    ]);
  });

  await t.test("should interrupt a paragraph with a line of tags", function () {
    assert.deepEqual(tokens("x  \n  <br>   <hr>  "), [
      ["paragraph", "x  "],
      ["mdxTolerantVoidFlow", "<br>"],
      ["mdxTolerantVoidFlow", "<hr>"],
    ]);
  });

  await t.test("should tokenize a line of tags with text on it as text", function () {
    assert.deepEqual(tokens("<br> <hr> text"), [
      ["paragraph", "<br> <hr> text"],
      ["mdxTolerantVoidText", "<br>"],
      ["mdxTolerantVoidText", "<hr>"],
    ]);
    // text between the tags, as in MDX
    assert.deepEqual(tokens("<br> <Comp>x</Comp>"), [
      ["paragraph", "<br> <Comp>x</Comp>"],
      ["mdxTolerantVoidText", "<br>"],
      ["mdxJsxTextTag", "<Comp>"],
      ["mdxJsxTextTag", "</Comp>"],
    ]);
    assert.deepEqual(tokens("<br> <<a"), [
      ["paragraph", "<br> <<a"],
      ["mdxTolerantVoidText", "<br>"],
      ["mdxTolerantLiteral", "<<"],
    ]);
  });

  await t.test("should take `{` as text without the expression extension", function () {
    assert.deepEqual(tokens("<br> {1}", [mdxJsx(), mdxTolerant()]), [
      ["paragraph", "<br> {1}"],
      ["mdxTolerantVoidText", "<br>"],
    ]);
  });

  await t.test("should read a line as MDX reads it with the self-closing forms", function () {
    const selfClosing = (/** @type {string} */ value) => value.replaceAll("<br  >", "<br />");
    /** @param {Array<[string, string]>} list */
    const asJsx = (list) =>
      list.map(([type, value]) => [
        type.replace("mdxTolerantVoid", "mdxJsx").replace(/(Flow|Text)$/, "$1Tag"),
        selfClosing(value),
      ]);

    for (const value of [
      "<br  >",
      "x\n<br  >",
      "x  \n  <br  >   <br  >  ",
      "<br  ><br  >",
      "<br  > <Comp />",
      "<br  > {1}",
      "<br  > {1} <br  >",
      "<br  > <Comp>x</Comp>",
      "<br  > text",
      "x\n<br  > text",
      "> a\n> <br  > <br  >",
      "- a\n  <br  > <br  >",
    ]) {
      assert.deepEqual(asJsx(tokens(value)), tokens(selfClosing(value)), value);
    }
  });
  await t.test("should leave a tag with its closing tag right after it to MDX", function () {
    assert.deepEqual(tokens("<br></br>"), [
      ["mdxJsxFlowTag", "<br>"],
      ["mdxJsxFlowTag", "</br>"],
    ]);
    assert.deepEqual(tokens("<hr> </hr>"), [
      ["mdxJsxFlowTag", "<hr>"],
      ["mdxJsxFlowTag", "</hr>"],
    ]);
    assert.deepEqual(tokens("a <br></br> b"), [
      ["paragraph", "a <br></br> b"],
      ["mdxJsxTextTag", "<br>"],
      ["mdxJsxTextTag", "</br>"],
    ]);
  });

  await t.test("should leave the self-closing forms to MDX", function () {
    assert.deepEqual(tokens("<br/>"), [["mdxJsxFlowTag", "<br/>"]]);
    assert.deepEqual(tokens("<hr />"), [["mdxJsxFlowTag", "<hr />"]]);
    assert.deepEqual(tokens("a <br /> b"), [
      ["paragraph", "a <br /> b"],
      ["mdxJsxTextTag", "<br />"],
    ]);
  });

  await t.test("should leave a tag with attributes to MDX", function () {
    assert.deepEqual(tokens('<br className="x" />'), [
      ["mdxJsxFlowTag", '<br className="x" />'],
    ]);
  });

  await t.test("should leave an uppercase name to MDX, as a component", function () {
    assert.deepEqual(tokens("<BR />"), [["mdxJsxFlowTag", "<BR />"]]);
    assert.deepEqual(tokens("a <Br /> b"), [
      ["paragraph", "a <Br /> b"],
      ["mdxJsxTextTag", "<Br />"],
    ]);
  });
});

test("custom id, `{#id}`, kept as text with `tolerateCustomIdInBraces`", async function (t) {
  /** @param {string} value */
  const idTokens = (value) =>
    tokens(value, [mdxjs(), mdxTolerant({ tolerateCustomIdInBraces: true })]);

  await t.test("should tokenize it in a heading", function () {
    for (const value of [
      "## Usage {#custom}",
      "## Usage {#custom} ##",
      "## {#custom}",
      "Usage {#custom}\n---",
    ]) {
      assert.deepEqual(idTokens(value), [["mdxTolerantLiteral", "{#custom}"]], value);
    }

    assert.deepEqual(idTokens("## Usage {#a-b_c.1:é}"), [
      ["mdxTolerantLiteral", "{#a-b_c.1:é}"],
    ]);
  });

  await t.test("should tokenize it in a paragraph and in JSX children", function () {
    assert.deepEqual(idTokens("a {#x} b"), [
      ["paragraph", "a {#x} b"],
      ["mdxTolerantLiteral", "{#x}"],
    ]);
    assert.deepEqual(idTokens("a <b>{#x}</b>"), [
      ["paragraph", "a <b>{#x}</b>"],
      ["mdxJsxTextTag", "<b>"],
      ["mdxTolerantLiteral", "{#x}"],
      ["mdxJsxTextTag", "</b>"],
    ]);
  });

  await t.test("should keep the expressions", function () {
    assert.deepEqual(idTokens("## {1 + 1} {#x}"), [
      ["mdxTextExpression", "{1 + 1}"],
      ["mdxTolerantLiteral", "{#x}"],
    ]);
    assert.deepEqual(idTokens("## a {/* #x */}"), [["mdxTextExpression", "{/* #x */}"]]);
    assert.deepEqual(idTokens('## a {"{#x}"}'), [["mdxTextExpression", '{"{#x}"}']]);
  });

  await t.test("should leave a hashbang comment to MDX", function () {
    const value = "a {#!x}\n1} b";
    assert.deepEqual(idTokens(value), tokens(value, [mdxjs()]));
    assert.deepEqual(idTokens(value)[1], ["mdxTextExpression", "{#!x}\n1}"]);
  });

  await t.test("should not run in code", function () {
    assert.deepEqual(idTokens("`{#x}`"), [["paragraph", "`{#x}`"]]);
    assert.deepEqual(idTokens("```js\n{#x}\n```"), []);
  });

  await t.test("should leave anything else to MDX, as an error", function () {
    for (const value of [
      "## a {#}",
      "## a {#x y}",
      "## a {#x{y}",
      "## a {#x",
      "## a {#!x}",
      "{#x}",
      "{#x} text",
      "a <Comp b={#x} />",
    ]) {
      assert.throws(() => idTokens(value), /Could not parse expression|Unexpected/, value);
    }
  });

  await t.test("should be off by default, as an error of MDX", function () {
    for (const options of [undefined, {}, { tolerateCustomIdInBraces: false }]) {
      for (const value of ["## Usage {#custom}", "a {#x} b"]) {
        assert.throws(
          () => tokens(value, [mdxjs(), mdxTolerant(options)]),
          /Could not parse expression/,
          value,
        );
      }

      // the others are not optional
      assert.deepEqual(tokens("a << b", [mdxjs(), mdxTolerant(options)]), tokens("a << b"));
    }
  });

  await t.test("should be needed, MDX crashes on it", function () {
    assert.throws(() => tokens("## Usage {#custom}", [mdxjs()]), /Could not parse expression/);
  });
});

test("what is left to MDX", async function (t) {
  await t.test("should keep real JSX", function () {
    assert.deepEqual(tokens("<Comp>x</Comp>"), [
      ["paragraph", "<Comp>x</Comp>"],
      ["mdxJsxTextTag", "<Comp>"],
      ["mdxJsxTextTag", "</Comp>"],
    ]);
    assert.deepEqual(tokens("<Comp />"), [["mdxJsxFlowTag", "<Comp />"]]);
    assert.deepEqual(tokens("<>frag</>"), [
      ["paragraph", "<>frag</>"],
      ["mdxJsxTextTag", "<>"],
      ["mdxJsxTextTag", "</>"],
    ]);
    assert.deepEqual(tokens("a <b>bold</b>"), [
      ["paragraph", "a <b>bold</b>"],
      ["mdxJsxTextTag", "<b>"],
      ["mdxJsxTextTag", "</b>"],
    ]);
  });

  await t.test("should keep `<` + space as text", function () {
    assert.deepEqual(tokens("a < b"), [["paragraph", "a < b"]]);
  });

  await t.test("should not run in code, expressions or blockquote markers", function () {
    assert.deepEqual(tokens("```js\ny << 2\n```"), []);
    assert.deepEqual(tokens("`x << 1`"), [["paragraph", "`x << 1`"]]);
    assert.deepEqual(tokens("{1 <= 2}"), [["mdxFlowExpression", "{1 <= 2}"]]);
    assert.deepEqual(tokens(">> nested"), [["paragraph", "nested"]]);
  });

  await t.test("should keep the syntax errors of MDX", function () {
    assert.throws(() => tokens("a <b"), /Unexpected end of file in name/);
  });

  await t.test("should leave a line starting with real JSX to MDX", function () {
    // mdx-jsx reads the line up to its end, so `<br>` is an open tag there
    assert.deepEqual(tokens("<Comp /> <br>"), [
      ["mdxJsxFlowTag", "<Comp />"],
      ["mdxJsxFlowTag", "<br>"],
    ]);
  });

  await t.test("should leave an unclosed uppercase tag to MDX, as an open tag", function () {
    // `mdast-util-mdx-jsx` reports it then, as a tag without its closing tag
    assert.deepEqual(tokens("<BR>"), [["mdxJsxFlowTag", "<BR>"]]);
    assert.deepEqual(tokens("a <bR> b"), [
      ["paragraph", "a <bR> b"],
      ["mdxJsxTextTag", "<bR>"],
    ]);
  });

  await t.test("should be needed, MDX crashes on the literal sequences", function () {
    for (const value of ["a << b", "x\n<< y", "a <= b", "a<-b", "a <3 you"]) {
      assert.throws(() => tokens(value, [mdxjs()]), /Unexpected character/);
    }
  });

  await t.test("should be needed, MDX takes an unclosed `<br>` as an open tag", function () {
    assert.deepEqual(tokens("<br>", [mdxjs()]), [["mdxJsxFlowTag", "<br>"]]);
    assert.deepEqual(tokens("a<br>b", [mdxjs()]), [
      ["paragraph", "a<br>b"],
      ["mdxJsxTextTag", "<br>"],
    ]);
  });
});

test("without MDX", async function (t) {
  await t.test("should do nothing, markdown parses `<` as usual", function () {
    for (const value of [
      "a << b",
      "a <= b",
      "x\n<< y",
      "<br>",
      "<hr  >",
      "line<br>next",
      "<x>",
      "## Usage {#custom}",
      "a {#x} b",
    ]) {
      assert.deepEqual(tokens(value, [mdxTolerant()]), tokens(value, []), value);
      assert.deepEqual(
        tokens(value, [mdxTolerant({ tolerateCustomIdInBraces: true })]),
        tokens(value, []),
        value,
      );
    }
  });

  await t.test("should keep `<br>` and `<hr>` as HTML", function () {
    assert.deepEqual(tokens("<br>", [mdxTolerant()]), [["htmlFlow", "<br>"]]);
    assert.deepEqual(tokens("line<br>next", [mdxTolerant()]), [
      ["paragraph", "line<br>next"],
      ["htmlText", "<br>"],
    ]);
  });
});
