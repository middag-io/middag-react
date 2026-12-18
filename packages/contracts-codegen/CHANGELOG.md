# Changelog

## [0.6.1](https://github.com/middag-io/middag-react/compare/ui-contracts-codegen-v0.6.0...ui-contracts-codegen-v0.6.1) (2026-12-18)


### Bug Fixes

* **contracts:** name the released tag as the source, not the pull request ([c1669f9](https://github.com/middag-io/middag-react/commit/c1669f9bb525ef212a0fea392a1fa0ed81750d97))
* **contracts:** name the released tag as the source, not the pull request ([84a7dd8](https://github.com/middag-io/middag-react/commit/84a7dd8163d5033635310fd52a1106888fbc0f99))

## [0.6.0](https://github.com/middag-io/middag-react/compare/ui-contracts-codegen-v0.5.0...ui-contracts-codegen-v0.6.0) (2026-12-12)


### Features

* **contracts-codegen:** support a guarded if/then that refines a branch property ([d931d17](https://github.com/middag-io/middag-react/commit/d931d17f34b56fd6abb43935ca15ae11c2ea7f6c))
* **ui-contracts:** mirror php-ui v2.0.0-rc.9 ([38d3071](https://github.com/middag-io/middag-react/commit/38d3071abc7489a23a009642d7bd05b96f014b1a))


### Bug Fixes

* **contracts-codegen:** allowlist the if/then shapes the emitter translates and throw on the rest ([456376a](https://github.com/middag-io/middag-react/commit/456376a23c7dda2bda98c7f3fef3d689a2858c6e))
* **contracts-codegen:** refuse unrequired discriminators, overlapping items, then.required and an untyped discriminator ([61f88fd](https://github.com/middag-io/middag-react/commit/61f88fd012f2dc2f111c3cc7599297f0fe6e5226))
* **contracts-codegen:** throw on mixed constraint-only then properties and non-scalar guard consts ([64b6eb9](https://github.com/middag-io/middag-react/commit/64b6eb9036386f77e6eccd53928f423c110f6b31))

## [0.5.0](https://github.com/middag-io/middag-react/compare/ui-contracts-codegen-v0.4.0...ui-contracts-codegen-v0.5.0) (2026-12-04)


### Features

* **contracts-codegen:** read a $ref with sibling properties as an intersection ([3f88fc3](https://github.com/middag-io/middag-react/commit/3f88fc3fb6fa006488cad9cac015be0baabcd6f0))


### Bug Fixes

* **contracts-codegen:** emit exclusive bounds and keep identifiers beside a $ref ([bdb5c17](https://github.com/middag-io/middag-react/commit/bdb5c176c59646b9931752e83022b0971efd3f71))

## [0.4.0](https://github.com/middag-io/middag-react/compare/ui-contracts-codegen-v0.3.1...ui-contracts-codegen-v0.4.0) (2026-12-04)


### Features

* **contracts-codegen:** fail closed on an enum without x-enum-policy and report policy changes ([618e1af](https://github.com/middag-io/middag-react/commit/618e1af1b68ca79faba5360b1beeaba30b488b86))
* **contracts-codegen:** report a new value of a control enum as a break in the compat gate ([8eadfca](https://github.com/middag-io/middag-react/commit/8eadfca8fc1f15f8e37fac161280305a37ac07a5))
* **contracts-codegen:** run the producer conformance vectors and report widened types and new oneOf/anyOf alternatives as breaks ([3166661](https://github.com/middag-io/middag-react/commit/3166661d25dde93b9c9f4b1b43ed386b2c3cff3d))

## [0.3.1](https://github.com/middag-io/middag-react/compare/ui-contracts-codegen-v0.3.0...ui-contracts-codegen-v0.3.1) (2026-12-03)


### Bug Fixes

* **contracts-codegen:** emit minItems as the non-empty tuple in recursive defs ([d107cb3](https://github.com/middag-io/middag-react/commit/d107cb347ba1cfb8663a96c8be6c55b9efcc9506))

## [0.3.0](https://github.com/middag-io/middag-react/compare/ui-contracts-codegen-v0.2.0...ui-contracts-codegen-v0.3.0) (2026-12-03)


### Features

* **contracts-codegen:** accept a listed compat break for an exact producer tag and report removed conditionals as relaxations ([1b80528](https://github.com/middag-io/middag-react/commit/1b805287ec9c639798d9fa010e585d72ac68a801))
* **contracts-codegen:** leave provisional definitions out of the compat gate ([d8d2624](https://github.com/middag-io/middag-react/commit/d8d262439364ef428372c017515f4004c6ea10c2))


### Bug Fixes

* **contracts-codegen:** compare a schema the base mirror does not have yet as additions ([434ccac](https://github.com/middag-io/middag-react/commit/434ccacdcdaa645269e7cad8c52e1d02a52babcf))
* **contracts-codegen:** emit the empty tuple in every def a recursive def reaches ([bc36b44](https://github.com/middag-io/middag-react/commit/bc36b44cdea1bcc18eb44e29ee5aecf9512bb95e))
* **contracts-codegen:** keep sibling properties and typed payloads of a conditional allOf ([e49d842](https://github.com/middag-io/middag-react/commit/e49d8425dd4915ace1f9d13998a9d7c886d97a94))
* **contracts-codegen:** quote the fallback refine message as a JSON string ([81f9688](https://github.com/middag-io/middag-react/commit/81f968861d4043e62913b6bf1e46a81f21841d23))
* **contracts-codegen:** read the base schema list and refuse a removed schema ([86c239d](https://github.com/middag-io/middag-react/commit/86c239db7b0a172c0f2895b5040da5a306874cae))
* **contracts-codegen:** reject a conditional whose base discriminator is not a free string ([7e3f75e](https://github.com/middag-io/middag-react/commit/7e3f75e5efbe161acbb2b1ea55c47008bc550987))

## [0.2.0](https://github.com/middag-io/middag-react/compare/ui-contracts-codegen-v0.1.1...ui-contracts-codegen-v0.2.0) (2026-11-24)


### Features

* **contracts-codegen:** refuse wire breaks only from a 2.0.0-rc.1 producer on ([baee0ed](https://github.com/middag-io/middag-react/commit/baee0edeca2ee2be74ae47bfbe1905a67cfd10af))


### Bug Fixes

* **contracts-codegen:** close the gaps in the release-candidate gate ([ba83a2f](https://github.com/middag-io/middag-react/commit/ba83a2fd8e05f91d9254d7316311609f05391e2e))

## [0.1.1](https://github.com/middag-io/middag-react/compare/ui-contracts-codegen-v0.1.0...ui-contracts-codegen-v0.1.1) (2026-11-23)


### Bug Fixes

* **ui-contracts:** replace the enum catch with open enums for presentational values ([65cdc00](https://github.com/middag-io/middag-react/commit/65cdc0052facc85f0bc77000a86d67a7820d278e))

## 0.1.0 (2026-11-19)


### Features

* **contracts-codegen:** add the @middag-io/ui-contracts-codegen package ([7b052a9](https://github.com/middag-io/middag-react/commit/7b052a9df782a1850a356bfea74ff0e77e603b70))
* **contracts-codegen:** add the @middag-io/ui-contracts-codegen package ([58a1329](https://github.com/middag-io/middag-react/commit/58a1329cb8d04725c403f07edc2a736f24b82c3a))

### Consumer impact

The generator reads an `openEnums` list from `contracts.config.json`; those enums emit a union of the strict enum and `z.string()`. Other enums are unchanged.
