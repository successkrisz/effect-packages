---
"effect-csv": patch
---

`CsvError` and its reasons (`UnclosedQuote`, `InvalidQuote`, `FieldCountMismatch`, `RecordTooLarge`, `InvalidHeader`) are now `Schema.TaggedError` classes, so they can be encoded and decoded with Schema. Their constructors validate the fields at runtime.
