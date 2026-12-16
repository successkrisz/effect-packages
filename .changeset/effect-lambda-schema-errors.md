---
"effect-lambda": patch
---

`UnauthorizedError` is now a `Schema.TaggedError` class, so it can be encoded and decoded with Schema. Its tag stays `LambdaUnauthorizedError`.
