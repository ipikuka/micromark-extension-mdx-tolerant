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
 * @typedef Options
 *   Configuration.
 * @property {boolean | undefined} [tolerateCustomIdInBraces=false]
 *   Whether to keep a custom id, `{#id}`, as text instead of throwing an error
 *   (default: `false`).
 */

/**
 * micromark-extension-mdx-tolerant
 * ================================
 *
 * Syntax extension for MDX only. MDX (micromark-extension-mdx-jsx) takes every
 * `<` as the start of JSX and crashes on what can never be JSX, and it takes
 * every `{` as the start of an expression. This extension handles exactly three
 * groups of such input, and nothing else.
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
 *    | Input                        | Result                              |
 *    | ---------------------------- | ----------------------------------- |
 *    | `<br>`, `<br  >`             | `br` element                        |
 *    | `<hr>`, `<hr\t>`             | `hr` element                        |
 *    | a line of tags (see below)   | flow token (`mdxTolerantVoidFlow`)  |
 *    | with text on its line        | text token (`mdxTolerantVoidText`)  |
 *
 *    Spaces or tabs are allowed between the name and `>`, nothing else.
 *
 *    A line is read as mdx-jsx reads a line of JSX: a tag, spaces, then the
 *    end of the line, another tag or an expression, and so on. So a line that
 *    starts with a void tag, like `<br> <hr>`, `<br> <Comp />` or `<br> {1}`,
 *    is flow, as `<br /> <hr />` is, and it interrupts a paragraph as well.
 *    With text on it, `<br> text`, the line is a paragraph, as in MDX.
 *
 *    A line that has only JSX tags on it and starts with real JSX is
 *    mdx-jsx's to read, so a void tag in it, `<Comp /> <br>`, is still taken
 *    as an open tag. With any text on the line, `<Comp /> <br> text` or
 *    `<b>bold</b> <br>`, it is a paragraph and the text constructs handle it.
 *
 * 3. A custom id, `{#id}`, kept as plain text, only with the option
 *    `tolerateCustomIdInBraces`:
 *
 *    | Input              | Example           | Result                 |
 *    | ------------------ | ----------------- | ---------------------- |
 *    | `{#` + id + `}`    | `## Usage {#use}` | text `## Usage {#use}` |
 *
 *    A `#` can not start an expression in JavaScript, so `{#id}` is always an
 *    error in MDX. The id has no spaces and no braces, and does not start with
 *    `!`. It is not limited to headings: `{#id}` is text in a paragraph too, as
 *    in markdown. Making it the id of the heading is up to other plugins.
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
 * - `<` + space, `a < b`: MDX already parses it as text;
 * - `{#id}` at the start of a line, where MDX reads a flow expression, and
 *   `{#a b}`, `{#}`: stay errors, as any `{#id}` without the option.
 *
 * Code (fenced and inline), other expressions `{…}`, ESM and blockquote markers are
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
const LEFT_BRACE = 123; // {
const RIGHT_BRACE = 125; // }
const NUMBER_SIGN = 35; // #
const EXCLAMATION_MARK = 33; // !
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
 * A character of a custom id: anything but spaces, line endings, the end of
 * the file, control characters and braces.
 *
 * @param {Code} code
 * @returns {boolean}
 */
const isIdCharacter = (code) =>
  code !== null && code > 32 && code !== LEFT_BRACE && code !== RIGHT_BRACE;

/**
 * mdx-jsx's own flow construct, disabled by name in the extension below and
 * wrapped in `jsxFlow`.
 */
const JSX_FLOW = "mdxJsxFlowTag";

/**
 * The flow construct of `micromark-extension-mdx-expression`, at `{`.
 */
const EXPRESSION_FLOW = "mdxFlowExpression";

/**
 * Find a flow construct of the parser by its name.
 *
 * @param {TokenizeContext} context
 * @param {number} code
 * @param {string} name
 * @returns {Construct | undefined}
 */
function findFlow(context, code, name) {
  return [context.parser.constructs.flow[code]]
    .flat()
    .find((construct) => construct?.name === name);
}

/**
 * Find mdx-jsx's flow construct among the constructs of the parser. It is
 * there whenever the MDX extension is used (disabled by name, but still in the
 * list); without it, in plain markdown, the constructs here decline.
 *
 * @param {TokenizeContext} context
 * @returns {Construct | undefined}
 */
