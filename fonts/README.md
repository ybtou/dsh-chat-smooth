# Bundled fonts

These files are the OFL-licensed look-alike faces shipped with upstream
[nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style), copied from
`packages/assets/src/fonts/` at the current `master` revision:

- `InterVariable.woff2`, `InterCyrillicVariable.woff2` — Claude Style Inter
- `NotoSerifVariable.woff2`, `NotoSerifCyrillicVariable.woff2` — Claude Style Noto Serif
- `JetBrainsMonoVariable.woff2`, `JetBrainsMonoItalicVariable.woff2` — JetBrains Mono and Claude Style Symbols

License: SIL Open Font License 1.1; see [OFL.txt](./OFL.txt).

Anthropic Sans, Anthropic Serif and Anthropic Mono are **not** bundled. They are
Anthropic's fonts for personal use and are not covered by MIT. To use your own copies,
place `AnthropicSansWebText.ttf`, `AnthropicSerifWebText.ttf` and
`AnthropicMonoWeb.ttf` in `$DSH_HOME/dsh-claude-style/fonts/` (or
`$DSH_HOME/dsh-chat-smooth/fonts/`). The host reports only the files present, and the
browser declares `@font-face` for those; without them the bundled look-alikes and
system fallbacks take over.
