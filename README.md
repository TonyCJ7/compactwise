<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/compactwise-logo-horizontal-on-dark.svg">
    <img src="assets/logo/compactwise-logo-horizontal-on-light.svg" alt="Compactwise" width="420">
  </picture>
</p>

# Compactwise

Shows what an old chat costs on every request, and compacts it when that pays.

Compactwise is a mod for Claude Code. This version adds one thing: a band above the prompt that shows how full the
chat is, the state of the prompt cache, and what each request costs. It is in development and is not published yet.

Every request sends the whole conversation again. In a long chat that is the largest part of the cost. The band lets
you see it before you send the next prompt.

## Install

At the prompt of a terminal session:

```
/plugin install compactwise --marketplace <owner>/<repo>
```

Replace `<owner>/<repo>` with the GitHub owner and repository that hold the mod. Answer `y` to add the marketplace,
then choose a scope.

The mod uses the hooks-module API of Claude Code, which is in early access and can change between releases. It was
built and tested on Claude Code 2.1.337.

## What the band shows

One row above the prompt:

```
● 1h cache 42m │ ▓▓▓▓░░░░░░ 400K of 1M · 40% │ $0.08/req
```

| Part | Example | Meaning |
|---|---|---|
| Cache | `1h cache 42m` | The lifetime of the prompt cache and the time left before it expires. It reads `1h cache expired` once it has. |
| Bar and figure | `400K of 1M · 40%` | Tokens in the context, the size of the window, and the share used. |
| Cost | `$0.08/req` | What one request costs now, for the tokens read from the cache. |

The bar is red when the context is 90% full or more.

A `~` in front of a figure means it is an estimate:

- `~60.2K of 1M`: Claude Code has not measured the context yet. This happens when a chat starts or is resumed, and
  right after a compact. The figure is Claude Code's quick estimate, and it can differ from what `/context` shows. The
  mod reads it again three seconds after the start, when the MCP servers have had time to connect. The mark goes after
  the next request.
- `1h cache ~12m`: the time comes from before the chat was resumed. Claude Code has not read the cache in this session
  yet, so the cache may already be gone. The mark goes after the next request.

A resumed chat shows the state of its cache before the first prompt. When the cache expired while the chat was closed,
the row reads `1h cache expired`, and the note says how long ago, for example "3 days ago".

Under the row, a note can appear:

- The prompt cache is about to expire, or has expired. The next request then writes the whole context to the cache
  again, and the note says what that costs. These notes wait until a turn has finished.
- The context is 90% full or more, so Claude Code's automatic compact is close.
- The model has no known price, so no costs are shown. Add its price with the "Extra model prices" option.
- Some of the extra prices could not be read. The note names them.

The band is not drawn until Claude Code has told the mod the size of the window.

## Prices

All figures are estimates at list price. They are not a bill.

A request also pays for its new input and its output. The band leaves those out, because they do not depend on how old
the chat is.

On a subscription you are not billed per token. The figures then show what the same usage would cost at list price,
which is still a fair measure of how much of your allowance a request uses.

For a model the mod has no price for, the band shows the context but no costs. Add a price with the option below. Use
it too when your prices differ from the list, for example on Amazon Bedrock or Vertex AI.

## Options

Set these when you install the mod, or later in `/config`.

| Option | Default | What it does |
|---|---|---|
| Keep the first words of each prompt | on | Saves the first 60 characters of each prompt on this computer, so the list of prompts can show them. Turn off to save only the counts. |
| Extra model prices | empty | Prices for models the mod does not know, or to replace a listed price. Dollars per million tokens, written model=input/output/cacheRead and separated by commas. Example: my-model=3/15/0.3 |

## What the mod stores

In this version the mod stores data only in the chat's own transcript, which Claude Code keeps on your computer. It
holds the list of prompts since the last compact, with the number of requests and the cost of each, the sizes measured
after the last compact, and the last reading of the prompt cache. With "Keep the first words of each prompt" turned
off, no prompt text is kept.

Nothing is stored in the mod's own store. The mod sends nothing anywhere.

## Limits

- The band is covered by tests on the terminal and the VS Code extension. The desktop and mobile apps draw it from the
  same code and have no test of their own.

## Development

```
npm install
claude --plugin-dir .     # loads the mod from this folder and writes its type files
npm run check             # type check
npm test                  # the mod's tests
npm run validate          # the checks the plugin directory runs
```

The type files in `.claude-plugin/types/` are written by Claude Code when it first loads the mod, so run the second
line once before the type check.

## License

MIT. See [LICENSE](LICENSE).
