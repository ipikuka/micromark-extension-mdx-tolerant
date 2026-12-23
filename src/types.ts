// The token types of this extension, registered in `micromark-util-types`.
// It is in TypeScript, since a module augmentation can not be written in JSDoc.

export type MdxTolerantTokenType =
  "mdxTolerantLiteral" | "mdxTolerantVoidText" | "mdxTolerantVoidFlow";

declare module "micromark-util-types" {
  interface TokenTypeMap {
    mdxTolerantLiteral: "mdxTolerantLiteral";
    mdxTolerantVoidText: "mdxTolerantVoidText";
    mdxTolerantVoidFlow: "mdxTolerantVoidFlow";
  }
}
