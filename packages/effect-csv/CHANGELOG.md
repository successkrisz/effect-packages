# effect-csv

## 0.1.1

### Patch Changes

- [#42](https://github.com/successkrisz/effect-packages/pull/42) [`228ea8f`](https://github.com/successkrisz/effect-packages/commit/228ea8f8d909b048d2e2853c23b72b49e91ac0a0) Thanks [@successkrisz](https://github.com/successkrisz)! - `CsvError` and its reasons (`UnclosedQuote`, `InvalidQuote`, `FieldCountMismatch`, `RecordTooLarge`, `InvalidHeader`) are now `Schema.TaggedError` classes, so they can be encoded and decoded with Schema. Their constructors validate the fields at runtime.

## 0.1.0

### Minor Changes

- [#37](https://github.com/successkrisz/effect-packages/pull/37) [`4af2772`](https://github.com/successkrisz/effect-packages/commit/4af27722ce5523e5313232eb0da69e9dad17eb3c) Thanks [@successkrisz](https://github.com/successkrisz)! - Initial release of effect-csv: streaming CSV decoding and encoding for Effect v4, with Schema-typed rows and no runtime dependencies.
