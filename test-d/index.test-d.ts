import { expectType, expectError, expectAssignable, expectNotAssignable } from "tsd";
import type { Extension, TokenType } from "micromark-util-types";
import { mdxTolerant } from "../src/index.js";
import type { MdxTolerantTokenType, Options } from "../src/index.js";

expectType<Extension>(mdxTolerant());
expectType<Extension>(mdxTolerant({}));
expectType<Extension>(mdxTolerant({ tolerateCustomIdInBraces: true }));
expectError(mdxTolerant({ tolerateCustomIdInBraces: "yes" }));
expectError(mdxTolerant({ unknown: true }));

expectType<boolean | undefined>({} as Options["tolerateCustomIdInBraces"]);

expectType<"mdxTolerantLiteral" | "mdxTolerantVoidText" | "mdxTolerantVoidFlow">(
  {} as MdxTolerantTokenType,
);

// registered in `micromark-util-types`
expectAssignable<TokenType>("mdxTolerantLiteral");
expectAssignable<TokenType>("mdxTolerantVoidText");
expectAssignable<TokenType>("mdxTolerantVoidFlow");
expectNotAssignable<TokenType>("mdxTolerantUnknown");
