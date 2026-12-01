# Third-party notices

This package is MIT licensed. It contains no third-party runtime code; the notices below record where its behaviour and its starting point came from.

## dsh-claude-style

The chat-area features in this plugin started as part of **dsh-claude-style** 0.22.6, https://github.com/nwflower/dsh-claude-style.

```
MIT License

Copyright (c) 2026 Nwflower
```

Version 0.1.0 of this package separated six of that package's features into a plugin of its own: new-text fade, streaming follow, folding and the reasoning window, answer anchor, long-conversation layout and turn navigation. Later work changed their implementation; the host markers they read, the shape of the settings and the visual language originate there.

## DeepSeekRuntime and @deepseek-ai/dsh

The plugin runs inside DeepSeekRuntime and loads its client half into the host page. The host packages, React and React DOM are provided by the host at runtime and are not bundled here. Their licences ship with the host.

## Fonts and artwork

This package ships one icon of its own drawing (`icon.svg`) and no fonts, images or other artwork. Typefaces used in the host page belong to the host or to whichever theme package installs them.