function findJsxFlow(context) {
  return findFlow(context, LESS_THAN, JSX_FLOW);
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
 * Group 3, in text: a custom id, `{#id}`, the braces included.
 *
 * @type {Construct}
 */
const customId = {
  name: "mdxTolerantCustomId",
  tokenize(effects, ok, nok) {
    // without the MDX extension (plain markdown) `{` is text already
    if (!findFlow(this, LEFT_BRACE, EXPRESSION_FLOW)) return nok;

    return start;

    /**
     * At `{`.
     *
     * @type {State}
     */
    function start(code) {
      effects.enter("mdxTolerantLiteral");
      effects.consume(code);
      return numberSign;
    }

    /**
     * After `{`, at `#`.
     *
     * @type {State}
     */
    function numberSign(code) {
      if (code !== NUMBER_SIGN) return nok(code);
      effects.consume(code);
      return first;
    }

    /**
     * After `{#`, at the first character of the id. Not `!`, since `#!` is a
     * hashbang comment for acorn, and an expression may follow on the next line.
     *
     * @type {State}
     */
    function first(code) {
      if (code === EXCLAMATION_MARK || !isIdCharacter(code)) return nok(code);
      effects.consume(code);
      return rest;
    }

    /**
     * In the id, up to `}`.
     *
     * @type {State}
     */
    function rest(code) {
      if (code === RIGHT_BRACE) {
        effects.consume(code);
        return done;
      }

      if (!isIdCharacter(code)) return nok(code);
      effects.consume(code);
      return rest;
    }

    /** @type {State} */
    function done(code) {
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
 * It ends after `>`; in flow, `voidFlow` reads the rest of the line.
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
    return effects.check(closingTagAhead, nok, done);
  }

  /** @type {State} */
  function done(code) {
    effects.exit(type);
    return ok(code);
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

/**
 * One void tag of a line, used by `voidFlow`.
 *
 * @type {Construct}
 */
const voidFlowTag = {
  name: "mdxTolerantVoidFlowTag",
  partial: true,
  tokenize(effects, ok, nok) {
    return tokenizeVoid(effects, ok, nok, "mdxTolerantVoidFlow");
  },
};

/**
 * A line that starts with a void tag, read as mdx-jsx reads a line of JSX:
 * after each tag, spaces, then the end of the line, another tag (a void tag,
 * or real JSX that is read by `jsxFlow` up to the end of the line) or an
 * expression. Anything else declines, and the line is parsed as a paragraph.
 *
 * @type {Construct}
 */
const voidFlow = {
  name: "mdxTolerantVoidFlow",
  tokenize(effects, ok, nok) {
    if (!findJsxFlow(this)) return nok;

    const expression = findFlow(this, LEFT_BRACE, EXPRESSION_FLOW);

    return effects.attempt(voidFlowTag, after, nok);

    /**
     * After a tag or an expression.
     *
     * @type {State}
     */
    function after(code) {
      if (!isSpace(code)) return end(code);

      effects.enter("whitespace");
      return space(code);
    }

    /** @type {State} */
    function space(code) {
      if (isSpace(code)) {
        effects.consume(code);
        return space;
      }

      effects.exit("whitespace");
      return end(code);
    }

    /** @type {State} */
    function end(code) {
      if (isLineEndingOrEof(code)) return ok(code);

      if (code === LESS_THAN) {
        return effects.attempt(voidFlowTag, after, effects.attempt(jsxFlow, ok, nok))(code);
      }

      if (code === LEFT_BRACE && expression) {
        return effects.attempt(expression, end, nok)(code);
      }

      return nok(code);
    }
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
 * that can never be JSX, the unclosed lowercase `<br>` and `<hr>`, and
 * optionally the custom id `{#id}`.
 *
 * Use it after the MDX extension (`micromark-extension-mdxjs` or
 * `micromark-extension-mdx-jsx`).
 *
 * @param {Options} [options]
 *   Configuration (optional).
 * @returns {Extension}
 *   Extension for `micromark` that can be passed in `extensions`.
 */
export function mdxTolerant(options) {
  return {
    disable: { null: [JSX_FLOW] },
    flow: { [LESS_THAN]: [voidFlow, jsxFlow] },
    text: {
      [LESS_THAN]: [voidText, literalText],
      ...(options?.tolerateCustomIdInBraces && { [LEFT_BRACE]: [customId] }),
    },
  };
}
