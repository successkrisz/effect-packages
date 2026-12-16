---
"@ballatech/effect-oauth-client": patch
---

`AuthorizationError` is now a `Schema.TaggedError` class, so it can be encoded and decoded with Schema. Its constructor validates `message` and `code` at runtime, and its tag stays `OAuthAuthorizationError`.
