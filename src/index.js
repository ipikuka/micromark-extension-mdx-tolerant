/**
 * @import {Code, Construct, Effects, Extension, State, TokenizeContext} from "micromark-util-types"
 */

/**
 * The token types of this extension. They are also registered in the
 * `TokenTypeMap` of `micromark-util-types` (see `types.ts`).
 *
 * @typedef {import("./types.js").MdxTolerantTokenType} MdxTolerantTokenType
 */

/**
 * micromark-extension-mdx-tolerant
 * ================================
 *
 * Syntax extension for MDX only. MDX (micromark-extension-mdx-jsx) takes every
 * `<` as the start of JSX and crashes on what can never be JSX. This extension
 * handles exactly two groups of such input, and nothing else.
 *
 * 1. Literal `<` sequences, kept as plain text:
 *
 *    | Input              | Example    | Result        |
 *    | ------------------ | ---------- | ------------- |
 *    | `<<` (or longer)   | `a << b`   | text `a << b` |
 *    | `<=`               | `a <= b`   | text `a <= b` |
 *    | `<-`               | `a<-b`     | text `a<-b`   |
 *    | `<` + digit        | `a <3 you` | text          |
 *
 *    Only the `<` run is in the token, what follows is parsed as usual.
 *    A line starting with such a sequence is a paragraph, and it does not
 *    interrupt the paragraph before it (`x\n<< y` is one paragraph).
 *
 * 2. Unclosed, lowercase void tags, `<br>` and `<hr>`, turned into the same
 *    self-closing JSX elements MDX makes for `<br />` and `<hr />`:
 *
 *    | Input                  | Result                              |
 *    | ---------------------- | ----------------------------------- |
 *    | `<br>`, `<br  >`       | `br` element                        |
 *    | `<hr>`, `<hr\t>`       | `hr` element                        |
 *    | alone on its line      | flow token (`mdxTolerantVoidFlow`)  |
 *    | with more on its line  | text token (`mdxTolerantVoidText`)  |
 *
 *    Spaces or tabs are allowed between the name and `>`, nothing else.
 *    A line starting with such a tag is never given to mdx-jsx, so
 *    `<br> <br>` works too (mdx-jsx would take `<br>` as an open tag).
 *
 * Left to MDX on purpose (it either handles them or reports a clear error):
 *
 * - self-closing forms, `<br/>`, `<br />`, `<hr />`: valid JSX already, and
 *   MDX makes the same element of them;
 * - any uppercase letter, `<BR>`, `<Br />`, `<HR>`: in MDX a capitalized name
 *   is a component reference, so `<Br />` must reach the user's component;
 *   an unclosed `<BR>` stays an error, as in any MDX;
 * - a void tag with its closing tag right after it, `<br></br>`, `<hr> </hr>`:
 *   valid JSX; only the closing tag right after it is looked for, finding one
 *   further away would need a full, JSX-aware parse;
 * - attributes, `<br class="x">`; a tag split over lines, `<br\n>`;
 * - an unclosed tag that could be real JSX, `a <b`: stays an error;
 * - `<` + space, `a < b`: MDX already parses it as text.
 *
 * Code (fenced and inline), expressions `{…}`, ESM and blockquote markers are
 * other constructs, so this extension never runs inside them.
 *
 * How it hooks in: micromark tries constructs of later extensions first, and
 * this one is added after the MDX extension (as `@mdx-js/mdx` does with
 * `remark-mdx`), so its text constructs run before mdx-jsx's. For flow,
 * mdx-jsx's construct is disabled by name and wrapped (see `jsxFlow`): a
 * construct that declines lets the next one run, but mdx-jsx crashes on these
 * inputs instead of declining.
 *
 * Without the MDX extension (plain markdown) it does nothing: every construct
 * declines, so markdown parses `<` as usual (`<br>` stays HTML).
 */

