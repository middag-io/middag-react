# Changelog

## [2.0.0-rc.4](https://github.com/middag-io/middag-react/compare/ui-contracts-v2.0.0-rc.3...ui-contracts-v2.0.0-rc.4) (2027-01-02)


### Documentation

* fix the entry files and say what the guides left out ([a691e6b](https://github.com/middag-io/middag-react/commit/a691e6b02eda41d83bab00734edeab19c3dc1080)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* fix the examples that do not work and say what the guides left out ([a8bd491](https://github.com/middag-io/middag-react/commit/a8bd4914066d62ca4a7cf3bc851bcf3d6302d8b5))

## [2.0.0-rc.3](https://github.com/middag-io/middag-react/compare/ui-contracts-v2.0.0-rc.2...ui-contracts-v2.0.0-rc.3) (2027-01-01)


### ⚠ BREAKING CHANGES

* **contracts:** pageContractSchemaCore, fragmentSchemaCore, sharedPropsSchemaCore and pagePropsSchemaCore are gone from @middag-io/ui-contracts. Use PageContractSchema, FragmentSchema, SharedPropsSchema and PagePropsSchema.
* **contracts:** NotificationLevel no longer lists `error`; use `danger`.

### Features

* **actions:** open a panel action on the record it names, or as a fixed resource (UI-006) ([c462727](https://github.com/middag-io/middag-react/commit/c462727ab6dbee462ee6082ac540298b048f5af4))
* **contract:** read middag-io/ui 2.0.0-rc.16, with a key in every label ([9c70799](https://github.com/middag-io/middag-react/commit/9c70799f89efea7f67a6c163f98b22dce2f5aef5))
* **contracts:** drop the second names of the four root schemas ([c0b05c7](https://github.com/middag-io/middag-react/commit/c0b05c7d480d88f4c047c8e17e2d70b30a76bcb3)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **contracts:** mirror the middag-php-ui v2.0.0-rc.18 schemas ([88d4c2a](https://github.com/middag-io/middag-react/commit/88d4c2a0ddc8b54092f5c520ccb6da4de30db0f3)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **contracts:** mirror the panel target keys of UI-006 ([76b5fe0](https://github.com/middag-io/middag-react/commit/76b5fe077166f39996d10ef7741fd00aa408a2b4))
* **contracts:** read the danger notification level of middag-php-ui v2.0.0-rc.12 ([8bb82af](https://github.com/middag-io/middag-react/commit/8bb82af6a3254e34d0bab2096a4aeeea736a5254)), closes [#229](https://github.com/middag-io/middag-react/issues/229)


### Bug Fixes

* **contracts:** name the released tag as the source, not the pull request ([84a7dd8](https://github.com/middag-io/middag-react/commit/84a7dd8163d5033635310fd52a1106888fbc0f99))


### Documentation

* teach only what exists and drop codes that say nothing to the reader ([60815d9](https://github.com/middag-io/middag-react/commit/60815d95f7becf0c9777773f574542f7123dcccd)), closes [#293](https://github.com/middag-io/middag-react/issues/293)

## [2.0.0-rc.2](https://github.com/middag-io/middag-react/compare/ui-contracts-v2.0.0-rc.1...ui-contracts-v2.0.0-rc.2) (2026-12-16)


### ⚠ BREAKING CHANGES

* **actions:** drop the route target kind and refuse an action with no URL

### Features

* **actions:** drop the route target kind and refuse an action with no URL ([22ac5b0](https://github.com/middag-io/middag-react/commit/22ac5b03f35ad88e087c52d1a92a9a3c1beab466))

## [2.0.0-rc.1](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.10.0...ui-contracts-v2.0.0-rc.1) (2026-12-15)


### Miscellaneous

* cut the first 2.0 release candidate ([9eb7135](https://github.com/middag-io/middag-react/commit/9eb713587e5f692e61e9f6300f7266cc27f36dc2))

## [0.10.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.9.0...ui-contracts-v0.10.0) (2026-12-12)


### Features

* **ui-contracts:** mirror middag-io/ui v2.0.0-rc.9 ([5c5f325](https://github.com/middag-io/middag-react/commit/5c5f32529deb8bda31a594326d786f7ceb26804d))
* **ui-contracts:** mirror php-ui v2.0.0-rc.9 ([38d3071](https://github.com/middag-io/middag-react/commit/38d3071abc7489a23a009642d7bd05b96f014b1a))


### Bug Fixes

* **contracts:** state that rc.9 dense_table key restrictions now reject pages client-side ([ce42c84](https://github.com/middag-io/middag-react/commit/ce42c844c3842cd03ccef6ba04c46522d4f735b4))

## [0.9.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.8.0...ui-contracts-v0.9.0) (2026-12-04)


### Features

* **ui-contracts:** mirror middag-io/ui v2.0.0-rc.8 ([c047ad9](https://github.com/middag-io/middag-react/commit/c047ad9d3f7780b72b309774e40ba8f1c88344e6))


### Bug Fixes

* **contracts-codegen:** emit exclusive bounds and keep identifiers beside a $ref ([bdb5c17](https://github.com/middag-io/middag-react/commit/bdb5c176c59646b9931752e83022b0971efd3f71))

## [0.8.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.7.0...ui-contracts-v0.8.0) (2026-12-04)


### ⚠ BREAKING CHANGES

* **ui-contracts:** hosts must send the camelCase keys and flash lists.

### Features

* **ui-contracts:** mirror middag-io/ui v2.0.0-rc.7 ([21edeb1](https://github.com/middag-io/middag-react/commit/21edeb1756225094597f15962c46be8e21a0b6d0))
* **ui-contracts:** mirror the php-ui wire contract with camelCase keys and flash lists ([1ec2f9d](https://github.com/middag-io/middag-react/commit/1ec2f9d11bc27f4e4e52ed33db0a80b77d2c701b))

## [0.7.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.6.0...ui-contracts-v0.7.0) (2026-12-03)


### Features

* **ui-contracts:** mirror the middag-php-ui v2.0.0-rc.5 schemas ([cd911fc](https://github.com/middag-io/middag-react/commit/cd911fc5351b4e6bb0cc6a4c34c1198243c46a93))

## [0.6.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.5.0...ui-contracts-v0.6.0) (2026-12-03)


### Features

* **contracts-codegen:** accept a listed compat break for an exact producer tag and report removed conditionals as relaxations ([1b80528](https://github.com/middag-io/middag-react/commit/1b805287ec9c639798d9fa010e585d72ac68a801))
* **contracts:** publish the wire schemas at their versioned ids ([1a625a0](https://github.com/middag-io/middag-react/commit/1a625a00797508e0bdabc3802d6106e9d21486d8))
* **ui-contracts:** mirror middag-io/ui v2.0.0-rc.3 with the page props schema ([6174a2e](https://github.com/middag-io/middag-react/commit/6174a2e9cb070c5e4d472bc050a9e7e21be20e7e))


### Bug Fixes

* **contracts-codegen:** keep sibling properties and typed payloads of a conditional allOf ([fd13245](https://github.com/middag-io/middag-react/commit/fd13245bb035d9c9fbb8d2458127473c0a3926a0))
* **ui-contracts:** mirror the middag-php-ui v2.0.0-rc.4 schemas ([3130fd9](https://github.com/middag-io/middag-react/commit/3130fd9e5aac0745b382a1c2fc8552d9cd0e49da))

## [0.5.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.4.0...ui-contracts-v0.5.0) (2026-11-25)


### Features

* **ui-contracts:** mirror the middag-php-ui v2.0.0-rc.2 schemas ([008c6ea](https://github.com/middag-io/middag-react/commit/008c6ea281665ba4d27e6f38117cd020b5e4712c))


### Bug Fixes

* **ui-contracts:** list the rc.2 block data enums as open enums ([2e10ebf](https://github.com/middag-io/middag-react/commit/2e10ebf12af64ae5c3d1246ca2826f1062f4f9ba))

### Consumer impact

- Mirrors the middag-php-ui `v2.0.0-rc.2` schemas: additive only (contract compat: 37 definitions added, `PageContract.help` and `PageContract.inspector` added as optional, 0 breaking). Existing types are unchanged.
- New generated types for the block payloads (`*BlockData` and their nested shapes, `EmptyStateDef`, `ConditionalAction`) and new open enums (`CardGridVariant`, `DeltaDirection`, `StatusStripTone`, `EmptyStateVariant`, `TimestampFormat`, `StatusIntent`, `ConditionalActionVariant`), typed as known values or any string.

## [0.4.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.3.0...ui-contracts-v0.4.0) (2026-11-24)


### ⚠ BREAKING CHANGES

* **contracts:** 'PageResources' is no longer exported and the page contract has no 'resources'. 'FormErrors' now accepts rich messages inside lists and 'errors' may be a 'FormErrorBags' map.

### Features

* **contracts:** adopt the middag-php-ui 1.14.0 contract ([0dfebb7](https://github.com/middag-io/middag-react/commit/0dfebb7a5c263ea98c47006a0473fc1a6115918d))

## [0.3.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.2.0...ui-contracts-v0.3.0) (2026-11-23)


### ⚠ BREAKING CHANGES

* **contracts:** the page contract version is '2'. 'PageResources' no longer has 'user', 'capabilities' or 'preferences'. 'SharedPropsAuth', 'SharedPropsTheme', 'SharedPropsFlash' and 'NavigationTreePayload' are now 'SharedAuth', 'SharedTheme', 'FlashMessages' and 'NavigationTree', with no alias. 'NavigationEntityType' is gone and 'registerEntityIcon' takes a string. 'auth.id' is a string, 'email', 'theme', 'locale' and 'navigation' are optional, 'flash.toast', 'version', 'theme.brandColor', 'theme.inherit' and 'drilldownStack' are gone. 'useAuth().user.id' is a string.

### Features

* **contracts:** adopt the middag-php-ui 1.13.0 contract ([cadddcd](https://github.com/middag-io/middag-react/commit/cadddcdaefda90b6bf7bdaa469cb27bd67e7ff14))


### Documentation

* **ui-contracts:** explain open and control enums ([f5c4f25](https://github.com/middag-io/middag-react/commit/f5c4f2529bf170165be51083ebe823b64366cf96))

## [0.2.0](https://github.com/middag-io/middag-react/compare/ui-contracts-v0.1.0...ui-contracts-v0.2.0) (2026-11-23)


### Features

* **ui-contracts:** accept richtext, time, autocomplete and translatable or null section labels ([25f8d72](https://github.com/middag-io/middag-react/commit/25f8d72a236659a565fadbf51f49d566222176b3))


### Bug Fixes

* **ui-contracts:** mirror the released middag-php-ui v1.11.0 schemas ([4b01e47](https://github.com/middag-io/middag-react/commit/4b01e47011470c81b8eb83b8c46c2fff196a442c))
* **ui-contracts:** replace the enum catch with open enums for presentational values ([65cdc00](https://github.com/middag-io/middag-react/commit/65cdc0052facc85f0bc77000a86d67a7820d278e))

## 0.1.0 (2026-11-19)


### Features

* **ui-contracts:** add the @middag-io/ui-contracts package ([4609d30](https://github.com/middag-io/middag-react/commit/4609d30fe818c2de07d7addda4af29ae62a906a7))


### Refactoring

* **contracts:** generate the wire contract through @middag-io/ui-contracts ([a77f9ff](https://github.com/middag-io/middag-react/commit/a77f9ff4588489534f617b7594ff89042c132b59))

### Consumer impact

Presentational enums (`ActionIntent`, `NotificationLevel`, `ThemeMode`, `ValueFormat`, `ColumnVariant`, `FilterType`, `ChartType`, `FormComponent`, `FieldType`) now accept an unknown string and keep its raw value (the TypeScript type adds `(string & {})`); control enums stay strict. The package also accepts the `richtext`, `time` and `autocomplete` form components.
