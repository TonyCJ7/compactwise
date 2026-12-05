<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/compactwise-logo-horizontal-on-dark.svg">
    <img src="assets/logo/compactwise-logo-horizontal-on-light.svg" alt="Compactwise" width="420">
  </picture>
</p>

# Compactwise

Shows what an old chat costs on every request, and compacts it when that pays.

Compactwise is a mod for Claude Code. This version adds a band above the prompt that shows how full the chat is, the
state of the prompt cache, what each request costs, and how many requests are left before a compact pays for itself.
A button in the band compacts the chat. It is in development and is not published yet.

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
● 1h cache 42m │ ▓▓▓▓░░░░░░ 400K of 1M · 40% │ $0.08/req │ 18 requests left │ ▸ Details
```

| Part | Example | Meaning |
|---|---|---|
| Cache | `1h cache 42m` | The lifetime of the prompt cache and the time left before it expires. It reads `1h cache expired` once it has. |
| Bar and figure | `400K of 1M · 40%` | Tokens in the context, the size of the window, and the share used. |
| Cost | `$0.08/req` | What one request costs now, for the tokens read from the cache. |
| Budget | `18 requests left` | How many more requests the chat can make before carrying its old messages has cost as much as a compact. |
| Details | `▸ Details` | Opens the details pane. |

### The budget

Each request in a long chat pays to read the old messages again. The part it would not pay after a compact is the
extra of that request. The mod adds up the extra of every request since the last compact, and calls the sum
"carried". A compact costs about what reading the chat once, writing a summary, and writing the smaller chat to the
cache cost together. The budget is that cost minus what is carried. "18 requests left" is the budget divided by the
extra of one request now.

The colour of the bar follows the budget. It is green while more requests are left than a large prompt of yours
takes, yellow at or below that, and red when no request is left. A large prompt is the number of requests that three
out of four of your last 20 prompts stayed under, or 15 until five prompts have finished.

The budget is left out when the model has no known price, and when the chat is no bigger than a compacted chat.

### Compact now

When no request is left, a second row reads, for example, `overspent $0.84`, with a "Compact now" button. When the
budget is still above $0 but pays for less than one more request, the row reads `0 requests left` in red instead, and
the button shows all the same. The button is hidden while Claude is working. Pressing it compacts the chat and asks
the summary to keep the details of the work in progress. While the compact runs, the budget reads "Compacting…".
When the compact is skipped or fails, a short message says why, for example "Compact failed: Claude is still working."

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
- With Claude Code's auto-compact on, the chat has reached 90% of the size where auto-compact runs, and requests are
  still left in the budget. The note says how many, because auto-compact will then compact before a compact pays off.
  When your auto-compact window is smaller than the model's window, the note asks you to raise it.
- With auto-compact off, the context is 90% full or more, and the bar is red.
- The model has no known price, so no costs are shown. Add its price with the "Extra model prices" option.
- Some of the extra prices could not be read. The note names them.

The band is not drawn until Claude Code has told the mod the size of the window.

## The details pane

"▸ Details" opens a pane with the figures behind the band:

```
Compactwise   fable-5-2 · 1h cache

Cache    ● warm, expires in 42 min · rebuild if cold $6.40
Context  ▓▓▓▓░░░░░░ 400K of 1M · 40%
Now      $0.08 per request → $0.02 after a compact
Budget   18 requests left · a compact costs $1.68 · carried so far $0.60

Prompts since the last compact            requests     cost
 2  refactor the price table…                  14     $1.32
 1  why does the test fail…                     6     $0.51
```

- Cache: whether the prompt cache is warm, when it expires, and what the next request costs to write the whole
  context to the cache again once it is cold.
- Now: what one request costs now, and what it would cost after a compact.
- Budget: the band's budget text, then what a compact costs and what the chat has carried since the last compact.
- Prompts: each prompt that finished since the last compact, newest first, with its requests and its cost. A prompt
  whose text is not kept reads `(no typed prompt)`.

Without a known price for the model, the Now and Budget rows are left out.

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

The mod keeps what belongs to one chat in the chat's own transcript, which Claude Code keeps on your computer. It
holds the list of prompts since the last compact, with the number of requests and the cost of each, the sizes measured
after the last compact, the last reading of the prompt cache, and the dollars carried since the last compact. With
"Keep the first words of each prompt" turned off, no prompt text is kept.

The mod's own store, also on your computer, holds the request counts of your last 20 prompts across all chats. They
set the size of a large prompt.

The mod sends nothing anywhere.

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