const LESS_THAN = 60; // <
const GREATER_THAN = 62; // >
const EQUALS = 61; // =
const DASH = 45; // -
const SLASH = 47; // /
const LOWERCASE_B = 98; // b
const LOWERCASE_H = 104; // h
const LOWERCASE_R = 114; // r

/**
 * @param {Code} code
 * @returns {boolean}
 */
const isDigit = (code) => code !== null && code >= 48 && code <= 57;

/**
 * micromark codes: -2 horizontal tab, -1 virtual space, 32 space
 *
 * @param {Code} code
 * @returns {boolean}
 */
const isSpace = (code) => code === -2 || code === -1 || code === 32;

/**
 * micromark codes: null end of file, -5 / -4 / -3 line endings
 *
 * @param {Code} code
 * @returns {boolean}
 */
const isLineEndingOrEof = (code) => code === null || code < -2;

/**
 * mdx-jsx's own flow construct, disabled by name in the extension below and
 * wrapped in `jsxFlow`.
 */
const JSX_FLOW = "mdxJsxFlowTag";

/**
 * Find mdx-jsx's flow construct among the constructs of the parser. It is
 * there whenever the MDX extension is used (disabled by name, but still in the
 * list); without it, in plain markdown, the constructs here decline.
 *
 * @param {TokenizeContext} context
 * @returns {Construct | undefined}
 */
function findJsxFlow(context) {
  // always defined, this extension registers `flow[60]` itself
  return [context.parser.constructs.flow[LESS_THAN]]
    .flat()
    .find((construct) => construct?.name === JSX_FLOW);
}

/**
 * Group 1, in text: `<<` (or longer), `<=`, `<-`, `<` + digit.
 *
 * @type {Construct}
 */
const literalText = {
  name: "mdxTolerantLiteral",
  tokenize(effects, ok, nok) {
    if (!findJsxFlow(this)) return nok;

    return start;

    /**
     * At `<`.
     *
     * @type {State}
     */
    function start(code) {
      effects.enter("mdxTolerantLiteral");
      effects.consume(code);
      return after;
    }

    /**
     * After `<`.
     *
     * @type {State}
     */
    function after(code) {
      if (code === LESS_THAN) {
        effects.consume(code);
        return run;
      }

      // `=`, `-` or the digit is not in the token
      if (code === EQUALS || code === DASH || isDigit(code)) {
        effects.exit("mdxTolerantLiteral");
        return ok(code);
      }

      return nok(code);
    }

    /**
     * After `<<`, more `<` go into the same token.
     *
     * @type {State}
     */
    function run(code) {
      if (code === LESS_THAN) {
        effects.consume(code);
        return run;
      }

      effects.exit("mdxTolerantLiteral");
      return ok(code);
    }
  },
};

/**
 * Only used as a check: a closing tag right after a void tag, optionally after
 * spaces, like `<br></br>` or `<hr> </hr>`. That is valid JSX, left to mdx-jsx.
 *
 * @type {Construct}
 */
const closingTagAhead = {
  name: "mdxTolerantClosingTagAhead",
  partial: true,
  tokenize(effects, ok, nok) {
    return start;

    /** @type {State} */
    function start(code) {
      effects.enter("mdxTolerantVoidText");
      return before(code);
    }

    /** @type {State} */
    function before(code) {
      if (isSpace(code)) {
        effects.consume(code);
        return before;
      }

      if (code !== LESS_THAN) return nok(code);

      effects.consume(code);
      return slash;
    }

    /** @type {State} */
    function slash(code) {
      if (code !== SLASH) return nok(code);

      effects.consume(code);
      effects.exit("mdxTolerantVoidText");
      return ok;
    }
  },
};

