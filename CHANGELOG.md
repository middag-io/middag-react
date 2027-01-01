# Changelog

## [2.0.0-rc.8](https://github.com/middag-io/middag-react/compare/v2.0.0-rc.7...v2.0.0-rc.8) (2027-01-01)


### ⚠ BREAKING CHANGES

* **blocks:** a block inside a tab now shows its title and subtitle, as the blocks of a layout do. A title that was there only to name the block in the data now appears on the screen, unless it repeats the name of the tab.
* **form:** the pattern of a field and of a matches condition is read with the v flag, as the server reads it. A condition such as a\-b, [(] or [a-] has to be written again: see UPGRADING.md of middag-io/framework.
* **blocks:** a block of your own that already draws block.title shows it twice until it sets Component.drawsTitle = true, and a block that got a title and did not show it now shows it.
* **theme:** ThemeId and THEME_IDS have two names. THEME_CLASSES and THEME_SIDEBAR_DIMS leave: read className and sidebar from getThemes() or getThemeOverrides(). ThemeOverrides has className and sidebar.
* **contracts:** PageAction is now Action. ActionBase, ExecutableAction, ActionMethod, FormFieldEntityOption, SimpleFormField and the 24 other *FormField types are gone from the entry. Extract with a single component of a shared branch is never: name all of them.
* **card-grid:** a card grid with variant store or connector draws the common
* **contracts:** pageContractSchema no longer declares resources.
* **contracts:** pageContractSchemaCore, fragmentSchemaCore, sharedPropsSchemaCore and pagePropsSchemaCore are gone from @middag-io/ui-contracts. Use PageContractSchema, FragmentSchema, SharedPropsSchema and PagePropsSchema.
* **shell:** a logoutUrl loose in the shared props is not read, so the user menu has no sign out item. Send it as auth.logoutUrl.
* **notifications:** a notification with level error shows the info toast, as any level the contract does not have. The contract name is danger. The error key of the flash is another field and does not change.
* **actions:** an action without target does nothing, and a request target needs endpoint. ResolvableAction carries only target.
* **panel:** `EditablePanelConfig.descriptor` is gone. A page that put the form inside `editablePanel` serves it at `editablePanel.endpoint`.
* **cli:** `middag-react init` is gone. Use `npx create-middag-ui`.

### Features

* **actions:** read only the target of an action ([1a68601](https://github.com/middag-io/middag-react/commit/1a686018f64fd60a411d013f73232512ac13b349)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **blocks:** draw the title and subtitle of a block in every layout ([903dd2b](https://github.com/middag-io/middag-react/commit/903dd2bf76ce9ecd42bfece22d01887d4b609b98))
* **blocks:** draw the title and the subtitle of a block in every layout ([d10a314](https://github.com/middag-io/middag-react/commit/d10a3149a49217b89fb29768064ffa73bcfbdbaa)), closes [#292](https://github.com/middag-io/middag-react/issues/292)
* **blocks:** say what the block titles change for a block of your own ([d682d8b](https://github.com/middag-io/middag-react/commit/d682d8b6bf162804240373da034095cc14ca6f7d)), closes [#292](https://github.com/middag-io/middag-react/issues/292)
* **blocks:** show the title and subtitle of a block inside a tab ([e79d18f](https://github.com/middag-io/middag-react/commit/e79d18f92980244f067bdd5bdfd21ec98be79242))
* **card-grid:** draw every card as the common card ([91cc8d9](https://github.com/middag-io/middag-react/commit/91cc8d9b84e0d85571ba3df2536accd3c1e3c314)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **cli:** remove the init command and the codemod of 0.7.0 ([ccc80d3](https://github.com/middag-io/middag-react/commit/ccc80d3eeb3d403aeb6a96ddef75ecb81f67a318)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **contracts:** drop the resources override of the page schema ([849aaed](https://github.com/middag-io/middag-react/commit/849aaed622ba93c55d5d4705ccc84fb858ce2280)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **contracts:** drop the second names of the four root schemas ([c0b05c7](https://github.com/middag-io/middag-react/commit/c0b05c7d480d88f4c047c8e17e2d70b30a76bcb3)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **contracts:** mirror the middag-php-ui v2.0.0-rc.18 schemas ([88d4c2a](https://github.com/middag-io/middag-react/commit/88d4c2a0ddc8b54092f5c520ccb6da4de30db0f3)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **contracts:** one name for each type of the contract ([7f89f92](https://github.com/middag-io/middag-react/commit/7f89f920cdf83e9d80b212159b79a4ed9e513e87)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **example:** the fetch connector follows the rules of a session that ended ([09c9e51](https://github.com/middag-io/middag-react/commit/09c9e51595b7441daafd7377c3e327c7848aadb7))
* **form:** read a character as the server does, in a pattern, a size and a condition ([e050dac](https://github.com/middag-io/middag-react/commit/e050dacafbed75b726c7e224ec2490f76c4b0063))
* **form:** read a character as the server does, in a pattern, a size and a condition ([f4a9227](https://github.com/middag-io/middag-react/commit/f4a9227e8c5a7cca1995d22dff4e8ae13fdad8da))
* **form:** say what a pattern and a date range do not read any more ([16b4e35](https://github.com/middag-io/middag-react/commit/16b4e35696b5879aff2109a0f097fb0e46e89139))
* **notifications:** drop the level error ([0e99ee4](https://github.com/middag-io/middag-react/commit/0e99ee40023323b24a0bda9b79411ded715b1954)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **panel:** take the descriptor out of the editable panel config ([1c6c549](https://github.com/middag-io/middag-react/commit/1c6c5492e28eff1fd265a9d2edf8d166e208de7d)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **session:** a notice when the session may have ended, and no save before knowing who is signed in ([199b6c0](https://github.com/middag-io/middag-react/commit/199b6c0558a7c1c7c1312404a641ef572f99057a))
* **session:** a notice when the session may have ended, and no save before knowing who is signed in ([bbec518](https://github.com/middag-io/middag-react/commit/bbec51804a43043923e2bb10bd23bcea7df60559))
* **session:** no part loads again while the notice is there, so nothing of another person comes to the screen ([b1970c9](https://github.com/middag-io/middag-react/commit/b1970c99360264fe89ab262d2ff54aac9da78fa9))
* **session:** the requests outside the connector also stop while the notice is there ([555a37b](https://github.com/middag-io/middag-react/commit/555a37b1003e0d5df0ffda23d77f7111975bed4c))
* **shell:** read the logout URL only from auth.logoutUrl ([b26d0c9](https://github.com/middag-io/middag-react/commit/b26d0c9e2dea438fc83cbdd3cb6a762bccdcb312)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **table:** draw the icon of a rich status ([069bb83](https://github.com/middag-io/middag-react/commit/069bb830acdb139e37d39421a5db55a7599be14d)), closes [#292](https://github.com/middag-io/middag-react/issues/292)
* **theme:** a registry of themes, and only the two of this package by name ([8a1481d](https://github.com/middag-io/middag-react/commit/8a1481d3781027bd4537cb0fa4998e387b56feeb)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** let a theme leave the size of each button to its place ([387d459](https://github.com/middag-io/middag-react/commit/387d4597480ac9603dff4801e4d6258e0306ab20)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** the button and the badge follow the theme ([b44d44f](https://github.com/middag-io/middag-react/commit/b44d44f2e1408336a83d67db52823ae772877abb))
* **theme:** the button and the badge follow the theme ([699eeb5](https://github.com/middag-io/middag-react/commit/699eeb5b114d2547fca20e62dfaf41064767cbd5)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** the table and the pill of a state follow the theme ([5c0a174](https://github.com/middag-io/middag-react/commit/5c0a1745bd94736be4f3bf73fcd38ebadc4722c8))
* **theme:** the table and the pill of a state follow the theme ([3a75b88](https://github.com/middag-io/middag-react/commit/3a75b883f9f39dbc654784a346edb5f2da0bb056)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** the tabs and the card follow the theme ([db434bb](https://github.com/middag-io/middag-react/commit/db434bbe66f141141b2724500ae24c4eba50d367))
* **theme:** the tabs and the card follow the theme ([8353e3c](https://github.com/middag-io/middag-react/commit/8353e3ca2c62e271255822025b54260b477b08f2)), closes [#294](https://github.com/middag-io/middag-react/issues/294)


### Bug Fixes

* **contracts:** export ActionTarget and HttpMethod from the entry ([44b7bf5](https://github.com/middag-io/middag-react/commit/44b7bf5172c199fad72f70a45daced9252a29c12)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **deps:** move js-yaml and ws past their high severity advisories ([eefc120](https://github.com/middag-io/middag-react/commit/eefc1202fba8c93f483d040513fa2c891d9c67a8))
* **example:** the address is of the page that a reload was sent to ([acf6ac6](https://github.com/middag-io/middag-react/commit/acf6ac6900bd00bb85c17faaf68c7355c4236fd0))
* **form:** close the notice of a hidden form only when there is one ([154bb3b](https://github.com/middag-io/middag-react/commit/154bb3b6b0d9f81b580cf2785cf83c97807daa59))
* **layout:** keep the numbers of a titled row aligned, and the untitled row as it was ([e422bc4](https://github.com/middag-io/middag-react/commit/e422bc42d86cc2ea5c3fa2a7dafa3d81be453160)), closes [#292](https://github.com/middag-io/middag-react/issues/292)
* **shell:** cut a long page subtitle instead of widening the page ([da3f027](https://github.com/middag-io/middag-react/commit/da3f027ebc8852e95c9010d7c7f5d0dde8e2a620))
* **shell:** cut a long page subtitle instead of widening the page ([f9da10a](https://github.com/middag-io/middag-react/commit/f9da10ac117b3294bfa115689626777adeeb356d)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* **table:** keep the host's borders of Moodle 5.3 out of the tables ([4bfa596](https://github.com/middag-io/middag-react/commit/4bfa596e8d29aab9b89a2df64959b8164eea1cdd))
* **theme:** a card without a border keeps the border color that the page asks for, in dark mode ([49ac45a](https://github.com/middag-io/middag-react/commit/49ac45a82ce91e03f92eaabff13c37bd99dd231e))
* **theme:** a card without a border keeps the border color that the page asks for, in dark mode ([19b9bc1](https://github.com/middag-io/middag-react/commit/19b9bc1fae9601493a587d79f70842f0f10e569b))
* **theme:** a readable primary badge in dark mode, with any theme and with none ([6cff3fb](https://github.com/middag-io/middag-react/commit/6cff3fbc949205e322db1bdba3055381b6344baf)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** check the class of a theme in linear time ([0393e65](https://github.com/middag-io/middag-react/commit/0393e65eb97debb5136a1804da43b562762fc883)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** freeze the list of themes, and a dark recipe that isolation keeps ([058c7f4](https://github.com/middag-io/middag-react/commit/058c7f4077312a1a2dc7a7c0d4b146659ccb0fa4)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** keep a theme's colors in dark mode with its class on the body ([12b1d09](https://github.com/middag-io/middag-react/commit/12b1d0991ecd415822bc9a0431b5ef317e4ec6c1))
* **theme:** keep the tokens of the host when its class has theme- in it ([6cad129](https://github.com/middag-io/middag-react/commit/6cad1295b39889d71abdddffd47687213b09e668)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** leave the host alone when its class has theme- in it ([327e46a](https://github.com/middag-io/middag-react/commit/327e46a053d2675b0301ad93be2b9bdefd8e3d23)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **theme:** make the text in the brand color readable ([c8703ec](https://github.com/middag-io/middag-react/commit/c8703ecac47a929af2100fa38bfc71ce80716935)), closes [#300](https://github.com/middag-io/middag-react/issues/300)
* **theme:** make the text on the brand color follow --middag-brand ([d0063f7](https://github.com/middag-io/middag-react/commit/d0063f7fd7ce6de6d2b7bfee88c23993fea78a6b)), closes [#300](https://github.com/middag-io/middag-react/issues/300)
* **theme:** readable text in the brand color, and no host lines in the tables ([ea3dbc9](https://github.com/middag-io/middag-react/commit/ea3dbc9548782289948278cff86d9edd41525bbc))
* **theme:** readable text on the brand color, and a theme's own colors in dark mode ([29178b4](https://github.com/middag-io/middag-react/commit/29178b4cadd74bb61dfc9a3c852e1bb16f8c78e3))
* **transport:** a check is for a request of the same method ([4e3f4e2](https://github.com/middag-io/middag-react/commit/4e3f4e2c63e2f5f101eaa21b895103cef3c46846))
* **transport:** a check is for one request, also when two reloads begin in the same turn ([c3034a7](https://github.com/middag-io/middag-react/commit/c3034a73cbca78667c11387fb1e658d9eeb8ecb0))
* **transport:** a reload that is answered with another page does not take away what was typed ([9b14e08](https://github.com/middag-io/middag-react/commit/9b14e085ccce7433b7312a616c2659a427a7524c))
* **transport:** a reload that is answered with another page does not take away what was typed ([4a177ae](https://github.com/middag-io/middag-react/commit/4a177ae3dc79c38867d28c61e1214ad77c833367))
* **transport:** a save keeps its check when a reload begins inside its before event ([87a2160](https://github.com/middag-io/middag-react/commit/87a2160e0e055c0d40ed4f8727614ce5026813da))
* **transport:** do not throw a lost request that somebody already heard of ([8ca3aaa](https://github.com/middag-io/middag-react/commit/8ca3aaa3cef0d7c99ed96c89000175b613c43a3a))
* **transport:** do not throw a lost request that somebody already heard of ([c425c1a](https://github.com/middag-io/middag-react/commit/c425c1a7661bb48724ce06cf0a37b91e6a4871b4))
* **transport:** keep a link working after its prefetch was lost, also without connect() ([7affd12](https://github.com/middag-io/middag-react/commit/7affd12704e61c5a9cd59efea383cd7799f68b94))


### Refactoring

* **badge:** two badges of the library say their variant in defaultVariant ([a218dda](https://github.com/middag-io/middag-react/commit/a218dda55448281bbec96c3685118c053882c40d)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **button:** the small buttons of the library say their size in defaultSize ([24bd5c1](https://github.com/middag-io/middag-react/commit/24bd5c1638e5910235d003744f1adf58ff6b1275)), closes [#294](https://github.com/middag-io/middag-react/issues/294)
* **contracts:** export pageContractSchema as the generated schema ([9a3afd5](https://github.com/middag-io/middag-react/commit/9a3afd5c76f476fa6afea134e1f7943ebfa628f2)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* remove mountContract, which the package never exported ([39e417a](https://github.com/middag-io/middag-react/commit/39e417ae9c0ebc0ce4d00146b03ac395a9f64265)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* remove two files that nothing imports ([0740a94](https://github.com/middag-io/middag-react/commit/0740a94fc47d56a9345c6ac342d3a859cce827f8)), closes [#293](https://github.com/middag-io/middag-react/issues/293)


### Build System

* **deps:** drop four dependencies that nothing imports ([5b2366a](https://github.com/middag-io/middag-react/commit/5b2366a733eb2d0b37dd2c12ef3077d6730c17cf)), closes [#293](https://github.com/middag-io/middag-react/issues/293)


### Documentation

* controller examples that run, the release candidate steps and the two themes ([37a41e2](https://github.com/middag-io/middag-react/commit/37a41e207c837053ba264e7f2b3a50478c75cd35))
* name no product in the texts and examples of the library ([802deb0](https://github.com/middag-io/middag-react/commit/802deb0314621bfbd2a49238b41cd3a8b50913b5))
* name only the themes of this package in the schemas ([b314420](https://github.com/middag-io/middag-react/commit/b314420c5a73a52db787914f1a0b4d4f17b646ca))
* name the resolver type that exists, and reword a comment ([7064d7e](https://github.com/middag-io/middag-react/commit/7064d7e9e2dcc288f03ab4f69be91f1d7591b6e2)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* remove a plan and a design of the 0.68 ([bc35b4b](https://github.com/middag-io/middag-react/commit/bc35b4b4fb84dc6b25dc88a4a23125f9b3b6f949)), closes [#293](https://github.com/middag-io/middag-react/issues/293)
* say how to install the release candidate while 2.0.0 is not stable ([6952aea](https://github.com/middag-io/middag-react/commit/6952aea61bb48eb2aec569cef09f0d8f225b3f7b))
* say only that the proprietary package does not follow this version family ([de4ea72](https://github.com/middag-io/middag-react/commit/de4ea7203778e7313818e0c8e678f6f54f4d9ebe)), closes [#292](https://github.com/middag-io/middag-react/issues/292)
* teach only what exists and drop codes that say nothing to the reader ([60815d9](https://github.com/middag-io/middag-react/commit/60815d95f7becf0c9777773f574542f7123dcccd)), closes [#293](https://github.com/middag-io/middag-react/issues/293)

## [2.0.0-rc.7](https://github.com/middag-io/middag-react/compare/v2.0.0-rc.6...v2.0.0-rc.7) (2026-12-30)


### Features

* **form:** ask before the answer to a save takes the text of another form ([d453e72](https://github.com/middag-io/middag-react/commit/d453e727cea69b7e2157141f59eafa3d67b6af3e))
* **form:** keep the text of a tab, and ask before a save takes the text of another form ([4ee83f0](https://github.com/middag-io/middag-react/commit/4ee83f08168a0b7245904d0e3ad16c99afe9a36a))


### Bug Fixes

* **a11y:** give the focus to what is beside the row that a dialog deleted ([a17fe6f](https://github.com/middag-io/middag-react/commit/a17fe6f1cf2a49fd94ffb11d9100d7ca6e2e6a38))
* **tabs:** keep what was typed in a tab while another one is open ([bef1d85](https://github.com/middag-io/middag-react/commit/bef1d85033572de9f59eef2031f8e4fc70d26d35))
* **transport:** take only the answer of a save for the answer of that save ([a135d30](https://github.com/middag-io/middag-react/commit/a135d307b30634588307b4a3d72330745b173005))

## [2.0.0-rc.6](https://github.com/middag-io/middag-react/compare/v2.0.0-rc.5...v2.0.0-rc.6) (2026-12-30)


### ⚠ BREAKING CHANGES

* **link:** a link to another site with http, a mailto and a tel are drawn as text until the page declares them in allowedLinks.

### Features

* **action:** name the record in every part of the question ([09cfc6a](https://github.com/middag-io/middag-react/commit/09cfc6a7e0bc9c363106d0a60cfab143385413b4))
* **contract:** read middag-io/ui 2.0.0-rc.16, with a key in every label ([9c70799](https://github.com/middag-io/middag-react/commit/9c70799f89efea7f67a6c163f98b22dce2f5aef5))
* **form:** mark the option that may not be chosen any more ([abdfb00](https://github.com/middag-io/middag-react/commit/abdfb000db7948ee7456de18e65227677bcb5ecc))
* **form:** never lose what was typed ([49b2649](https://github.com/middag-io/middag-react/commit/49b26492a5b0c4f4edb4defa01b078165366b69d))
* **form:** say which hidden fields a save empties ([146809c](https://github.com/middag-io/middag-react/commit/146809c138e5bb785b2daac836b218567687d1b6))
* **link:** open only the addresses that the page allows ([ed60815](https://github.com/middag-io/middag-react/commit/ed608156b80922806175c8c2f0d23c3f07ea6f87))
* **table:** draw the cell that lists links with their state ([b2c6d1a](https://github.com/middag-io/middag-react/commit/b2c6d1a4c5db99a76fae1246cb9dba59c1bb4b30))


### Bug Fixes

* **a11y:** keep the place of the keyboard when something leaves the screen ([fd2b13e](https://github.com/middag-io/middag-react/commit/fd2b13e046f38d714cdcc9bceeb0b45b3b00f8a5))
* **a11y:** keep the place of the keyboard, and refuse a text with no translation ([3730560](https://github.com/middag-io/middag-react/commit/373056082423a84c42e0f1e9bb7481ab826f35c3))
* **action:** draw the button of a card of actions by its intent ([fc6508d](https://github.com/middag-io/middag-react/commit/fc6508d4ef60fbf43c9023d97ffd60e9d774c5a9))
* **action:** look at the action again when the question before it is answered ([d43522c](https://github.com/middag-io/middag-react/commit/d43522c7bf5fd23720c02a720256113833dd5d94))
* **action:** stop an action that the server disabled or that is running ([fbdd01e](https://github.com/middag-io/middag-react/commit/fbdd01e730fde077bca9d628ac23fbee31121bf5))
* **form:** do not ask about a text that was saved when a full load follows ([f7002f8](https://github.com/middag-io/middag-react/commit/f7002f840e692f465be4625ace11ec4c020b5635))
* **links:** open only mailto and tel besides the sites, and hold the rules with tests ([77ec55c](https://github.com/middag-io/middag-react/commit/77ec55c54a48351cebc7cf5d18d7c4080717a3cb))
* **shell:** open an external breadcrumb in another tab ([c17bfda](https://github.com/middag-io/middag-react/commit/c17bfda2a5e34ab40519bc677dc114022534db24))
* **transport:** double the time of a stopped request with every transport ([fe952ec](https://github.com/middag-io/middag-react/commit/fe952eca9719f0632c21d7b2bfbe44d0fac635f6))
* **transport:** update a page whose server is slower than the interval ([424d1cc](https://github.com/middag-io/middag-react/commit/424d1cc790ca128deee042c13cc62a51bdf75c4d))
* **version:** go where the person asked when a part hears that the page is old ([453268f](https://github.com/middag-io/middag-react/commit/453268fa6502857d74c5adb947241d4d7cec3ad0))
* **version:** keep saying that a save may not have arrived ([0be80c2](https://github.com/middag-io/middag-react/commit/0be80c28822be3fce75b947855a0837d54650e5b))
* **version:** keep the text when the visit that was agreed on fails ([bbd201d](https://github.com/middag-io/middag-react/commit/bbd201ddbe99a2e9eedc1b21164326d21b3333c4))


### Documentation

* **contract:** say what the Community client does not draw ([bd8cc69](https://github.com/middag-io/middag-react/commit/bd8cc692d0244d9edc932206061c849b2c56bf9b))

## [2.0.0-rc.5](https://github.com/middag-io/middag-react/compare/v2.0.0-rc.4...v2.0.0-rc.5) (2026-12-30)


### ⚠ BREAKING CHANGES

* **transport:** `@inertiajs/core` and `@inertiajs/react` are peers of the new package `@middag-io/react-inertia`, not of `@middag-io/react`. In the entry file, call `connect()` of `@middag-io/react-inertia/moodle` or `/wordpress` before `createInertiaApp()`, and put `<InertiaProvider>` inside `<App>`, around the providers and the pages. `InertiaErrorReporter` is now `TransportErrorReporter`, and reports `component: "transport"`. The top bar and the dark mode of Moodle and WordPress are found only after `connect()`; another host calls `describeHostPage()` or marks its top bar with `data-host-header`. The guide "The Connector" has the steps.
* **a11y:** heading levels are computed from the position. Under the page title they start at h2: the headings of a form were h4; empty states, detail sections, the default cards of a grid and activity groups were h3; timeline titles were h4; the title of the editable panel was h3 and is h2. A markdown text starts at the level of its position, so `#` is no longer an h1. The titles of dashboard, action, markdown, store and connector cards, of form sections, and the section labels of a side panel were plain text and are headings. Pass `headingLevel` to the components that take it to keep a fixed level, and update tests or styles that select by level. In a clickable DataTable the focus goes to the "Open" control of the first cell instead of to the row, and the card on a phone has no `role="button"`: a test that focuses the row or looks for that role must look for the control.
* **theme:** the CSS variables --text-display, --text-h1 to --text-h4, --text-body-l/m/s, --text-mono, --text-overline, --size-*, --breakpoint-sm to --breakpoint-2xl and --sidebar-width-collapsed are gone. A host that reads one must declare it; a theme that sets one can delete the line. Use the type-* styles and the Tailwind breakpoints instead. The theme schema refuses `layout.sidebarWidthCollapsed`. The menu on a phone is 300px wide by default (it was 288px) and follows --sidebar-width-mobile, that had no effect before.

### Features

* **a11y:** a second cue beyond color for status, navigation tone, sort and chart series ([8a3d37a](https://github.com/middag-io/middag-react/commit/8a3d37af97d95bc7d1cdd12039d0fffb78d958c3))
* **a11y:** a second cue beyond color for status, navigation tone, sort and chart series ([98225ba](https://github.com/middag-io/middag-react/commit/98225baf138214ad66bbc2c2e5deea337ccd8d00)), closes [#206](https://github.com/middag-io/middag-react/issues/206)
* **a11y:** keyboard, names, disabled opacity and truncated text from the [#206](https://github.com/middag-io/middag-react/issues/206) audit ([c60613c](https://github.com/middag-io/middag-react/commit/c60613c15fa147914cace34516c7780624225a7a))
* exige Node 22 ou mais novo ([7359515](https://github.com/middag-io/middag-react/commit/735951562361d27707861fd4ef727f952ef6b8ae))
* **theme:** add an icon size scale and apply it to the engine's icons ([88a2bea](https://github.com/middag-io/middag-react/commit/88a2beac00e51188df412f975ce6afd70c64dab3))
* **theme:** remove the unread tokens and take the last fixed colors from the theme ([47e5436](https://github.com/middag-io/middag-react/commit/47e5436648989dda6563295d9d92bf848a629619))
* **transport:** take Inertia out of the main package ([b5d29bd](https://github.com/middag-io/middag-react/commit/b5d29bd2a57fedcebfe633aa77d7d5b47d7d32fb)), closes [#279](https://github.com/middag-io/middag-react/issues/279)


### Bug Fixes

* **a11y:** close a table row with no address to the mouse too ([78b2374](https://github.com/middag-io/middag-react/commit/78b23746cfd77b6b08510ad409bf75f825ba0ab6)), closes [#266](https://github.com/middag-io/middag-react/issues/266)
* **a11y:** compute heading levels and open table rows by a real control ([b756479](https://github.com/middag-io/middag-react/commit/b756479680fbfc114faff2f308f006462001c298))
* **a11y:** fit the basic shell content to the screen and underline the timeline author link ([f24f58a](https://github.com/middag-io/middag-react/commit/f24f58adc586cfad8e3fd6f1d61f648da0930692))
* **a11y:** focus after closing, the header of a phone, links in text and days with no hour ([60283b9](https://github.com/middag-io/middag-react/commit/60283b969a9ba70245b0b975a7d3f2d40a2cedd7))
* **a11y:** give the focus back to what opened the panel and the phone menu ([a09519d](https://github.com/middag-io/middag-react/commit/a09519d6dbe9a6b9fab38441c58b2ad07fb37460)), closes [#266](https://github.com/middag-io/middag-react/issues/266)
* **a11y:** name status icons and announce table loading; tidy theme tokens ([af6d5d6](https://github.com/middag-io/middag-react/commit/af6d5d6e8890a56e9e1825015fa5a9880419ea87))
* **a11y:** underline the links of a formatted text ([38a18f6](https://github.com/middag-io/middag-react/commit/38a18f62928f3729152e0b110a7e9c28ad497969)), closes [#266](https://github.com/middag-io/middag-react/issues/266)
* **deps:** bump es-toolkit to 1.54.0 for GHSA-mc5p-3gj7-h877 ([1915825](https://github.com/middag-io/middag-react/commit/1915825f2bf536cbae197ef967d693f4ad03d348))
* **deps:** clear the high audit advisories (es-toolkit, domutils) ([96c6295](https://github.com/middag-io/middag-react/commit/96c62958f0e39db550d882b33ed5151a3c0cc7b2))
* **deps:** move parse5 to 8.1.1 for GHSA-wp8c-jm64-5g84 ([2b077f7](https://github.com/middag-io/middag-react/commit/2b077f7740ccb0c385c224427c14a2fb5343fa54))
* **deps:** run i18next-parser through npx to drop domutils 3 (GHSA-42h4-gpjh-8xhf) ([9b9fbc1](https://github.com/middag-io/middag-react/commit/9b9fbc1a3ccfab25dadceb1504fa0d3dd4ffea1d))
* **i18n:** do not throw for a day that does not exist ([227df7e](https://github.com/middag-io/middag-react/commit/227df7e4b0cd3ac568efa5a9cebf010e986cfbfb)), closes [#266](https://github.com/middag-io/middag-react/issues/266)
* **i18n:** show a day with no hour as that day in every zone ([b735cdb](https://github.com/middag-io/middag-react/commit/b735cdb5e2b5a34ddf997c7ac58b110cd10999e5)), closes [#266](https://github.com/middag-io/middag-react/issues/266)
* **shell:** keep the page title and the width of a phone with many actions ([ad5ee5c](https://github.com/middag-io/middag-react/commit/ad5ee5ce5a4259205b15c69ca02763dbd093716c)), closes [#266](https://github.com/middag-io/middag-react/issues/266)
* **theme:** darken the light-mode warning color of classic and middag ([7ef6047](https://github.com/middag-io/middag-react/commit/7ef60479b3f84ff3166b98e95539a25357215a1c))
* **theme:** darken the light-mode warning color of classic and middag to 3:1 ([6d2b7f5](https://github.com/middag-io/middag-react/commit/6d2b7f5e95e6ff62bdb6e23def1c2f645d415c90))
* **theme:** keep the MIDDAG dark status colors in the isolated build ([279e0fb](https://github.com/middag-io/middag-react/commit/279e0fbff8920cea2b43d97d41912b1cdf090257))
* **theme:** measure dark mode and every bundled theme in the contrast gate ([f13a8df](https://github.com/middag-io/middag-react/commit/f13a8df23de00366cbbcfebd10d74795060bdca8))
* **theme:** one dark-mode condition for the theme tokens and the dark: variant ([1e69890](https://github.com/middag-io/middag-react/commit/1e6989012032a21ab192094e28da8bae84ffb213))
* **theme:** raise the classic border contrast to the middag level ([6949eb7](https://github.com/middag-io/middag-react/commit/6949eb75c0c17e0caaf5944518ef2f26f5df69ec))
* **theme:** raise the MIDDAG focus ring and dark destructive contrast ([cec3054](https://github.com/middag-io/middag-react/commit/cec30549d464576a80ce0e0d19cce243af7676bc))
* **transport:** leave an address of another site to the browser ([ea768d1](https://github.com/middag-io/middag-react/commit/ea768d197231f29cafef0b0240c5a0ac741da820))


### Refactoring

* keep every module of src on its layer and check it ([a20dfa0](https://github.com/middag-io/middag-react/commit/a20dfa04ff9440db3ee0746555b59a9533bb21c7))
* keep every module of src on its layer and check it ([4d7190e](https://github.com/middag-io/middag-react/commit/4d7190e13e25ad4fc9e8642c0e3fbdbe3dfe5868)), closes [#266](https://github.com/middag-io/middag-react/issues/266)

## [2.0.0-rc.4](https://github.com/middag-io/middag-react/compare/v2.0.0-rc.3...v2.0.0-rc.4) (2026-12-17)


### ⚠ BREAKING CHANGES

* **package:** the removed subpaths no longer resolve; import from the barrel instead.
* **theme:** cssIsolate() requires `{ scope }`, and the mount element carries `data-middag-scope`. Tokens live on the scoped root: a host override uses `html .middag-root[data-middag-scope="<scope>"]`.
* **contracts:** NotificationLevel no longer lists `error`; use `danger`.

### Features

* **contracts:** read the danger notification level of middag-php-ui v2.0.0-rc.12 ([8bb82af](https://github.com/middag-io/middag-react/commit/8bb82af6a3254e34d0bab2096a4aeeea736a5254)), closes [#229](https://github.com/middag-io/middag-react/issues/229)
* **package:** settle the wildcard subpaths for 2.0.0 ([a01512c](https://github.com/middag-io/middag-react/commit/a01512c9c8f4abfe4b1edaa3128b7e5293ad7d64)), closes [#222](https://github.com/middag-io/middag-react/issues/222)
* **theme:** apply the button, tooltip and control decisions ([d2a1459](https://github.com/middag-io/middag-react/commit/d2a1459094193996ccc6394daed4bc5ba10247c4))
* **theme:** apply the button, tooltip and control decisions ([10d11eb](https://github.com/middag-io/middag-react/commit/10d11eb64839ce477a04672322265c809a192cdb)), closes [#207](https://github.com/middag-io/middag-react/issues/207)
* **theme:** scope the library CSS, the tokens and the portals per plugin ([49826f5](https://github.com/middag-io/middag-react/commit/49826f56568765d4e6680a1d0062b5a4fe8c45ce)), closes [#252](https://github.com/middag-io/middag-react/issues/252)


### Bug Fixes

* **contracts:** name the released tag as the source, not the pull request ([84a7dd8](https://github.com/middag-io/middag-react/commit/84a7dd8163d5033635310fd52a1106888fbc0f99))
* **theme:** keep the plugin's rules about the host page global ([4f3682d](https://github.com/middag-io/middag-react/commit/4f3682dd94685c2554d16205b7a5919de976798e)), closes [#252](https://github.com/middag-io/middag-react/issues/252)


### Documentation

* **demo:** show a URL the host resolved, on each surface an action is drawn ([715d662](https://github.com/middag-io/middag-react/commit/715d6628780c2f693477c0283e50e75d3975f7f0))

## [2.0.0-rc.3](https://github.com/middag-io/middag-react/compare/v2.0.0-rc.2...v2.0.0-rc.3) (2026-12-16)


### Features

* **actions:** hide an action the user has no capability for ([60c8f19](https://github.com/middag-io/middag-react/commit/60c8f19214ab7de3188eb0317514f731725bf411))
* **actions:** open a modal target on every surface that draws actions ([ea3b0fa](https://github.com/middag-io/middag-react/commit/ea3b0facb5c5b061e3c940f18107579d1f310427))
* **actions:** open a panel target where the surface can say which entity ([8c1d339](https://github.com/middag-io/middag-react/commit/8c1d3395d6b882080db026dff8d0c4fa2fc0f8c4))
* **actions:** say in dev when a surface cannot carry out an action target ([5c4b188](https://github.com/middag-io/middag-react/commit/5c4b188167e9571e902da7d2a02464dca49dcf29))
* **table:** honour the searchable keys of the dense table contract ([87fffda](https://github.com/middag-io/middag-react/commit/87fffda1f4312a80a7c6b6a025bc76c779154420))


### Bug Fixes

* **cards:** show the label when a card row action has no icon ([1c77550](https://github.com/middag-io/middag-react/commit/1c775500ea3603983ce1bd3511a7cd74bdf5cd49))
* **table:** show the label when a row action has no icon ([ea249b8](https://github.com/middag-io/middag-react/commit/ea249b855395744089a648307a60fe07c113c0bd))

## [2.0.0-rc.2](https://github.com/middag-io/middag-react/compare/v2.0.0-rc.1...v2.0.0-rc.2) (2026-12-15)


### Features

* **base:** map success, warning, info and link intents to their buttons ([a90a0a1](https://github.com/middag-io/middag-react/commit/a90a0a1e840eed0799200f2cbcefc1eb457402d5))
* **base:** map success, warning, info and link intents to their buttons ([412a7e3](https://github.com/middag-io/middag-react/commit/412a7e366773d1688a8061992cf8c1dbc3764a2b)), closes [#230](https://github.com/middag-io/middag-react/issues/230)
* **theme:** add named elevation, easing curves, eight chart colors and code font ([a3b6347](https://github.com/middag-io/middag-react/commit/a3b6347355f75b7a48ed053c6404d4f916c3175a))
* **theme:** add named elevation, easing curves, eight chart colors and code font ([7237080](https://github.com/middag-io/middag-react/commit/7237080b1198a65216ab99d8b4b19935ebff799a)), closes [#209](https://github.com/middag-io/middag-react/issues/209)
* **theme:** apply toast text, arrow icon and sentence case decisions ([03375b1](https://github.com/middag-io/middag-react/commit/03375b14f19f54c73809f7fdadac6363db00bb37))


### Bug Fixes

* **dense-table:** refuse a row action with no URL instead of going nowhere ([1d21e04](https://github.com/middag-io/middag-react/commit/1d21e04b0a75810f1075c1224e7b2411f3afa0bc))

## [2.0.0-rc.1](https://github.com/middag-io/middag-react/compare/v0.70.0...v2.0.0-rc.1) (2026-12-15)


### Features

* **api:** declare the public surface and gate it in CI ([43eb930](https://github.com/middag-io/middag-react/commit/43eb93095cff930b4d1684f28173be4f579648a2))


### Bug Fixes

* **blocks:** show the flash of a dense_table row or bulk action ([8b642c2](https://github.com/middag-io/middag-react/commit/8b642c2b48d9df6044178be71e6ac66fe51ff15c)), closes [#218](https://github.com/middag-io/middag-react/issues/218)
* show action flashes, page notifications once, anchored field patterns ([683249d](https://github.com/middag-io/middag-react/commit/683249daad7313d02a9fbd7c20d418ab25516e1e))
* show page notifications once per page and anchor field patterns ([f2fda25](https://github.com/middag-io/middag-react/commit/f2fda25627251736c53477513874b86b70e08485))


### Miscellaneous

* cut the first 2.0 release candidate ([9eb7135](https://github.com/middag-io/middag-react/commit/9eb713587e5f692e61e9f6300f7266cc27f36dc2))

## [0.70.0](https://github.com/middag-io/middag-react/compare/v0.69.0...v0.70.0) (2026-12-15)


### Features

* **blocks:** honour column format and formatOptions in dense_table ([ce5a9e0](https://github.com/middag-io/middag-react/commit/ce5a9e03bca3592ecd7e8dd69376ceccbb4d567b)), closes [#160](https://github.com/middag-io/middag-react/issues/160)
* render editablePanel and dense_table column format in the Community client ([57139fe](https://github.com/middag-io/middag-react/commit/57139fe5250a707c9e81ea09f78deb0cda65d66b))
* **shell:** mount the editable panel in BasicShell from the page props ([5b9bf6c](https://github.com/middag-io/middag-react/commit/5b9bf6cd1b7d7b8d4128230107fb60aa86e2b1b3)), closes [#160](https://github.com/middag-io/middag-react/issues/160)


### Bug Fixes

* **engine:** reload once when a contract has an unknown version ([14590fb](https://github.com/middag-io/middag-react/commit/14590fbedc4c38c15e38a41bc438365c0d399363))
* **engine:** show the diagnostic when the contract reload cannot run ([4999a9b](https://github.com/middag-io/middag-react/commit/4999a9bf0d9448c3ada0a3b6c9302d1f183b11eb))

## [0.69.0](https://github.com/middag-io/middag-react/compare/v0.68.1...v0.69.0) (2026-12-14)


### Documentation

* **readme:** document the host isolation transform and its version ([60a614f](https://github.com/middag-io/middag-react/commit/60a614f5f8139cf88aca4dbc35d12e5c705d3960))

## [0.68.1](https://github.com/middag-io/middag-react/compare/v0.68.0...v0.68.1) (2026-12-14)


### Bug Fixes

* **dnd:** drag overlays render inside the app root ([3393417](https://github.com/middag-io/middag-react/commit/3393417cf02fdea7a1afd2102c021b91ba687ec4))
* **i18n:** UI copy follows the writing rules ([0ad6b9c](https://github.com/middag-io/middag-react/commit/0ad6b9cbd4c793a706a9f08e0d8a947712b4cc31))
* **isolation:** address the whole-branch review ([1bdcc57](https://github.com/middag-io/middag-react/commit/1bdcc57fef9fbde548cd49ae7128ed933dd4a4f1))
* **isolation:** host pseudo-element rules stop crossing the boundary ([8713f16](https://github.com/middag-io/middag-react/commit/8713f1658416d11126a1907c00222748e1eaf1ab))
* **isolation:** the library owns the portal boundary it depends on ([cd06795](https://github.com/middag-io/middag-react/commit/cd06795f1fe82d2519dabda0c1047f4457040e86))
* **isolation:** the library owns the portal boundary, in three engines ([ea12759](https://github.com/middag-io/middag-react/commit/ea127596abcbaefc7eac8a34e0aa798a152825c1))
* **primitives:** every portal renders inside the app root ([0d96bff](https://github.com/middag-io/middag-react/commit/0d96bffa038078288cf4c897809d5fdae86b2fce))
* **table:** close the server-mode follow-ups — page/per_page per UI-004, the lost history entry, and four more ([f04db07](https://github.com/middag-io/middag-react/commit/f04db07df6b0b29fe37a511db69fce4e2f58c9a4))
* **table:** do not replace a history entry the cancelled push never made ([80ca084](https://github.com/middag-io/middag-react/commit/80ca084bc7ccbdf57580bc3d71d4b5a7dfbe7795))
* **table:** keep the URL fragment on a table change ([b628ea3](https://github.com/middag-io/middag-react/commit/b628ea399ef03de424c5730b318143f806065122))
* **table:** send page and per_page on every request, as UI-004 says ([c3e5518](https://github.com/middag-io/middag-react/commit/c3e551898d0fd4a4215c9ff16b4a6a0b10d2d930))
* **table:** the search box stops showing a search that never applied ([3e70223](https://github.com/middag-io/middag-react/commit/3e70223726cba9fe605b784346759d20c5ad66fd))


### Documentation

* **changelog:** say why @remixicon/react is pinned in the 0.59.0 notes ([7728c3b](https://github.com/middag-io/middag-react/commit/7728c3b186dc9885c282bca0eab741100780eb37))
* **plan:** record what the local build chain actually needs ([fd0085a](https://github.com/middag-io/middag-react/commit/fd0085a2e285a38ccc6d8d2ef671a69f381805a8))

## [0.68.0](https://github.com/middag-io/middag-react/compare/v0.67.0...v0.68.0) (2026-12-12)


### ⚠ BREAKING CHANGES

* **form:** the date_range field value sends startDate and endDate as YYYY-MM-DD calendar dates instead of ISO instants; a value saved as an instant is read in the browser time zone and rewritten as that day on the next submit.

### Features

* **contracts-codegen:** support a guarded if/then that refines a branch property ([d931d17](https://github.com/middag-io/middag-react/commit/d931d17f34b56fd6abb43935ca15ae11c2ea7f6c))
* **lint:** gate src/base on the design tokens ([bee693e](https://github.com/middag-io/middag-react/commit/bee693e8532885f45dc329a9532b7b6cde8a4030))
* **ui-contracts:** mirror middag-io/ui v2.0.0-rc.9 ([5c5f325](https://github.com/middag-io/middag-react/commit/5c5f32529deb8bda31a594326d786f7ceb26804d))
* **ui-contracts:** mirror php-ui v2.0.0-rc.9 ([38d3071](https://github.com/middag-io/middag-react/commit/38d3071abc7489a23a009642d7bd05b96f014b1a))


### Bug Fixes

* **contracts-codegen:** allowlist the if/then shapes the emitter translates and throw on the rest ([456376a](https://github.com/middag-io/middag-react/commit/456376a23c7dda2bda98c7f3fef3d689a2858c6e))
* **contracts-codegen:** refuse unrequired discriminators, overlapping items, then.required and an untyped discriminator ([61f88fd](https://github.com/middag-io/middag-react/commit/61f88fd012f2dc2f111c3cc7599297f0fe6e5226))
* **contracts-codegen:** throw on mixed constraint-only then properties and non-scalar guard consts ([64b6eb9](https://github.com/middag-io/middag-react/commit/64b6eb9036386f77e6eccd53928f423c110f6b31))
* **fixtures:** use snake_case keys for the server-mode dense_table examples ([b4c474c](https://github.com/middag-io/middag-react/commit/b4c474c2ffc49bd30a06ecbae030fa540b57531f))
* **form:** keep the typed date_range value with an inline onChange ([d640c57](https://github.com/middag-io/middag-react/commit/d640c5745c44aa5189a0205302a8e6e29d46b521))
* **form:** send date_range dates as YYYY-MM-DD calendar dates ([60b39cf](https://github.com/middag-io/middag-react/commit/60b39cf6ebcf65ee94f419b2d5ac67f5da70596d))
* **form:** show the date field value in the person's locale ([028ac44](https://github.com/middag-io/middag-react/commit/028ac440fb839a1f84e76687ec1ee9d2daec9b56))
* **form:** stop the date_range update loop with a controlled value ([872a8d8](https://github.com/middag-io/middag-react/commit/872a8d88c1138265a9c73234b47f2b432860d20e))
* **partials:** style fenced code without a language as a block ([8adcecb](https://github.com/middag-io/middag-react/commit/8adcecb15b44001a60c3dd3cccf676d7f9d5ddd1))
* **theme:** bridge the middag theme's color tokens ([feb643e](https://github.com/middag-io/middag-react/commit/feb643e59b05fda3649c8e70e4618d2572d42233))
* **theme:** readable status colors and the middag theme bridge ([a724309](https://github.com/middag-io/middag-react/commit/a7243094130ba3528a900f79b8a1b88f14856299))
* **theme:** readable text on warning and primary fills and on invalid fields ([56cc512](https://github.com/middag-io/middag-react/commit/56cc5124da6f8e58cea3ce41b156385c1bfc1600))


### Documentation

* use snake_case keys in the server-mode dense_table examples ([2508f6e](https://github.com/middag-io/middag-react/commit/2508f6e589d593209aaec300462a829d4c46357f))

## [0.67.0](https://github.com/middag-io/middag-react/compare/v0.66.0...v0.67.0) (2026-12-10)


### Features

* **partials:** detail, markdown, timeline and log views on the type scale ([8bdf7c4](https://github.com/middag-io/middag-react/commit/8bdf7c4ea5a49f8a2d3e337a0a31eccf26b25a06))
* **shell:** shells, shell panels and dashboard layout on the type scale ([68346da](https://github.com/middag-io/middag-react/commit/68346da6dbc45afe6cc9c1795799e6b245c6e909))

## [0.66.0](https://github.com/middag-io/middag-react/compare/v0.65.0...v0.66.0) (2026-12-10)


### Features

* **blocks:** cards, link lists and status on the type scale ([d0ffd8e](https://github.com/middag-io/middag-react/commit/d0ffd8eb2bb53b814da361509a4b886e9b994013))

## [0.65.0](https://github.com/middag-io/middag-react/compare/v0.64.0...v0.65.0) (2026-12-10)


### Features

* **form:** form panel, fields and sections on the type scale ([df953cc](https://github.com/middag-io/middag-react/commit/df953ccf2496b420ae2e1cc6e10e04e3438be9d4))

## [0.64.0](https://github.com/middag-io/middag-react/compare/v0.63.0...v0.64.0) (2026-12-10)


### Features

* **partials:** table, filters and action bar on the type scale ([42161ad](https://github.com/middag-io/middag-react/commit/42161ad4e67012fbe91221d1a32c171fb04e729b))

## [0.63.0](https://github.com/middag-io/middag-react/compare/v0.62.0...v0.63.0) (2026-12-10)


### Features

* **blocks:** metric card on the type scale ([669efda](https://github.com/middag-io/middag-react/commit/669efda99e764b5d0772f19eee0611526603feb0))

## [0.62.0](https://github.com/middag-io/middag-react/compare/v0.61.0...v0.62.0) (2026-12-10)


### Features

* **blocks:** slide the TabsBlock indicator and keep tabs flat and ring-free on click ([bcadf38](https://github.com/middag-io/middag-react/commit/bcadf38d0a001e5642c062e36111af822f7418c5))

## [0.61.0](https://github.com/middag-io/middag-react/compare/v0.60.0...v0.61.0) (2026-12-10)


### Features

* **partials:** scroll only the body of confirmation and content dialogs ([5af8289](https://github.com/middag-io/middag-react/commit/5af828937f5ce6c469dfef2420ac90b51e63ddb0))

## [0.60.0](https://github.com/middag-io/middag-react/compare/v0.59.0...v0.60.0) (2026-12-09)


### Features

* **partials:** add Banner, Bleed, DialogBody, InputPlain, SlidingTabsList and Spot ([c776a2f](https://github.com/middag-io/middag-react/commit/c776a2fe98214a2cb70f2802a0bea782096209a0))
* **theme:** add design decision tokens and the middag brand theme ([19dc2d0](https://github.com/middag-io/middag-react/commit/19dc2d017427cb9d3f02f4656b2c5979d3a1039c))
* **theme:** apply component design decisions through data-slot rules ([d386d9e](https://github.com/middag-io/middag-react/commit/d386d9e59f4d27e679e1eb82072d8aa6d87fb37a))

## [0.59.0](https://github.com/middag-io/middag-react/compare/v0.58.0...v0.59.0) (2026-12-08)


### ⚠ BREAKING CHANGES

* **blocks:** the table no longer reads or writes the top-level page, per_page, sort, direction, search and filter[...] parameters, and a cleared filter is no longer sent as an empty value. Server readers move to $request->query->all('<key>'); links using ?search= move to ?<key>[search]=.

### Features

* **blocks:** keep server-mode table state under the block key ([7a1d77c](https://github.com/middag-io/middag-react/commit/7a1d77c189bb39de35c50f45c8484f9862e499f8))
* **css:** isolate the app root from unlayered host CSS ([4c3e218](https://github.com/middag-io/middag-react/commit/4c3e218b7c3e4ec7d21d1b37c1307a5bf50ca327))


### Build System

* **deps:** pin @remixicon/react to 4.8.0, the last Apache-2.0 release, and move it to devDependencies. 4.9.0 and later ship under the "Remix Icon License v1.0", which this Apache-2.0 library cannot redistribute. The package is imported only by three ReUI examples, which the library build excludes, so it never shipped to consumers ([7f2f5bd](https://github.com/middag-io/middag-react/commit/7f2f5bdc6c0ce00a2b6c5721c820175ab7d6d944))


### Documentation

* load the library stylesheet in the head and name the only portal inside the root ([46c140b](https://github.com/middag-io/middag-react/commit/46c140b5360c321a2bbba321bf5e1ba26ff4b72a))

## [0.58.0](https://github.com/middag-io/middag-react/compare/v0.57.0...v0.58.0) (2026-12-04)


### Features

* **contracts-codegen:** read a $ref with sibling properties as an intersection ([3f88fc3](https://github.com/middag-io/middag-react/commit/3f88fc3fb6fa006488cad9cac015be0baabcd6f0))
* **form:** min, max and step date hints on the date and datetime fields ([ee55e26](https://github.com/middag-io/middag-react/commit/ee55e2601856de339216207e9764e992fe415922))
* **ui-contracts:** mirror middag-io/ui v2.0.0-rc.8 ([c047ad9](https://github.com/middag-io/middag-react/commit/c047ad9d3f7780b72b309774e40ba8f1c88344e6))


### Bug Fixes

* **contracts-codegen:** emit exclusive bounds and keep identifiers beside a $ref ([bdb5c17](https://github.com/middag-io/middag-react/commit/bdb5c176c59646b9931752e83022b0971efd3f71))
* **form:** time grid, clamp and calendar years of the date hints ([2f23572](https://github.com/middag-io/middag-react/commit/2f2357251ba8825616fcf05cb0b605c7ad5d8b60))

## [0.57.0](https://github.com/middag-io/middag-react/compare/v0.56.1...v0.57.0) (2026-12-04)


### ⚠ BREAKING CHANGES

* **ui-contracts:** hosts must send the camelCase keys and flash lists.

### Features

* **contracts-codegen:** fail closed on an enum without x-enum-policy and report policy changes ([618e1af](https://github.com/middag-io/middag-react/commit/618e1af1b68ca79faba5360b1beeaba30b488b86))
* **contracts-codegen:** report a new value of a control enum as a break in the compat gate ([8eadfca](https://github.com/middag-io/middag-react/commit/8eadfca8fc1f15f8e37fac161280305a37ac07a5))
* **contracts-codegen:** run the producer conformance vectors and report widened types and new oneOf/anyOf alternatives as breaks ([3166661](https://github.com/middag-io/middag-react/commit/3166661d25dde93b9c9f4b1b43ed386b2c3cff3d))
* render a flash level as a list of toasts and send an empty optional field as null ([3d251b1](https://github.com/middag-io/middag-react/commit/3d251b162121df50a8765083d77f27810f1258a4))
* **ui-contracts:** mirror middag-io/ui v2.0.0-rc.7 ([21edeb1](https://github.com/middag-io/middag-react/commit/21edeb1756225094597f15962c46be8e21a0b6d0))
* **ui-contracts:** mirror the php-ui wire contract with camelCase keys and flash lists ([1ec2f9d](https://github.com/middag-io/middag-react/commit/1ec2f9d11bc27f4e4e52ed33db0a80b77d2c701b))


### Bug Fixes

* ignore a flash level that is not a list and skip non-string messages ([a0f4d2f](https://github.com/middag-io/middag-react/commit/a0f4d2f21e07473b972b9b8d4da2fa0ecb137fe9))


### Documentation

* **schemas:** use the camelCase wire keys in the schema descriptions ([5cc853c](https://github.com/middag-io/middag-react/commit/5cc853c032e8e35e10afaf756bca2573c6c5aae9))

## [0.56.1](https://github.com/middag-io/middag-react/compare/v0.56.0...v0.56.1) (2026-12-03)


### Bug Fixes

* **blocks:** show a translated default title on an empty state without one, never the variant ([63113ff](https://github.com/middag-io/middag-react/commit/63113ff3746759d305687209c5025d5af0f32616))

## [0.56.0](https://github.com/middag-io/middag-react/compare/v0.55.0...v0.56.0) (2026-12-03)


### Breaking changes

* **inspector:** `InspectorResponse.badgeVariant` is removed; use `tone` (`destructive` becomes `danger`).


### Features

* inspector status badge uses the shared Tone and Emphasis vocabulary ([637b3c6](https://github.com/middag-io/middag-react/commit/637b3c6ed1ce9f1768c48695674b63ac385ebc68))

## [0.55.0](https://github.com/middag-io/middag-react/compare/v0.54.0...v0.55.0) (2026-12-03)


### Breaking changes

* **badge:** remove the Badge variants focus, focus-light and focus-outline (no token backs them); jsx-a11y lints the badge and sidebar primitives ([ad77141](https://github.com/middag-io/middag-react/commit/ad771413abb5b54bf32ccf225abde738fe8de615))


### Features

* **form:** let form panels and the editable panel set their heading level ([f21ceb7](https://github.com/middag-io/middag-react/commit/f21ceb761ca02f62c7edd493f76d4f4d438d47a2))
* **form:** render the richtext, time, autocomplete and duration fields ([e9c1f44](https://github.com/middag-io/middag-react/commit/e9c1f44442d032e1e241c95a93ffcc34c4498b7e))
* **shell:** give the immersive shell an h1 title and a skip link ([0135c59](https://github.com/middag-io/middag-react/commit/0135c59f2bfafab57708b2b0ca4a3703a8a1efca))
* **theme:** open in the appearance the server declares in shared props ([ac2bb74](https://github.com/middag-io/middag-react/commit/ac2bb74984f2a8359381c935998783e5600b97f9))


### Bug Fixes

* **data-table:** open a clickable desktop row with the keyboard ([9e4ae87](https://github.com/middag-io/middag-react/commit/9e4ae879a6e758ae7420206e86a32cb49b098c5a))
* **docs:** drop the stale version from the schema manifest ([6fe34a8](https://github.com/middag-io/middag-react/commit/6fe34a8f4c2741e9f0a9c0120513a48c6a05ef6c))
* **engine:** read a notification link as a browser does before allowing it ([a3739fe](https://github.com/middag-io/middag-react/commit/a3739fe7fb2d0e77849938fd73aae07638ce34d3))
* **engine:** trim link targets in linear time ([be76b58](https://github.com/middag-io/middag-react/commit/be76b58e69df9da0d5179c9aa9a4d04ce2a685f3))
* **form:** name the slider thumbs and the date range controls ([6dd4b16](https://github.com/middag-io/middag-react/commit/6dd4b16ba4b45f188565f3736df27830c1ddcf80))
* **theme:** input border and muted text contrast, no self-referencing radius tokens ([486568c](https://github.com/middag-io/middag-react/commit/486568caab311edbf2cdff9c12e5cbacaba48b75))


### Documentation

* richtext, time, autocomplete and duration fields ([2100e28](https://github.com/middag-io/middag-react/commit/2100e28704f6499c3f0047c1f949a51de9d3f3b3))

## [0.54.0](https://github.com/middag-io/middag-react/compare/v0.53.0...v0.54.0) (2026-12-03)


### Features

* **engine:** evaluate every form condition operator as the PHP server does ([2afb139](https://github.com/middag-io/middag-react/commit/2afb139f6cac5a2574fc3197733fc025d9544694))
* **engine:** read the shared tone, intent, size and emphasis vocabulary ([fa78158](https://github.com/middag-io/middag-react/commit/fa7815837d13618e2ce26f3d74054a7c5ae34f1d))
* **ui-contracts:** mirror the middag-php-ui v2.0.0-rc.5 schemas ([cd911fc](https://github.com/middag-io/middag-react/commit/cd911fc5351b4e6bb0cc6a4c34c1198243c46a93))


### Bug Fixes

* **contracts-codegen:** emit minItems as the non-empty tuple in recursive defs ([d107cb3](https://github.com/middag-io/middag-react/commit/d107cb347ba1cfb8663a96c8be6c55b9efcc9506))
* **engine:** use an unambiguous numeric pattern in the condition evaluator ([2c1b467](https://github.com/middag-io/middag-react/commit/2c1b4676fd602b7ab8bfd2d94b67feb3140b9cbc))

## [0.53.0](https://github.com/middag-io/middag-react/compare/v0.52.0...v0.53.0) (2026-12-03)


### Features

* **actions:** render a modal target as a dialog of blocks ([fe18f51](https://github.com/middag-io/middag-react/commit/fe18f51caf8bb0db3ed097310a71d9c091b26432))
* **contracts-codegen:** accept a listed compat break for an exact producer tag and report removed conditionals as relaxations ([1b80528](https://github.com/middag-io/middag-react/commit/1b805287ec9c639798d9fa010e585d72ac68a801))
* **contracts-codegen:** leave provisional definitions out of the compat gate ([d8d2624](https://github.com/middag-io/middag-react/commit/d8d262439364ef428372c017515f4004c6ea10c2))
* **contracts:** publish the wire schemas at their versioned ids ([1a625a0](https://github.com/middag-io/middag-react/commit/1a625a00797508e0bdabc3802d6106e9d21486d8))
* **engine:** show page.notifications as toasts through the flash toast ([c97a36d](https://github.com/middag-io/middag-react/commit/c97a36d9751a5ffec1cc2288c4669f6089d20beb))
* **ui-contracts:** mirror middag-io/ui v2.0.0-rc.3 with the page props schema ([6174a2e](https://github.com/middag-io/middag-react/commit/6174a2e9cb070c5e4d472bc050a9e7e21be20e7e))


### Bug Fixes

* **contracts-codegen:** compare a schema the base mirror does not have yet as additions ([434ccac](https://github.com/middag-io/middag-react/commit/434ccacdcdaa645269e7cad8c52e1d02a52babcf))
* **contracts-codegen:** emit the empty tuple in every def a recursive def reaches ([bc36b44](https://github.com/middag-io/middag-react/commit/bc36b44cdea1bcc18eb44e29ee5aecf9512bb95e))
* **contracts-codegen:** keep sibling properties and typed payloads of a conditional allOf ([e49d842](https://github.com/middag-io/middag-react/commit/e49d8425dd4915ace1f9d13998a9d7c886d97a94))
* **contracts-codegen:** read the base schema list and refuse a removed schema ([86c239d](https://github.com/middag-io/middag-react/commit/86c239db7b0a172c0f2895b5040da5a306874cae))
* **contracts:** keep the declared PageMeta fields when the wire type is open ([56f3efb](https://github.com/middag-io/middag-react/commit/56f3efb72dd75f84e98b3b3562780bb523879bab))
* **deps:** override cross-spawn to 7.1.2 ([3523d80](https://github.com/middag-io/middag-react/commit/3523d80230db994dabc3bcc3eeb1a4fd709984e5))
* **deps:** override cross-spawn to 7.1.2 for the critical advisory in the eslint toolchain ([688d59b](https://github.com/middag-io/middag-react/commit/688d59b08cfd63152559448b31e8e0c922a21f30))
* **engine:** refuse a slash followed by a backslash as a notification action link ([0b0f0bf](https://github.com/middag-io/middag-react/commit/0b0f0bf6ded401288edfcc9018d986230866fe7d))
* **engine:** show a repeated notification again, honour timeouts of 0 or less, put the title first and accept only safe action links ([5ecae1c](https://github.com/middag-io/middag-react/commit/5ecae1c104cdbe139a6f3273a02b86d5bec674f8))
* register BasicShell as the default product shell ([e75273e](https://github.com/middag-io/middag-react/commit/e75273eae7553ce849db702de35111510f4cf8f3))
* **ui-contracts:** mirror the middag-php-ui v2.0.0-rc.4 schemas ([3130fd9](https://github.com/middag-io/middag-react/commit/3130fd9e5aac0745b382a1c2fc8552d9cd0e49da))
* update ws to 8.23.1 in the lockfile for GHSA-37g9-w4hg-h9qr ([caa55af](https://github.com/middag-io/middag-react/commit/caa55afaa9603839cdabab6890fc82cd31118677))

## [0.52.0](https://github.com/middag-io/middag-react/compare/v0.51.1...v0.52.0) (2026-11-25)


### Features

* consume the generated block data types ([ea3f4c6](https://github.com/middag-io/middag-react/commit/ea3f4c666251e230b966b53621a58f233e13e453))
* **shell:** titleAs and skipLink options for embedded hosts ([3fc5d5b](https://github.com/middag-io/middag-react/commit/3fc5d5b1751c535033b97ed0f24b1cbef0a13b3f))
* **ui-contracts:** mirror the middag-php-ui v2.0.0-rc.2 schemas ([008c6ea](https://github.com/middag-io/middag-react/commit/008c6ea281665ba4d27e6f38117cd020b5e4712c))


### Bug Fixes

* **a11y:** resolve the jsx-a11y findings in blocks and form fields ([4d5b6f1](https://github.com/middag-io/middag-react/commit/4d5b6f1c9f8d25a45ecdf83d98d9e84c0e5c8e00))
* **badge:** readable foregrounds for solid, light and outline variants ([6d7d16f](https://github.com/middag-io/middag-react/commit/6d7d16f6d7bc891effe0c15f439c1d8f3cc6e45a))
* **data-table:** reveal row actions on keyboard focus and drop the grid role ([399ed8f](https://github.com/middag-io/middag-react/commit/399ed8f81b7929427d842b9e402449770d2ad931))
* **empty-placeholder:** stop the Lottie loop when reduced motion is requested ([9396f68](https://github.com/middag-io/middag-react/commit/9396f6824956be822374d90c40ddb09158ffb210))
* **form:** announce required fields to screen readers on every field type ([21140d7](https://github.com/middag-io/middag-react/commit/21140d7bb1b423869a6558776c9c2dfd817a3d49))
* **form:** configurable header level and no dangling aria-describedby ([a369e31](https://github.com/middag-io/middag-react/commit/a369e31bd9e24381ec4505490e4b5497acf0634b))
* **shell:** add a skip link, a level-1 page title and a single main landmark ([4c74b1b](https://github.com/middag-io/middag-react/commit/4c74b1b716845cdeaac38cb7c82c3173f8ef5346))
* **shell:** keep the skip link visible on focus under host .sr-only rules ([76b269a](https://github.com/middag-io/middag-react/commit/76b269abf28634fb8d1d99ec44b6fcf7761f8bba))
* **shell:** render the page title as a real h1 that keeps its look ([52903cf](https://github.com/middag-io/middag-react/commit/52903cf9db7c45644edea590625113b301834e79))
* **sidebar:** read the saved state only without defaultOpen, under a prefixed cookie ([cbdfe91](https://github.com/middag-io/middag-react/commit/cbdfe91f4423efc3c1590a7f4f06e96b9cab5199))
* **sidebar:** restore the open state saved in the sidebar_state cookie ([5886774](https://github.com/middag-io/middag-react/commit/5886774c609726c58ea5a0342a185519fd48155c))
* **theme:** keep muted text at AA on hovered and selected surfaces ([9021ddc](https://github.com/middag-io/middag-react/commit/9021ddc76ee9351a0402ce69d74556ec104e6f60))
* **theme:** meet WCAG AA contrast for text tokens in light and dark mode ([83088a4](https://github.com/middag-io/middag-react/commit/83088a4ba1305436206f8c2fb59945b82d1fc7a3))
* **ui-contracts:** list the rc.2 block data enums as open enums ([2e10ebf](https://github.com/middag-io/middag-react/commit/2e10ebf12af64ae5c3d1246ca2826f1062f4f9ba))


### Refactoring

* **theme:** one source for the radius scale and documented override tokens ([5fffec3](https://github.com/middag-io/middag-react/commit/5fffec3c5ae66343630fedbefe26087c66f50829))

### Consumer impact

- Block data types (`DenseTableBlockData`, `CardGridBlockData` and the other block payload types) keep their exported names; they are now generated from the middag-php-ui `v2.0.0-rc.2` schemas instead of written by hand. New open enums are exported (`CardGridVariant`, `DeltaDirection`, `StatusStripTone`, `EmptyStateVariant`, `TimestampFormat`, `StatusIntent`, `ConditionalActionVariant`); an unknown value falls back to the renderer's default. Payloads that PHP serializes as `[]` (rows, filters, status maps) are normalised at the block boundary.
- Theme tokens: light `muted-foreground`, `success`, `info`, `destructive` and `ring` are darker and dark `muted-foreground` is lighter, to meet WCAG AA. New tokens `--success-text`, `--warning-text`, `--info-text` and `--destructive-text` carry status-coloured text; a host that overrides `--success` and the other status colours should also set the matching `--*-text`.
- Radius: `tokens.css` is the single source of the `--radius-*` values; overriding `--radius` alone no longer derives the scale. Unused `--text-*`, `--size-*` and `--z-*` tokens stay, documented as override points.
- BasicShell: the page title renders as an `<h1>` with a skip link and a single `<main>`; `[data-slot=sidebar-inset]` is now a `div`. Embedded hosts whose page already has an `h1` or a skip link use `titleAs` and `skipLink={false}`.
- Sidebar: the open state is saved in the `middag_sidebar_state` cookie and read only when `defaultOpen` is not set (an explicit `defaultOpen` wins). The old `sidebar_state` cookie is ignored.
- DataTable drops `role="grid"` and shows row actions on keyboard focus. FormField gains `headingLevel` (default 4, `HeadingLevel` type exported) and announces required fields as "(required)" to screen readers; the visual is unchanged.
- CI gates: jsx-a11y in lint, axe tests and a token contrast check.

## [0.51.1](https://github.com/middag-io/middag-react/compare/v0.51.0...v0.51.1) (2026-11-24)


### Bug Fixes

* drop cleared table sort params from server-mode requests ([79f6de7](https://github.com/middag-io/middag-react/commit/79f6de770fe54c612712fcba873c146b04a86328))

### Consumer impact

None; clearing a server-side table sort works again.

## [0.51.0](https://github.com/middag-io/middag-react/compare/v0.50.1...v0.51.0) (2026-11-24)


### ⚠ BREAKING CHANGES

* **contracts:** 'AdminTabsProps' and 'AdminTabItem' are no longer exported. Import 'AdminTabs' (and its items) from @middag-io/ui-contracts-pro, or from @middag-io/react-pro, which re-exports the contract types.

### Features

* **contracts:** drop AdminTabsProps and AdminTabItem from the engine ([e34bc42](https://github.com/middag-io/middag-react/commit/e34bc42b3c5eb16c81f90a8cf20a1dd765287928))

## [0.50.1](https://github.com/middag-io/middag-react/compare/v0.50.0...v0.50.1) (2026-11-24)


### Bug Fixes

* preserve page query params in server-mode table requests ([3e4c596](https://github.com/middag-io/middag-react/commit/3e4c596d88201fc0cc71ab65258914f3b3a292e6))


### Build System

* **deps:** bump i18next from 26.3.1 to 26.3.4 ([099f687](https://github.com/middag-io/middag-react/commit/099f6870fc9cf1077dceeac7a14b7d374c503ea9))

## [0.50.0](https://github.com/middag-io/middag-react/compare/v0.49.0...v0.50.0) (2026-11-24)


### ⚠ BREAKING CHANGES

* **contracts:** 'PageResources' is no longer exported and the page contract has no 'resources'. 'FormErrors' now accepts rich messages inside lists and 'errors' may be a 'FormErrorBags' map.

### Features

* **contracts-codegen:** refuse wire breaks only from a 2.0.0-rc.1 producer on ([baee0ed](https://github.com/middag-io/middag-react/commit/baee0edeca2ee2be74ae47bfbe1905a67cfd10af))
* **contracts:** adopt the middag-php-ui 1.14.0 contract ([0dfebb7](https://github.com/middag-io/middag-react/commit/0dfebb7a5c263ea98c47006a0473fc1a6115918d))
* **shell:** render external and targeted nav links as plain anchors ([ff573b4](https://github.com/middag-io/middag-react/commit/ff573b4ee470b3c3e0790b16991ad4ddef9d4df1))


### Bug Fixes

* **contracts-codegen:** close the gaps in the release-candidate gate ([ba83a2f](https://github.com/middag-io/middag-react/commit/ba83a2fd8e05f91d9254d7316311609f05391e2e))
* stop tracking the node_modules symlink ([70ab4b0](https://github.com/middag-io/middag-react/commit/70ab4b0417432325d14ceead79b6a5f26f26291c))

## [0.49.0](https://github.com/middag-io/middag-react/compare/v0.48.0...v0.49.0) (2026-11-23)


### ⚠ BREAKING CHANGES

* **contracts:** 'ConnectorStatus', 'CredentialField', 'HealthCheckResult', 'ConnectorListItem', 'ConnectorDetail' and 'ConnectorTypeInfo' are no longer exported, and the 'connectors' schema is gone from the published schemas.

### Features

* **contracts:** drop the connector types from the public API ([e86ec44](https://github.com/middag-io/middag-react/commit/e86ec4474c595842c11a11d6be1a1fb2c7b75478))

## [0.48.0](https://github.com/middag-io/middag-react/compare/v0.47.0...v0.48.0) (2026-11-23)


### ⚠ BREAKING CHANGES

* **contracts:** the page contract version is '2'. 'PageResources' no longer has 'user', 'capabilities' or 'preferences'. 'SharedPropsAuth', 'SharedPropsTheme', 'SharedPropsFlash' and 'NavigationTreePayload' are now 'SharedAuth', 'SharedTheme', 'FlashMessages' and 'NavigationTree', with no alias. 'NavigationEntityType' is gone and 'registerEntityIcon' takes a string. 'auth.id' is a string, 'email', 'theme', 'locale' and 'navigation' are optional, 'flash.toast', 'version', 'theme.brandColor', 'theme.inherit' and 'drilldownStack' are gone. 'useAuth().user.id' is a string.

### Features

* **contracts:** adopt the middag-php-ui 1.13.0 contract ([cadddcd](https://github.com/middag-io/middag-react/commit/cadddcdaefda90b6bf7bdaa469cb27bd67e7ff14))


### Bug Fixes

* **githooks:** accept the breaking-change marker in commit messages ([0117dbd](https://github.com/middag-io/middag-react/commit/0117dbd1c1a6b56ad6e87ca009f2f61bbebad268))

## [0.47.0](https://github.com/middag-io/middag-react/compare/v0.46.1...v0.47.0) (2026-11-23)


### Features

* **ui-contracts:** accept richtext, time, autocomplete and translatable or null section labels ([25f8d72](https://github.com/middag-io/middag-react/commit/25f8d72a236659a565fadbf51f49d566222176b3))


### Bug Fixes

* **ui-contracts:** mirror the released middag-php-ui v1.11.0 schemas ([4b01e47](https://github.com/middag-io/middag-react/commit/4b01e47011470c81b8eb83b8c46c2fff196a442c))
* **ui-contracts:** replace the enum catch with open enums for presentational values ([65cdc00](https://github.com/middag-io/middag-react/commit/65cdc0052facc85f0bc77000a86d67a7820d278e))


### Documentation

* add consumer impact to the changelog ([534ed21](https://github.com/middag-io/middag-react/commit/534ed2172b474421190ec7dbdf301055ae627b56))

### Consumer impact

An unknown `ActionIntent` renders with danger styling, an unknown theme preference resolves like `system`, and `FilterBar` skips filters of an unknown type. The contracts mirror and the new form components come from `ui-contracts` 0.2.0.

## [0.46.1](https://github.com/middag-io/middag-react/compare/v0.46.0...v0.46.1) (2026-11-19)


### Refactoring

* **contracts:** generate the engine contract through @middag-io/ui-contracts ([2ad809b](https://github.com/middag-io/middag-react/commit/2ad809bdca07ba2e95a0e76694c92dd3582a2919))
* **contracts:** generate the wire contract through @middag-io/ui-contracts ([a77f9ff](https://github.com/middag-io/middag-react/commit/a77f9ff4588489534f617b7594ff89042c132b59))


### Documentation

* describe the contracts mirror and packages ([001fd2a](https://github.com/middag-io/middag-react/commit/001fd2a801d4779160d2a628c5909e4f49d9b67e))

## [0.46.0](https://github.com/middag-io/middag-react/compare/v0.45.4...v0.46.0) (2026-11-19)


### Features

* **contracts-codegen:** add the @middag-io/ui-contracts-codegen package ([7b052a9](https://github.com/middag-io/middag-react/commit/7b052a9df782a1850a356bfea74ff0e77e603b70))

## [0.45.4](https://github.com/middag-io/middag-react/compare/v0.45.3...v0.45.4) (2026-11-16)


### Bug Fixes

* keep the full query and reload the contract in server tables ([eb695fd](https://github.com/middag-io/middag-react/commit/eb695fddabd86bf73a6b0d4c9d33aebe91e58d32))

## [0.45.3](https://github.com/middag-io/middag-react/compare/v0.45.2...v0.45.3) (2026-11-16)


### Documentation

* translate the remaining Portuguese text and complete Help and status ([7f87370](https://github.com/middag-io/middag-react/commit/7f87370d344e54c9c782f0be72553c1ae3ab2744))

## [0.45.2](https://github.com/middag-io/middag-react/compare/v0.45.1...v0.45.2) (2026-11-16)


### Bug Fixes

* **publish:** find the packed tarball on disk in the npm guard, so the package ships with its `dependencies` ([fab3e1c](https://github.com/middag-io/middag-react/commit/fab3e1c9fdf1e1dedcc1a3ae44a3d8748f61d0cb))
* **publish:** pin the next release to 0.45.2 ([097b2af](https://github.com/middag-io/middag-react/commit/097b2afa012677f3a63879c6754ea847c80b12f6))

## [0.45.1](https://github.com/middag-io/middag-react/compare/v0.45.0...v0.45.1) (2026-11-16)


### Bug Fixes

* **publish:** keep dependencies in the public npm package ([a751d98](https://github.com/middag-io/middag-react/commit/a751d9856dc6917d9d0742c5dd312563ed50bd73))

## [0.45.0](https://github.com/middag-io/middag-react/compare/v0.44.1...v0.45.0) (2026-11-16)


### Features

* **blocks:** cap a dense table column and let it map its own status colours ([960c4c8](https://github.com/middag-io/middag-react/commit/960c4c8b0c5fae37025615f3b61cd821ce9de745))
* **blocks:** give link list rows a right side, a selected state and a dense mode ([a812024](https://github.com/middag-io/middag-react/commit/a812024b444309842c3a3560570800fd80ad1bef))
* carry the file value's pending upload as an opaque uploadToken ([6b51743](https://github.com/middag-io/middag-react/commit/6b51743ba28f6823605dd5dbab3607afb45f4222))
* **partials:** draw the date range filter the contract already declared ([06cc70c](https://github.com/middag-io/middag-react/commit/06cc70c73ba30112c551bebdf5ab6886f188c483))
* **partials:** draw the multiselect filter the contract already declared ([9abaf35](https://github.com/middag-io/middag-react/commit/9abaf3544f0dbbd75c93c7ac29b3207126bbcbf5))
* **partials:** make the table toolbar's two dead controls work ([b2ec625](https://github.com/middag-io/middag-react/commit/b2ec6259d04dab6aba8e35ffe7bf96249a45eba5))


### Bug Fixes

* **blocks:** navigate internal link list items through Inertia ([2fa482d](https://github.com/middag-io/middag-react/commit/2fa482d5d9617bfd3e40b84eb6f0f2b176b15fd7))
* **form:** actually read the field registry when routing a field ([59346d9](https://github.com/middag-io/middag-react/commit/59346d98187fddd4776ecbc87bf2ab81918b5024))
* **layout:** keep the dashboard aside on screen, and let a page size it ([786bfaa](https://github.com/middag-io/middag-react/commit/786bfaa8d8b3c5c1c0614b3ed3a1cceb2e6692c2))
* **partials:** hold the column cap on the column, not on the text ([e308ebe](https://github.com/middag-io/middag-react/commit/e308ebed09ca768e54d529e9104ad72d265f628a))
* **partials:** match statusMap keys case-insensitively ([cd15c47](https://github.com/middag-io/middag-react/commit/cd15c47acbc3f9257e266b777347f5847c0e6a42))
* **partials:** render the confirmation message as text, not HTML ([cad4508](https://github.com/middag-io/middag-react/commit/cad4508f2db8bd2b3ac95047ed0485c13895b239))
* **partials:** sanitize html cells and chart colour styles ([304a606](https://github.com/middag-io/middag-react/commit/304a60679883e96ff782f12fb890a4f3ea94971a))
* **shell:** draw the icon a page action declares ([7dd4f5d](https://github.com/middag-io/middag-react/commit/7dd4f5d06f170fd5fbd72a1a64021acb7bd61ef4))


### Documentation

* add help and status to the README ([859f461](https://github.com/middag-io/middag-react/commit/859f461565f46efde0e4b819845fa1463025a81b))
* **partials:** translate the DataTable column width comment to English ([19b4088](https://github.com/middag-io/middag-react/commit/19b4088e63afb8342df37cb530438ff2cec2c5bc))

## [0.44.1](https://github.com/middag-io/middag-react/compare/v0.44.0...v0.44.1) (2026-11-14)


### Bug Fixes

* disabled PageActionButton navigation renders a locked button without href ([1903b87](https://github.com/middag-io/middag-react/commit/1903b8789c149573b1c755f238b456b7a71e61af))
* disabled PageActionButton navigation renders a locked button without href ([20ae7c6](https://github.com/middag-io/middag-react/commit/20ae7c6d06c6d573009202840ea38ee104d23874))

## [0.44.0](https://github.com/middag-io/middag-react/compare/v0.43.0...v0.44.0) (2026-11-11)


### Features

* **test:** stable data-testid on blocks, actions, fields, rows and dialogs ([b13ce8b](https://github.com/middag-io/middag-react/commit/b13ce8bbd0257a09405054fdbed289374ebccc83))
* **test:** stable data-testid on blocks, actions, fields, rows and dialogs ([6190a4d](https://github.com/middag-io/middag-react/commit/6190a4dd0986ef0b922437fe5c4e9ecb529d3b74))

## [0.43.0](https://github.com/middag-io/middag-react/compare/v0.42.0...v0.43.0) (2026-11-10)


### Features

* **lib:** let the host track pending fetch side-calls ([a70ade2](https://github.com/middag-io/middag-react/commit/a70ade2f44500877f6b57399ef7ff0e759467160))
* **lib:** let the host track pending fetch side-calls ([8389b27](https://github.com/middag-io/middag-react/commit/8389b27fced0473990074b9e165ea3697bf3086f))


### Bug Fixes

* **deps:** bump vitest to ^4.1.12 ([a4019da](https://github.com/middag-io/middag-react/commit/a4019daa887a9dcaa34c6a9340160b9dc593e5ef))
* **deps:** bump vitest to ^4.1.12 ([d2c38ab](https://github.com/middag-io/middag-react/commit/d2c38abdd799afa3d76b48172623bc4569423cb5))
* **deps:** override happy-dom to 21.0.4 ([f0e967e](https://github.com/middag-io/middag-react/commit/f0e967e650f6b21576a9d463cefc2c7fa156447c))
* **deps:** update vite to 8.1.6 ([7d4e217](https://github.com/middag-io/middag-react/commit/7d4e217d431dd0439212044350f252c414ba2be2))
* **deps:** update vulnerable transitive dependencies with npm audit fix ([655c075](https://github.com/middag-io/middag-react/commit/655c075003b9df31f3e22608a9b1ee3aa7bc5681))

## [0.42.0](https://github.com/middag-io/middag-react/compare/v0.41.1...v0.42.0) (2026-09-16)


### Features

* **blocks:** TabsBlock disables a tab trigger when Tab.disabled is set ([4941735](https://github.com/middag-io/middag-react/commit/494173576d8b6074462dee87eb7edfa655a28620))
* **blocks:** TabsBlock disables a tab trigger when Tab.disabled is set ([90601e3](https://github.com/middag-io/middag-react/commit/90601e3626eace04ff70cda944f5268081921923))

## [0.41.1](https://github.com/middag-io/middag-react/compare/v0.41.0...v0.41.1) (2026-09-16)


### Bug Fixes

* **blocks:** CardGrid status badges translate instead of showing the raw value ([9e33ce0](https://github.com/middag-io/middag-react/commit/9e33ce0fbf128b0267126272f2821085445d4159))
* **blocks:** DenseTable statusMap passthrough, CardGrid row actions, barrel exports InspectorContext ([6656506](https://github.com/middag-io/middag-react/commit/6656506fefcdb5e577b5fafdd8e80c0af89f1b2d))
* **blocks:** DenseTable statusMap, CardGrid row actions, InspectorContext barrel export ([bac21e9](https://github.com/middag-io/middag-react/commit/bac21e9a90392fc065cfc14674a6f0b6a618994c))
* **blocks:** inspector drawer's close button no longer reopens itself ([219adcb](https://github.com/middag-io/middag-react/commit/219adcba4c11e5ef02558017a7cec19d4565f31e))
* **form:** Save button loading state now persists through the actual request ([366e35e](https://github.com/middag-io/middag-react/commit/366e35e3e3477254013c96333eae7dfeef67f764))

## [0.41.0](https://github.com/middag-io/middag-react/compare/v0.40.1...v0.41.0) (2026-08-05)


### ⚠ BREAKING CHANGES

* **blocks:** o parâmetro `page` enviado ao servidor passa a ser 1-based. Consumidores que compensavam a assimetria — recebendo 0-based na borda HTTP e devolvendo 1-based no contrato — devem remover essa adaptação e tratar `page` como 1-based nas duas direções.

### Bug Fixes

* **blocks:** ActionGrid respeita loading e disabled do contrato Action ([4e6ac99](https://github.com/middag-io/middag-react/commit/4e6ac99c043cf316785996eb550b1198de142ab6))
* **blocks:** DenseTable emite a página em 1-based, como o contrato declara ([642f75d](https://github.com/middag-io/middag-react/commit/642f75d2b8b9bad334296d3a6341848e1cda833c))
* **blocks:** paginação 1-based no DenseTable e loading/disabled no ActionGrid ([853a086](https://github.com/middag-io/middag-react/commit/853a086ee925b7a7fcd30a4986a8d8bf4977f881))

## [0.40.1](https://github.com/middag-io/middag-react/compare/v0.40.0...v0.40.1) (2026-07-29)


### Bug Fixes

* **form:** menu do select abre abaixo do campo, nao sobre ele ([4220b21](https://github.com/middag-io/middag-react/commit/4220b212d1796688015e5004ebce91fe9156d3b2))
* **form:** menu do select abre abaixo do campo, não sobre ele ([a0f0890](https://github.com/middag-io/middag-react/commit/a0f0890798adb3a8a2a31ff4b8dd5576d26ed9bb))

## [0.40.0](https://github.com/middag-io/middag-react/compare/v0.39.1...v0.40.0) (2026-07-27)


### Features

* **schemas:** registrar o bloco customform_render no contrato de IA ([71e4b7e](https://github.com/middag-io/middag-react/commit/71e4b7ef01f5bba469afd086e8277b114ef10ad5))
* **schemas:** registrar o bloco customform_render no contrato de IA ([e5fc8c7](https://github.com/middag-io/middag-react/commit/e5fc8c7f17d2d80d35c4ba5a4ed16db52105898b))

## [0.39.1](https://github.com/middag-io/middag-react/compare/v0.39.0...v0.39.1) (2026-07-24)


### Bug Fixes

* **icons:** keep the icon registry a singleton across barrel and subpaths ([#19](https://github.com/middag-io/middag-react/issues/19)) ([cf5bd2c](https://github.com/middag-io/middag-react/commit/cf5bd2c4a15a78b4bd7f7ab47200f9709cec7fc4))

## [0.39.0](https://github.com/middag-io/middag-react/compare/v0.38.0...v0.39.0) (2026-07-24)


### Features

* **shell:** add editable_panel primitive (contract-driven side drawer) ([97505b6](https://github.com/middag-io/middag-react/commit/97505b6e8e039d8331a3e9c464f49de8c04d9b65))
* **shell:** editable_panel primitive (contract-driven side drawer) ([5be166d](https://github.com/middag-io/middag-react/commit/5be166db89e762d74ab1f2ab463f75e42dbc8031))


### Bug Fixes

* **ci:** use GitHub App client-id for dispatch bot token minting ([b0c123d](https://github.com/middag-io/middag-react/commit/b0c123dcc69f54b5f06fe838788ad19eaf976cdd))


### Documentation

* canonical AGENTS.md via scaffold BL-P1-06 (+ CLAUDE.md symlink) ([f79ecd8](https://github.com/middag-io/middag-react/commit/f79ecd81a49a0ef5c40944460588db58a4fb03b9))

## [0.38.0](https://github.com/middag-io/middag-react/compare/v0.37.1...v0.38.0) (2026-07-13)


### ⚠ BREAKING CHANGES

* **blocks:** the tabbed_panel block is renamed to tabs (tab item key -> id), and workflow_progress is no longer registered by the free package (moved to @middag-io/react-pro).

### Features

* **blocks:** rename tabbed_panel to tabs, add chart, move workflow_progress to pro ([d9a21fe](https://github.com/middag-io/middag-react/commit/d9a21feee7d190484472bf085ff5eb0e70d65660))
* **blocks:** rename tabbed_panel to tabs, add chart, move workflow_progress to pro ([4c41b61](https://github.com/middag-io/middag-react/commit/4c41b61f62bdc3c16c6ad9eb4264240f52aaa7bd))


### Refactoring

* **engine:** rename src/app to src/engine ([0963b85](https://github.com/middag-io/middag-react/commit/0963b85c797b55581d2be9ea11c1593b26afd01f))
* group vendored primitives, gallery and icons under src/primitives/ ([e689608](https://github.com/middag-io/middag-react/commit/e6896088e654891a798ab49aaebe5c9538ca67da))
* move example gallery out of src into repo-root examples/ ([a2a7e0d](https://github.com/middag-io/middag-react/commit/a2a7e0dc2c692ab98f87e1d55986eb0e31cbf249))


### Documentation

* **schemas:** rename tabbed_panel to tabs and add chart block manifest ([be2f3d9](https://github.com/middag-io/middag-react/commit/be2f3d9fc6f5f2446346cbab2afafa84fef11e86))

## [0.37.1](https://github.com/middag-io/middag-react/compare/v0.37.0...v0.37.1) (2026-07-09)


### Bug Fixes

* **form:** space collapsible section content and stop toggle submitting ([16fcf26](https://github.com/middag-io/middag-react/commit/16fcf26a11d13fed61c485e7f45441cfc4568178))
* **theme:** default bare border utility to --color-border token ([567907b](https://github.com/middag-io/middag-react/commit/567907b7c22e1116aacca6941da87c8e30ab0428))

## [0.37.0](https://github.com/middag-io/middag-react/compare/v0.36.2...v0.37.0) (2026-07-09)


### Features

* **form:** export FormField + multiselect combobox variant ([c96018a](https://github.com/middag-io/middag-react/commit/c96018a697eb000975f5594e51ca345b6ed58294))
* **form:** export FormField and add multiselect combobox variant ([186894c](https://github.com/middag-io/middag-react/commit/186894c1598305bdb84b41967f18e04dcf879e7b))

## [0.36.2](https://github.com/middag-io/middag-react/compare/v0.36.1...v0.36.2) (2026-07-09)


### Bug Fixes

* **form:** space collapsible section content and stop toggle submitting ([4688d9e](https://github.com/middag-io/middag-react/commit/4688d9ec3de3f62cfd99a73c0abee128046381af))

## [0.36.1](https://github.com/middag-io/middag-react/compare/v0.36.0...v0.36.1) (2026-07-08)


### Bug Fixes

* **theme:** default bare border utility to --color-border token ([b0fc1f2](https://github.com/middag-io/middag-react/commit/b0fc1f22183a2fa6a5ace2b4d87f40c2cf05567c))
* **theme:** default bare border utility to --color-border token ([af5ccf4](https://github.com/middag-io/middag-react/commit/af5ccf47d440920e44ec844906de695bbce28f54))

## [0.36.0](https://github.com/middag-io/middag-react/compare/v0.35.3...v0.36.0) (2026-07-06)


### Features

* **app:** add content-only shell mode to ContractPage ([cf291bd](https://github.com/middag-io/middag-react/commit/cf291bd64ef0bcced908ad4cf7793eb43beb273c))

## [0.35.3](https://github.com/middag-io/middag-react/compare/v0.35.2...v0.35.3) (2026-07-06)


### Bug Fixes

* **build:** externalize react-i18next to dedupe consumer copy ([474de60](https://github.com/middag-io/middag-react/commit/474de60e46d28da65d2bf80b2f3b0e673bf18b9f))

## [0.35.2](https://github.com/middag-io/middag-react/compare/v0.35.1...v0.35.2) (2026-07-05)


### Bug Fixes

* **contracts:** sync generated contracts with the TableDisplayOptions schema rename ([998c182](https://github.com/middag-io/middag-react/commit/998c1823e86649b9c47809efffd7997bb5b6a63e))

## @middag-io/react

Releases up to and including `0.35.1` were cut from the original private
monorepo (now `middag-io/middag-react-pro`); their changelog history lives
there. This file starts fresh with the first release from this repository.
