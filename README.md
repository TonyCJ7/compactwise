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

> [!IMPORTANT]
> **Compactwise stores the first words of your prompts.**
>
> - **What is stored:** the first 60 characters of each prompt you type, with the number of requests it took and
>   what it cost. The cost is kept as four amounts: cache read, cache write, output and new input. At most 50
>   prompts, counted since the last compact.
> - **Where:** on your computer, in the chat's own transcript. It is stored nowhere else.
> - **What it is used for:** the prompt list in the details pane, which shows the requests and the cost of each
>   prompt. And the check that decides whether to compact before your next prompt. For that check, the first words
>   of up to eight earlier prompts are sent to Claude Sonnet through your own Claude Code account, with a short
>   digest of the chat. This happens only when auto compact is set to "Ask me each time" or "Compact automatically".
> - **To turn it off:** set "Keep the first words of each prompt" to off. From then on the mod saves only the
>   counts, and those eight prompts are no longer sent. First words saved before that stay in the chat until its
>   next compact.
> - **What the check sends in any case:** its digest of the chat. That is the start of the chat's first prompt and
>   of its last two prompts, the start and the end of Claude's last answer, the names of the files edited, and your
>   new prompt. The digest is read from the chat and is not stored. To send nothing at all, set auto compact to
>   "Off".
>
> The details are under [What the mod stores](#what-the-mod-stores).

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
╭───────────────────────────────────────────────────────────────────────────────────────╮
│ ● 1h cache 42m  ▓▓▓▓░░░░░░ 400K of 1M · 40%  $0.08/req  18 requests left  [ Details ] │
╰───────────────────────────────────────────────────────────────────────────────────────╯
```

| Part | Example | Meaning |
|---|---|---|
| Cache | `1h cache 42m` | The lifetime of the prompt cache and the time left before it expires. It reads `1h cache expired` once it has. |
| Bar and figure | `400K of 1M · 40%` | Tokens in the context, the size of the window, and the share used. |
| Cost | `$0.08/req` | What one request costs now, for the tokens read from the cache. |
| Budget | `18 requests left` | How many more requests the chat can make before carrying its old messages has cost as much as a compact. |
| Details | `[ Details ]` | Opens the details pane. |

The sample is the terminal, where the band sits in a rounded border. In the editor the band has the editor's own frame,
the bar is a picture and "Details" is a button. On the terminal a text takes the colour of its level. In the editor the
text keeps the text colour, and a dot of the level's colour stands before it.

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
budget is still above $0 but pays for less than one more request, the row reads `0 requests left`, marked red,
instead, and the button shows all the same. The button is hidden while Claude is working. Pressing it compacts the
chat and asks the summary to keep the details of the work in progress. While the compact runs, the budget reads
"Compacting…". When the compact is skipped or fails, a short message says why, for example "Compact failed: Claude is
still working."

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

"Details" opens a pane with the figures behind the band. From top to bottom it holds:

- The name Compactwise, with the model and the cache lifetime beside it.
- Four cards: Cache, Context, Now and Budget. In the editor two cards sit side by side. On the terminal they are four
  rows.
- A "Compact now" button.
- The cost graph.
- The list of prompts.
- The tracking lines.
- The two settings, Auto compact and Idle compact.

On the terminal the cards, the list and the tracking lines read like this:

```
◉ Compactwise   fable-5-2 · 1h cache

Cache    ● warm, expires in 42 min · rebuild if cold $6.40
Context  ▓▓▓▓░░░░░░ 400K of 1M · 40%
Now      $0.08 per request → $0.02 after a compact
Budget   18 requests left · a compact costs $1.68 · carried so far $0.60

Prompts since the last compact            requests     cost
 2  refactor the price table…                  14     $1.32
 1  why does the test fail…                     6     $0.51

Saved by compacting   $2.10 this chat · 2 compactions
Checks                12 · typical wait 1.4 s · $0.11
                      estimate off by 3 requests on average
```

- Cache: whether the prompt cache is warm, when it expires, and what the next request costs to write the whole
  context to the cache again once it is cold.
- Now: what one request costs now, and what it would cost after a compact.
- Budget: the band's budget text, then what a compact costs and what the chat has carried since the last compact.
- Prompts: each prompt that finished since the last compact, newest first, with its requests and its cost. A prompt
  whose text is not kept reads `(no typed prompt)`.
- Saved by compacting: what the compacts the mod made for you have saved in this chat, so far. After a compact, every
  request reads fewer old messages from the cache. The mod adds up what those requests did not pay, then takes off what
  the compacts cost and what the checks cost. When you come back to a chat after its cache expired, the first request
  counts the cost of writing the whole old chat to the cache again, which the compact spared you. The figure can be
  below zero, for example `-$0.48` right after a compact, before any request has gained from it. It is shown as it is.
  The line shows the number of compacts too. It is left out until the mod has made one.
- Checks: how many of your prompts the mod checked, the typical wait they caused (the middle one of the waits), and
  what the two model calls of the checks cost together. It is left out until a prompt has been checked.
- estimate off by: once a checked prompt whose requests were estimated has finished, how many requests the estimate
  missed by, on average. No estimate is made once the budget is used up, so the line can stay away.
- Compact now: compacts the chat, as the band's button does. It is hidden while Claude is working, while a compact
  runs, and while a prompt is being checked. It is highlighted once no request is left in the budget. It has no key
  of its own, so that a letter typed while the pane has the focus cannot start a compact.
- Cost graph: one column for each of the newest 16 prompts since the last compact, with the number of the prompt under
  it. Each column is stacked from four colours, and each colour is a part of what the prompt cost:

  | Colour | Part | What it is |
  |---|---|---|
  | Orange | cache read | Reading the old messages from the prompt cache. |
  | Blue | cache write | Writing messages to the prompt cache. |
  | Gold | output | What Claude wrote. |
  | Purple | new input | The input that was not read from the cache. |

  Beside the heading is the cost of all the prompts the mod has kept. That is every prompt since the last compact,
  or the newest 50 once the list is full, and the heading then says "over the newest 50 prompts".
  Under the graph, a legend gives each part's share of the cost of all the prompts that are split this way. A prompt
  saved by an earlier version of the mod has only a total, so its column is grey and is labelled "not split". The
  height of the columns follows the dearest prompt shown. In the editor the graph is a picture. It has no hover, so
  read the figures in the prompt list under it. On the terminal the graph is drawn with coloured block characters.
- Keys on the terminal: while the pane has the focus, `1`, `2` and `3` choose Auto compact "Off", "Ask me each time"
  and "Compact automatically", and `i` turns Idle compact on or off. "Compact now" is pressed with a click, or with
  Enter once the focus is on it. The chosen Auto compact option is the highlighted one. The Idle compact row reads
  `[x]` when it is on and `[ ]` when it is off. In the editor you use the buttons and the dropdown.

The mod counts what a compact saves until the next compact of any kind: its own, Claude Code's own, or one you typed.
Then it stops, because the chat is no longer the one it was counting for. Every figure here is an estimate at list
price, like all the others.

Without a known price for the model, the Now and Budget rows are left out.

## Auto compact

The first time your budget for a chat is used up and a prompt would be checked, the band asks once how the mod should
act, with this notice:

> When your budget for this chat is used up, Compactwise can compact the chat before your next prompt. To decide, it
> sends a short digest of the chat and your new prompt to Claude Sonnet through your own Claude Code account. A check
> costs about 2 cents and holds your prompt for a few seconds. A compact replaces the earlier messages with a summary.

Three buttons answer it:

- Off: the mod never compacts before a prompt. "Compact now" still shows when no request is left.
- Ask me each time: when the check finds new work, the band asks whether to compact first.
- Compact automatically: when the check finds new work, the mod compacts, then sends your prompt.

A prompt you type is not lost while the mod works on an earlier one:

- While the mod compacts for an earlier prompt, your new prompt is sent after it, in order.
- While the band asks, your new prompt closes the question. Both prompts are sent as they are, in order, without a
  compact.

Until you press one, the mod acts as "Off". The choice is saved for all your chats. Change it in the "Auto compact" row
of the details pane: a dropdown in the editor, and the keys `1`, `2` and `3` on the terminal. Until you choose, the
dropdown reads "Not chosen". When it cannot be saved, a short message says so and the row
stays as it was.

## Idle compact

The last row of the details pane is a switch, off by default. Press it to turn idle compact on or off. The choice is
saved for all your chats. When it cannot be saved, a short message says so and the switch stays as it was.

When the switch is on, the mod compacts a chat you have left alone, 2 minutes before its prompt cache expires. It does
so only when all of these hold at that moment:

- Claude is not working.
- No prompt is being checked or held by the mod.
- The cache is still warm, with at least 30 seconds left. After your computer was asleep, the moment has passed and the
  mod does nothing.
- Nothing has compacted the chat since its last request, Claude Code's own compaction included.
- The chat is larger than what your past compacts left behind, on average.
- Compacting now, plus writing the smaller chat to the cache when you come back, costs less than writing the whole chat
  to the cache when you come back.

A compact that is skipped or fails is told in a short message, as for "Compact now". The rule assumes you come back to
the chat. If you never do, the compact was wasted.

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

The mod keeps what belongs to one chat in the chat's own transcript, which Claude Code keeps on your computer. It holds
the list of prompts since the last compact, with the number of requests and the cost of each, the sizes measured after
the last compact, the last reading of the prompt cache, and the dollars carried since the last compact. The cost of each
prompt is kept as four amounts: what reading the cache cost, what writing to the cache cost, what Claude's output cost,
and what the new input that was not cached cost. A prompt saved by an earlier version keeps its total only. It also
holds the figures of the two tracking lines of the details pane, the same way: what the compacts saved and cost, and
what the checks cost, with the waits and estimates of the last 50 checks. With "Keep the first words of each prompt"
turned off, the mod saves no prompt text from then on. First words saved before that stay in the chat until its next
compact, or until 50 newer prompts have replaced them.

The mod's own store, also on your computer, holds what all your chats share: the auto compact choice, the idle
compact switch, the request counts of your last 20 prompts, which set the size of a large prompt, and the sizes the
last 20 compacts left behind, which idle compact compares a chat with.

With auto compact "Off", or before you choose, the mod sends nothing anywhere. With "Ask me each time" or "Compact
automatically", it checks a prompt you type once the budget has no more requests left than a large prompt of yours
takes. The check sends a short digest of the chat and your new prompt to Claude Sonnet through your own Claude Code
account. The digest is not stored. It also holds the first words of up to eight of this chat's earlier prompts (the
five most recent and the three that took the most requests), each with the number of requests it took. With "Keep the
first words of each prompt" turned off, none of them is sent. Slash commands, prompts with images or @-mentions, and
prompts sent while Claude is working are never checked.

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