/**
 * Group 2: `<br>` or `<hr>`, lowercase, unclosed, optional spaces before `>`,
 * not followed right away by a closing tag.
 *
 * In text it ends after `>`. In flow, only spaces may follow up to the end of
 * the line; otherwise it declines and the line is parsed as a paragraph.
 *
 * @param {Effects} effects
 * @param {State} ok
 * @param {State} nok
 * @param {"mdxTolerantVoidText" | "mdxTolerantVoidFlow"} type
 * @returns {State}
 */
function tokenizeVoid(effects, ok, nok, type) {
  return start;

  /**
   * At `<`.
   *
   * @type {State}
   */
  function start(code) {
    effects.enter(type);
    effects.consume(code);
    return name;
  }

  /**
   * After `<`, at `b` or `h`, lowercase only.
   *
   * @type {State}
   */
  function name(code) {
    if (code === LOWERCASE_B || code === LOWERCASE_H) {
      effects.consume(code);
      return nameEnd;
    }

    return nok(code);
  }

  /**
   * At `r`, lowercase only.
   *
   * @type {State}
   */
  function nameEnd(code) {
    if (code === LOWERCASE_R) {
      effects.consume(code);
      return beforeClose;
    }

    return nok(code);
  }

  /**
   * Spaces, then `>`; a `/`, another name character or an attribute declines.
   *
   * @type {State}
   */
  function beforeClose(code) {
    if (isSpace(code)) {
      effects.consume(code);
      return beforeClose;
    }

    if (code !== GREATER_THAN) return nok(code);

    effects.consume(code);
    return effects.check(closingTagAhead, nok, afterClose);
  }

  /** @type {State} */
  function afterClose(code) {
    if (type === "mdxTolerantVoidText") {
      effects.exit(type);
      return ok(code);
    }

    return trailing(code);
  }

  /**
   * Flow only: spaces, then the end of the line.
   *
   * @type {State}
   */
  function trailing(code) {
    if (isSpace(code)) {
      effects.consume(code);
      return trailing;
    }

    if (isLineEndingOrEof(code)) {
      effects.exit(type);
      return ok(code);
    }

    return nok(code);
  }
}

/** @type {Construct} */
const voidText = {
  name: "mdxTolerantVoidText",
  tokenize(effects, ok, nok) {
    if (!findJsxFlow(this)) return nok;

    return tokenizeVoid(effects, ok, nok, "mdxTolerantVoidText");
  },
};

/** @type {Construct} */
const voidFlow = {
  name: "mdxTolerantVoidFlow",
  tokenize(effects, ok, nok) {
    if (!findJsxFlow(this)) return nok;

    return tokenizeVoid(effects, ok, nok, "mdxTolerantVoidFlow");
  },
};

/**
 * mdx-jsx's own flow construct, wrapped.
 *
 * It declines (so the line becomes a paragraph, or continues one, and the text
 * constructs above handle it) when the line starts with a group 1 sequence or
 * a group 2 tag. Otherwise it is mdx-jsx's construct, unchanged.
 *
 * @type {Construct}
 */
const jsxFlow = {
  name: "mdxTolerantJsxFlow",
  concrete: true,
  tokenize(effects, ok, nok) {
    const original = findJsxFlow(this);

    // without the MDX extension (plain markdown) there is no JSX to wrap
    if (!original) return nok;

    const jsx = original.tokenize.call(this, effects, ok, nok);

    return effects.check(literalText, nok, effects.check(voidText, nok, jsx));
  },
};

/**
 * Create an extension for `micromark` to tolerate, in MDX, the `<` sequences
 * that can never be JSX and the unclosed lowercase `<br>` and `<hr>`.
 *
 * Use it after the MDX extension (`micromark-extension-mdxjs` or
 * `micromark-extension-mdx-jsx`).
 *
 * @returns {Extension}
 *   Extension for `micromark` that can be passed in `extensions`.
 */
export function mdxTolerant() {
  return {
    disable: { null: [JSX_FLOW] },
    flow: { [LESS_THAN]: [voidFlow, jsxFlow] },
    text: { [LESS_THAN]: [voidText, literalText] },
  };
}
