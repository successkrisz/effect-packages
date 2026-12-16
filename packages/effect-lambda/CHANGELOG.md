# effect-lambda

## 1.0.1

### Patch Changes

- [#42](https://github.com/successkrisz/effect-packages/pull/42) [`228ea8f`](https://github.com/successkrisz/effect-packages/commit/228ea8f8d909b048d2e2853c23b72b49e91ac0a0) Thanks [@successkrisz](https://github.com/successkrisz)! - `UnauthorizedError` is now a `Schema.TaggedError` class, so it can be encoded and decoded with Schema. Its tag stays `LambdaUnauthorizedError`.

## 1.0.0

### Major Changes

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`2ea4f38`](https://github.com/successkrisz/effect-packages/commit/2ea4f382a138ff389fa54c19cf4554c598186a15) Thanks [@successkrisz](https://github.com/successkrisz)! - Support stable Effect 4.0: the `effect` peer dependency is now `^4.0.0`, and HTTP modules are imported from `effect/http` and `effect/http-api` instead of the removed `effect/unstable/*` paths.

- [#35](https://github.com/successkrisz/effect-packages/pull/35) [`9dc214f`](https://github.com/successkrisz/effect-packages/commit/9dc214f7ae486bbd3f78e9a6a6893905badcd83a) Thanks [@successkrisz](https://github.com/successkrisz)! - Align the public API with Effect v4 naming conventions.
  
  Services use compound PascalCase for acronyms and derived effects use camelCase. The previous names remain as deprecated aliases of the same values, so existing code keeps working:
  
  - `Sqs.SQSEvent`, `Sqs.SQSRecord`, `Sqs.SQSMessageBodies` → `Sqs.SqsEvent`, `Sqs.SqsRecord`, `Sqs.messageBodies`
  - `Sns.SNSEvent` → `Sns.SnsEvent`
  - `DynamoDb.DynamoDBStreamEvent`, `DynamoDb.DynamoDBRecord`, `DynamoDb.DynamoDBNewImages` → `DynamoDb.DynamoDbStreamEvent`, `DynamoDb.DynamoDbRecord`, `DynamoDb.newImages`
  - `RestApi.APIGatewayProxyEvent`, `RestApi.NormalizedAPIGatewayProxyEvent`, `RestApi.NormalizedHeaders` → `RestApi.ApiGatewayProxyEvent`, `RestApi.normalizedEvent`, `RestApi.normalizedHeaders`
  - `HttpApi.APIGatewayProxyEventV2`, `HttpApi.NormalizedAPIGatewayProxyEventV2`, `HttpApi.NormalizedHeaders` → `HttpApi.ApiGatewayProxyEventV2`, `HttpApi.normalizedEvent`, `HttpApi.normalizedHeaders`
  - `CustomAuthorizer.APIGatewayAuthorizerEvent` → `CustomAuthorizer.ApiGatewayAuthorizerEvent`
  
  Breaking changes:
  
  - Service keys follow the new names, e.g. `effect-lambda/Sqs/SQSEvent` is now `effect-lambda/Sqs/SqsEvent`. This only matters if you look services up by their string key.
  - `CustomAuthorizer.UnauthorizedError` now has the `_tag` `"LambdaUnauthorizedError"` (was `"@effect-lambda/UnauthorizedError"`). Update `Effect.catchTag` calls that match on the old string.
  - Problem+json helpers (`problem`, `clientError`, `serverError`, `badRequestFromSchemaError`) now emit RFC 9457 bodies: `type` defaults to `"about:blank"`, and `badRequestFromSchemaError` sets a `detail` and reports issues as `errors: [{ detail, pointer }]` with JSON Pointers, matching `@ballatech/effect-problem-json`.
  - `RestApi.toLambdaHandler` and `HttpApi.toLambdaHandler` turn defects into a 500 problem+json body with `type`, `title`, `status` and `detail`. The defect is now logged with `Effect.logError` before it is converted.
  - `clientError` now uses the `title` option when given; it was previously ignored.
  - The titles for 413 and 422 are now `"Content Too Large"` and `"Unprocessable Content"` (RFC 9110).
  
  Other changes:
  
  - `Sqs`, `Sns` and `DynamoDb` re-export `Handler`. Their published `toLambdaHandler` declarations previously referenced the unresolvable `aws-lambda/handler` subpath, which made consumers' handler types `any`.
  - `HttpResponse.ok` no longer requires `statusCode`; it defaults to `200` as documented.
  - Every public export has `@since` and `@category` JSDoc.
  - `package.json` is exported, and packages are published with provenance.

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`0347319`](https://github.com/successkrisz/effect-packages/commit/0347319102d29b7b6eece5ef80cf68ffeb976363) Thanks [@successkrisz](https://github.com/successkrisz)! - Update to work with effect beta.49

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`1de2850`](https://github.com/successkrisz/effect-packages/commit/1de2850126fc0be581254d486c685e9b2fc66778) Thanks [@successkrisz](https://github.com/successkrisz)! - Support Effect v4

### Patch Changes

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`740724c`](https://github.com/successkrisz/effect-packages/commit/740724c0d2fe2f18438e0b071a8890993bee60f0) Thanks [@successkrisz](https://github.com/successkrisz)! - fix broken HttpApi.schemaQueryParams

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`7923d56`](https://github.com/successkrisz/effect-packages/commit/7923d56a3962259e012d23b273f48e5bace95a38) Thanks [@successkrisz](https://github.com/successkrisz)! - Rename internal Context tag identifier strings to the deterministic format `effect-lambda/<file>/<ClassName>` (enforced by the Effect language service `deterministicKeys` rule). Affected tags:
  
  - `APIGatewayAuthorizerEvent` → `effect-lambda/CustomAuthorizer/APIGatewayAuthorizerEvent`
  - `DynamoDBStreamEvent` → `effect-lambda/DynamoDb/DynamoDBStreamEvent`
  - `DynamoDBRecord` → `effect-lambda/DynamoDb/DynamoDBRecord`
  - `APIGatewayProxyEventV2` → `effect-lambda/HttpApi/APIGatewayProxyEventV2`
  - `APIGatewayProxyEvent` → `effect-lambda/RestApi/APIGatewayProxyEvent`
  - `SNSEvent` → `effect-lambda/Sns/SNSEvent`
  - `SQSEvent` → `effect-lambda/Sqs/SQSEvent`
  - `SQSRecord` → `effect-lambda/Sqs/SQSRecord`
  - `HandlerContext` → `effect-lambda/common/HandlerContext`
  
  The exported class symbols are unchanged — consumers importing the tags (e.g. `import { SQSEvent } from 'effect-lambda/Sqs'`) are unaffected. Only code that constructed tags by the raw identifier string, or cross-module code that compared stringified tag ids, will need to update.

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`9adef95`](https://github.com/successkrisz/effect-packages/commit/9adef95551ec249f812a0d948f61f636f1f2f9bd) Thanks [@successkrisz](https://github.com/successkrisz)! - chore: fix release pipeline

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`ded75cc`](https://github.com/successkrisz/effect-packages/commit/ded75cc22292d94558955c39a83e23220ad8c330) Thanks [@successkrisz](https://github.com/successkrisz)! - Drop CommonJS output and replace tsup bundler with plain tsc compilation. Packages now emit ESM-only output with source maps and declaration maps. Source `.ts` files are included in the published package for better IDE experience.

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`64d58da`](https://github.com/successkrisz/effect-packages/commit/64d58daa9bf42671f2e6ab784613561ad64182df) Thanks [@successkrisz](https://github.com/successkrisz)! - update dev deps to effect@rc

- [#33](https://github.com/successkrisz/effect-packages/pull/33) [`a91b9bd`](https://github.com/successkrisz/effect-packages/commit/a91b9bd17ab94937103622e30d6fb9c8053730e7) Thanks [@successkrisz](https://github.com/successkrisz)! - effect@4.0.0-beta.83 support

## 1.0.0-beta.5

### Patch Changes

- [`a91b9bd`](https://github.com/successkrisz/effect-packages/commit/a91b9bd17ab94937103622e30d6fb9c8053730e7) Thanks [@successkrisz](https://github.com/successkrisz)! - chore: fix release pipeline

## 1.0.0-beta.4

### Major Changes

- Update to work with effect beta.49

- Support Effect v4

### Patch Changes

- Rename internal Context tag identifier strings to the deterministic format `effect-lambda/<file>/<ClassName>` (enforced by the Effect language service `deterministicKeys` rule). Affected tags:
  
  - `APIGatewayAuthorizerEvent` → `effect-lambda/CustomAuthorizer/APIGatewayAuthorizerEvent`
  - `DynamoDBStreamEvent` → `effect-lambda/DynamoDb/DynamoDBStreamEvent`
  - `DynamoDBRecord` → `effect-lambda/DynamoDb/DynamoDBRecord`
  - `APIGatewayProxyEventV2` → `effect-lambda/HttpApi/APIGatewayProxyEventV2`
  - `APIGatewayProxyEvent` → `effect-lambda/RestApi/APIGatewayProxyEvent`
  - `SNSEvent` → `effect-lambda/Sns/SNSEvent`
  - `SQSEvent` → `effect-lambda/Sqs/SQSEvent`
  - `SQSRecord` → `effect-lambda/Sqs/SQSRecord`
  - `HandlerContext` → `effect-lambda/common/HandlerContext`
  
  The exported class symbols are unchanged — consumers importing the tags (e.g. `import { SQSEvent } from 'effect-lambda/Sqs'`) are unaffected. Only code that constructed tags by the raw identifier string, or cross-module code that compared stringified tag ids, will need to update.

- Drop CommonJS output and replace tsup bundler with plain tsc compilation. Packages now emit ESM-only output with source maps and declaration maps. Source `.ts` files are included in the published package for better IDE experience.

- [#30](https://github.com/successkrisz/effect-packages/pull/30) [`a91b9bd`](https://github.com/successkrisz/effect-packages/commit/a91b9bd17ab94937103622e30d6fb9c8053730e7) Thanks [@github-actions](https://github.com/apps/github-actions)! - update dev deps to effect@rc

- effect@4.0.0-beta.83 support

## 1.0.0-beta.3

### Patch Changes

- [`a91b9bd`](https://github.com/successkrisz/effect-packages/commit/a91b9bd17ab94937103622e30d6fb9c8053730e7) Thanks [@successkrisz](https://github.com/successkrisz)! - effect@4.0.0-beta.83 support

## 1.0.0-beta.2

### Major Changes

- [`0347319`](https://github.com/successkrisz/effect-packages/commit/0347319102d29b7b6eece5ef80cf68ffeb976363) - Update to work with effect beta.49

## 1.0.0-beta.1

### Patch Changes

- [#20](https://github.com/successkrisz/effect-packages/pull/20) [`ded75cc`](https://github.com/successkrisz/effect-packages/commit/ded75cc22292d94558955c39a83e23220ad8c330) Thanks [@github-actions](https://github.com/apps/github-actions)! - Drop CommonJS output and replace tsup bundler with plain tsc compilation. Packages now emit ESM-only output with source maps and declaration maps. Source `.ts` files are included in the published package for better IDE experience.

## 1.0.0-beta.0

### Major Changes

- [`1de2850`](https://github.com/successkrisz/effect-packages/commit/1de2850126fc0be581254d486c685e9b2fc66778) - Support Effect v4

## 0.5.2

### Patch Changes

- [`2fbce66`](https://github.com/successkrisz/effect-packages/commit/2fbce66d657e910a04a7f908cea4c68b8cbd7234) Thanks [@successkrisz](https://github.com/successkrisz)! - fix: HttpResponse types

## 0.5.1

### Patch Changes

- [`247af83`](https://github.com/successkrisz/effect-packages/commit/247af83d1ccc0dad188d4628e03af46a339d39a2) Thanks [@successkrisz](https://github.com/successkrisz)! - fix: lambda response body can't be undefined

## 0.5.0

### Minor Changes

- [#12](https://github.com/successkrisz/effect-packages/pull/12) [`c4414ec`](https://github.com/successkrisz/effect-packages/commit/c4414ecfd9782afb96ba1b5296460694a465b25c) Thanks [@successkrisz](https://github.com/successkrisz)! - feat: add HttpResponse

## 0.4.2

### Patch Changes

- [`044f2c3`](https://github.com/successkrisz/effect-packages/commit/044f2c3b306bed73fde68838a7afabac814c2f09) Thanks [@successkrisz](https://github.com/successkrisz)! - chore: use reusable tsconfig and biome settings

## 0.4.1

### Patch Changes

- [`23b9d65`](https://github.com/successkrisz/effect-packages/commit/23b9d65294ab0e0d8ded1f829c5ea1e3c8edb151) Thanks [@successkrisz](https://github.com/successkrisz)! - chore: add cjs exports and remove ts namespace

## 0.4.0

### Minor Changes

- [`3b0fb7f`](https://github.com/successkrisz/effect-packages/commit/3b0fb7f04d2375f4dee4bb09cc3bd8642e2261ec) Thanks [@successkrisz](https://github.com/successkrisz)! - fix: export HandlerContext

- [`4aaf96e`](https://github.com/successkrisz/effect-packages/commit/4aaf96ea20a6d3e9d443cf980975f24b43d0fc36) Thanks [@successkrisz](https://github.com/successkrisz)! - chore: add cjs exports and remove ts namespace

## 0.3.1

### Patch Changes

- [`f678a30`](https://github.com/successkrisz/effect-packages/commit/f678a30aeb7b197498fd528b9482e51e3562dd28) Thanks [@successkrisz](https://github.com/successkrisz)! - fix: export common types

## 0.3.0

### Minor Changes

- [`0f9c083`](https://github.com/successkrisz/effect-packages/commit/0f9c083904ed3ea56236a591218ed59028007b86) Thanks [@successkrisz](https://github.com/successkrisz)! - feat: add http api handler

## 0.2.2

### Patch Changes

- [`7420d16`](https://github.com/successkrisz/effect-packages/commit/7420d160e4c8f3ca8a568f467d8c64f60df1b421) Thanks [@successkrisz](https://github.com/successkrisz)! - chore: re-export aws-lambda types from every exported entrypoint

## 0.2.1

### Patch Changes

- [`77df4cc`](https://github.com/successkrisz/effect-packages/commit/77df4ccaa268c558757e7a8fe0646277def80aa8) Thanks [@successkrisz](https://github.com/successkrisz)! - chore: re-export aws-lambda types used

- [`72b632c`](https://github.com/successkrisz/effect-packages/commit/72b632ce5b9463a72a287887cf68ce5916b1ffd9) Thanks [@successkrisz](https://github.com/successkrisz)! - docs: update jsdocs

### Minor Changes

- [`f129638`](https://github.com/successkrisz/effect-packages/commit/f12963823ae21a853aed64ea73c21f0365cb1519) Thanks [@successkrisz](https://github.com/successkrisz)! - feat: support shared layer across invocations via managed runtime

## [0.0.15](https://github.com/successkrisz/effect-lambda/compare/v0.0.14...v0.0.15) (2025-04-23)

### Features

- add makeToHandler ([e635785](https://github.com/successkrisz/effect-lambda/commit/e63578511c61cc838f8b81110c3bedf2ee0ed89d))

### Bug Fixes

- **RestApi:** parse +json content-type correctly ([3405458](https://github.com/successkrisz/effect-lambda/commit/34054586207fe0a1aedbdcd01cb7663e6682d20b))

## [0.0.14](https://github.com/successkrisz/effect-lambda/compare/v0.0.13...v0.0.14) (2024-10-23)

### Features

- update to effect@3.10.1 and remove dependency on schema ([9780ea8](https://github.com/successkrisz/effect-lambda/commit/9780ea858c31286ba9c7ebe0c9b84ad80192a564))

## [0.0.13](https://github.com/successkrisz/effect-lambda/compare/v0.0.12...v0.0.13) (2024-10-17)

## [0.0.12](https://github.com/successkrisz/effect-lambda/compare/v0.0.11...v0.0.12) (2024-10-17)

### Bug Fixes

- clean up packaging step ([1c57308](https://github.com/successkrisz/effect-lambda/commit/1c573084918a29bd35ed6665ead86ea6cc95aa60))

## [0.0.11](https://github.com/successkrisz/effect-lambda/compare/v0.0.10...v0.0.11) (2024-10-16)

### Features

- **RestApi:** move body parsing to schemaBodyJson ([0a40e56](https://github.com/successkrisz/effect-lambda/commit/0a40e563e8472a8e2cb004c016dce508189efd18))

## [0.0.10](https://github.com/successkrisz/effect-lambda/compare/v0.0.9...v0.0.10) (2024-10-14)

### Bug Fixes

- **RestApi:** return json error bodies ([f80f8c5](https://github.com/successkrisz/effect-lambda/commit/f80f8c515284821c66108cc4c2a757b7e3dc2a7d))

## [0.0.9](https://github.com/successkrisz/effect-lambda/compare/v0.0.8...v0.0.9) (2024-10-13)

### Bug Fixes

- add dist to lib/npm ignore ([19c6003](https://github.com/successkrisz/effect-lambda/commit/19c60038a1b54879f9a530d1de774f665eeb298e))

## [0.0.8](https://github.com/successkrisz/effect-lambda/compare/v0.0.7...v0.0.8) (2024-10-13)

### Bug Fixes

- export namespacing ([3f94f41](https://github.com/successkrisz/effect-lambda/commit/3f94f415ff1812be83b2412cd995f6728389b9ee))

## [0.0.7](https://github.com/successkrisz/effect-lambda/compare/v0.0.6...v0.0.7) (2024-10-13)

### Bug Fixes

- exclude docs from release artifact ([ce86588](https://github.com/successkrisz/effect-lambda/commit/ce865882cfb74a61a3bcb68631a17a46d3166014))

## [0.0.6](https://github.com/successkrisz/effect-lambda/compare/v0.0.5...v0.0.6) (2024-10-12)

### Features

- add requestAuthorizer lambda ([7a177f7](https://github.com/successkrisz/effect-lambda/commit/7a177f7477aad3d73208182f5504f8aa5a957961))
- add snsHandler ([9667b59](https://github.com/successkrisz/effect-lambda/commit/9667b591a9cb2c9e153210c030a5f77e9af5129a))
- change export namespaces ([d9e5604](https://github.com/successkrisz/effect-lambda/commit/d9e560475eda2563c954c2b053301935b7045778))

## [0.0.5](https://github.com/successkrisz/effect-lambda/compare/v0.0.4...v0.0.5) (2024-10-10)

### Features

- **sqs:** add recordProcessorAdapter ([0f74bd6](https://github.com/successkrisz/effect-lambda/commit/0f74bd6e52f643af5dcc730242e8421728974916))

## [0.0.4](https://github.com/successkrisz/effect-lambda/compare/v0.0.3...v0.0.4) (2024-10-09)

### Features

- add dynamodb stream event handler ([6b41747](https://github.com/successkrisz/effect-lambda/commit/6b417470928b8a7ad7dc82696c4035a61e48cc56))
- **apigatewayproxyhandler:** remove responseMapper param ([6a0736f](https://github.com/successkrisz/effect-lambda/commit/6a0736f9dc4531eb7bb27865542e08a8e0b8c466))

## [0.0.3](https://github.com/successkrisz/effect-lambda/compare/v0.0.2...v0.0.3) (2024-10-07)

### Features

- add applyMiddleware util and helmet support ([ba6132e](https://github.com/successkrisz/effect-lambda/commit/ba6132e28fbe8014909f3603de2d6c679a8b1ace))

## [0.0.2](https://github.com/successkrisz/effect-lambda/compare/v0.0.1...v0.0.2) (2024-10-07)

### Features

- add utilities to decode the body, path params and query params ([27d8fbd](https://github.com/successkrisz/effect-lambda/commit/27d8fbd869817efb9eda70ac4a1265b74df5f34f))

### Bug Fixes

- **apigw:** api gatway handler should return 400 on invalid json payload ([c968ae4](https://github.com/successkrisz/effect-lambda/commit/c968ae4ef039c15572ff4ebada9f60466803a834))

## [0.0.1](https://github.com/successkrisz/effect-lambda/compare/v0.0.0...v0.0.1) (2024-09-26)

### Bug Fixes

- npm release ([9d6e59d](https://github.com/successkrisz/effect-lambda/commit/9d6e59d9f9d7216d74d276e743b936a1407b5a80))

## 0.0.0 (2024-09-26)

### Features

- apigw@1 and sqs handlers ([f0bdc68](https://github.com/successkrisz/effect-lambda/commit/f0bdc68c9731581aca4cdafbcf5182a844606f21))

### Bug Fixes

- add effect as peer dependency ([02d3447](https://github.com/successkrisz/effect-lambda/commit/02d344796615399818eadb53051aba37214adc91))
