import { expectType, expectError, expectAssignable, expectNotAssignable } from "tsd";
import type { Extension, TokenType } from "micromark-util-types";
import { mdxTolerant } from "../src/index.js";
import type { MdxTolerantTokenType } from "../src/index.js";

expectType<Extension>(mdxTolerant());
expectError(mdxTolerant({}));

expectType<"mdxTolerantLiteral" | "mdxTolerantVoidText" | "mdxTolerantVoidFlow">(
  {} as MdxTolerantTokenType,
);

// registered in `micromark-util-types`
expectAssignable<TokenType>("mdxTolerantLiteral");
expectAssignable<TokenType>("mdxTolerantVoidText");
expectAssignable<TokenType>("mdxTolerantVoidFlow");
expectNotAssignable<TokenType>("mdxTolerantUnknown");
