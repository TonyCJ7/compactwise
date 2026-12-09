<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/compactwise-logo-horizontal-on-dark.svg">
    <img src="assets/logo/compactwise-logo-horizontal-on-light.svg" alt="Compactwise" width="420">
  </picture>
</p>

# Compactwise

Know when compacting a long Claude Code chat will save you money, and when it will cost you more.

Compactwise is for people who stay in one Claude Code session for hours instead of starting fresh. Every request sends
the whole conversation again, so the longer the chat gets, the more each request costs. At some point, carrying the old
messages costs more than a compact would. Compactwise works out where that point is and shows it above the prompt, so
you can decide before you send. Until then, a compact costs more than it saves, and the band shows how many requests
are left before that changes. While the chat is still small, it reads `no compact needed yet`.

It shows you:

- How many requests your next prompt can make before a compact would have been cheaper. If the prompt will need more,
  compact first.
- What one request costs right now, and what it would cost after a compact.
- What each prompt has cost since the last compact, with its number of requests, in a list and in a graph that splits
  every prompt into cache read, cache write, output and new input.
- How long the prompt cache has left, and what rebuilding it would cost once it expires.
- How much the compacts it made for you have saved so far.

It can also do the compacting. The "Compact now" button is always yours to press. Compacting before a prompt and
compacting an idle chat are both off until you turn them on.

Compactwise is a mod for Claude Code and is still in development.

<p>
  <img src="assets/demo/compactwise-extension.gif"
    alt="The Compactwise band and details pane in the editor, for an expired cache, a warm chat and an overspent chat">
</p>

<p>
  <img src="assets/demo/compactwise-terminal.gif"
    alt="The Compactwise band and details pane in the terminal, for an expired cache and an overspent chat">
</p>

> [!IMPORTANT]
> **Compactwise stores the first words of your prompts.**
>
> - **What is stored:** the first 60 characters of each prompt you type, with how many requests it took and what it
>   cost. The cost is kept as four amounts: cache read, cache write, output and new input. It keeps at most 50
>   prompts, counted since the last compact.
> - **Where:** on your computer, in the chat's own transcript, and nowhere else.
> - **What it is for:** the prompt list in the details pane, which shows each prompt's requests and cost, and the check
>   that decides whether to compact before your next prompt. That check sends the first words of up to eight earlier
>   prompts, with a digest of the chat, to Claude Sonnet through your own Claude Code account. It only runs when auto
>   compact is set to "Ask me each time" or "Compact automatically".
> - **How to turn it off:** set "Keep the first words of each prompt" to off with `/plugin configure compactwise`, then
>   restart Claude Code. From then on the mod saves only the counts, and those eight prompts are no longer sent. First
>   words saved before that stay in the chat until its next compact.
> - **What the check always sends:** its digest of the chat. That is the start of the chat's first prompt and of its
>   last two prompts, the start and the end of Claude's last answer, the names of the edited files, and your new
>   prompt. It can be up to about 16,000 characters long. The digest is read from the chat and is not stored. If you
>   want no check at all, set auto compact to "Off".
>
> The details are under [What the mod stores](#what-the-mod-stores).

## Install

1. In a terminal, run:

   ```
   claude plugin install compactwise --marketplace TonyCJ7/compactwise
   ```

   This adds the Compactwise marketplace and installs the mod for all your projects. It asks no questions.

2. Start a new Claude Code session, or run `/reload-plugins` in one that is already open.

3. Look for the band above the prompt. If it is not there, run `claude plugin list` and check that
   `compactwise@compactwise` is in the list.

To change the two options, run `/plugin configure compactwise` in a chat, then restart Claude Code. See
[Options](#options).

To update to a newer version, run the command below, then restart Claude Code:

```
claude plugin update compactwise
```

To remove the mod, run:

```
claude plugin uninstall compactwise
claude plugin marketplace remove compactwise
```

The second line removes the marketplace as well. Leave it out if you may install the mod again.

Compactwise uses the hooks-module API of Claude Code, which is in early access and can change between releases. It was
built and tested on Claude Code 2.1.337.

## What the band shows

The band sits above the prompt. In the terminal it looks like this:

```
╭────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────╮
│ ● 1h cache 42m  ▓▓▓▓░░░░░░ 400K of 1M · 40%  $0.08/req  next prompt budget ~18 requests · compact if more  [ Details ] │
╰────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────╯
```

| Part | Example | Meaning |
|---|---|---|
| Cache | `1h cache 42m` | How long the prompt cache lives, and how much of that time is left. It updates after every request. Once it runs out, it reads `1h cache expired`. |
| Bar and figure | `400K of 1M · 40%` | Tokens in the context, the size of the window, and the share used. |
| Cost | `$0.08/req` | What one request costs right now for the tokens it reads from the cache. |
| Budget | `next prompt budget ~18 requests · compact if more` | How many requests your next prompt can make before carrying the chat's old messages has cost as much as a compact. If your prompt needs more, compacting first is cheaper. Hidden while the cache is expired. |
| Details | `[ Details ]` | Opens the details pane. |

The sample shows the terminal, where the band has a rounded border. A warning, or the "Compact now" button, adds a
second row. In the editor the band sits in the editor's own frame and takes two or three rows, the bar is a picture,
and "Details" is a button. On the terminal, text takes the colour of its level. In the editor, text keeps the normal
text colour and a dot in the level's colour sits in front of it.

### How the budget is worked out

Each request in a long chat pays to read the old messages again. The part it would not have paid after a compact is
that request's extra. The mod adds up the extra of every request since the last compact and calls the total "carried".
A compact costs about as much as reading the chat once, writing a summary, and writing the smaller chat to the cache.
The budget is that cost minus what has been carried, and "next prompt budget ~18 requests" is the budget divided by the
extra of one request now.

The count uses the chat's size after the last request. Every request makes the chat bigger and the next request
dearer, so the count falls faster than you use requests. Read it as the budget for your next prompt, not as a running
total.

The bar's colour follows the budget. It is green while your next prompt has room for more requests than one of your
large prompts takes, yellow at or below that, and red when there is room for none. A large prompt is the request count
that three out of four of your last 20 prompts stayed under. Until five prompts have finished, it is 15.

The budget is left out when the model has no known price, and before the chat has been measured for the first time. It
is also hidden while the cache is expired, because the next request then writes the whole chat to the cache again,
whatever the count says. While the chat is no bigger than a compacted chat, a compact would not make requests cheaper,
so there is no count to give, and the band reads `no compact needed yet` in its place.

### Compact now

When no request is left, a second row shows how much you have overspent, for example `overspent $0.84`, next to a
"Compact now" button. If the budget is still above $0 but will not cover one more request, the row reads
`next prompt: compact first` in red, and the button shows all the same. While the cache is expired, the row holds just
the button. The button is hidden while Claude is working.

Pressing it compacts the chat and asks the summary to keep the details of the work in progress. While the compact runs,
the budget reads "Compacting…". If the compact is skipped or fails, a short message says why, for example "Compact
failed: Claude is still working." When a compact starts, the chat also gets one line: "Compactwise is compacting this
chat. This takes a minute or two." When the compact is done, a second line follows it: "The compact above was done by
the Compactwise plugin."

### Estimates

A `~` in front of a figure means it is an estimate:

- `~60.2K of 1M`: Claude Code has not measured the context yet. That happens when a chat starts or is resumed, and
  right after a compact. The figure is Claude Code's quick estimate, and it can differ from what `/context` shows. The
  mod reads it again three seconds after the start, once the MCP servers have had time to connect. The `~` goes away
  after the next request.
- `1h cache ~12m`: the time comes from before the chat was resumed. Claude Code has not read the cache in this session
  yet, so the cache may already be gone. The `~` goes away after the next request.

A resumed chat shows the state of its cache before your first prompt. If the cache expired while the chat was closed,
the row reads `1h cache expired` and the note says how long ago, for example "3 days ago". The budget stays hidden until
the first request.

A chat that has had no request since its last compact or `/clear` shows no cache at all: no time, no expiry note, and no
Cache card in the details pane. Its next request writes a new cache whatever the old one said, so the cache shows again
from that request on.

### Notes under the band

A note can appear under the row in these cases:

- The prompt cache is about to expire, or has expired. The next request then writes the whole context to the cache
  again, and the note says what that costs. These notes wait until a turn has finished.
- Claude Code's auto-compact is on, the chat has reached 90% of the size where auto-compact runs, and the budget still
  has requests left. The note says how many, because auto-compact will then compact before a compact pays off. If your
  auto-compact window is smaller than the model's window, the note asks you to raise it. Like the budget, this note is
  hidden while the cache is expired.
- Auto-compact is off, the context is 90% full or more, and the bar is red.
- The model has no known price, so no costs are shown. You can add its price with the "Extra model prices" option.
- Some of the extra prices could not be read. The note names them.

The band is not drawn until Claude Code has told the mod the size of the window.

## The details pane

"Details" opens a pane with the figures behind the band. From top to bottom:

- The name Compactwise, with the model and the cache lifetime next to it.
- Four cards: Cache, Context, Now and Budget. The editor shows them two side by side. The terminal shows them as four
  rows.
- A "Compact now" button.
- The cost graph.
- The list of prompts.
- The tracking lines.
- The two settings, Auto compact and Idle compact.

On the terminal, the cards, the list and the tracking lines look like this:

```
◉ Compactwise   fable-5-2 · 1h cache


Cache    ● warm, expires in 42 min · rebuild if cold $6.40
Context  ▓▓▓▓░░░░░░ 400K of 1M · 40%
Now      $0.08 per request → $0.02 after a compact
Budget   next prompt budget ~18 requests · compact if more · at 400K, less as the chat grows ·
         a compact costs $1.68 · carried so far $0.60


Prompts since the last compact            requests     cost
 2  refactor the price table…                  14     $1.32
 1  why does the test fail…                     6     $0.51


Saved by compacting   $2.10 this chat · 2 compactions
Checks                12 · typical wait 1.4 s · $0.11
                      estimate off by 3 requests on average
```

- Cache: whether the prompt cache is warm, when it expires, and what the next request will cost to write the whole
  context to the cache again once the cache is cold.
- Now: what one request costs now, and what it would cost after a compact.
- Budget: the band's budget text. While there is room, the chat size the count was worked out at follows, then what a
  compact costs and what the chat has carried since the last compact. While no compact is needed yet, the card reads
  `not needed yet`, with `the count starts near 100K` under it, which is the size where a count begins. The Budget row
  is hidden while the cache is expired.
- Prompts: every prompt that finished since the last compact, newest first, with its requests and its cost. A prompt
  whose text is not kept reads `(no typed prompt)`.
- Saved by compacting: how much the compacts the mod made for you have saved in this chat so far. After a compact,
  every request reads fewer old messages from the cache. The mod adds up what those requests did not have to pay, then
  takes off what the compacts and the checks cost. If you come back to a chat after its cache expired, the first
  request also counts the cost of writing the whole old chat to the cache again, which the compact spared you. The
  figure can be below zero, for example `-$0.48` right after a compact, before any request has gained from it, and it
  is shown that way. The line also shows how many compacts there were. It is hidden until the mod has made one.
- Checks: how many of your prompts the mod checked, the typical wait they caused (the median), and what the two model
  calls of the checks cost together. Hidden until a prompt has been checked.
- estimate off by: once a checked prompt with an estimated request count has finished, the average number of requests
  the estimate missed by. No estimate is made once the budget is used up, so this line may never appear.
- Compact now: compacts the chat, like the band's button. It is hidden while Claude is working, while a compact runs,
  and while a prompt is being checked. Whenever it shows, it is the highlighted button: filled in the editor, and the
  primary button on the terminal. It has no key of its own, so a letter typed while the pane has the focus cannot start
  a compact.
- Cost graph: one column for each of the newest 16 prompts since the last compact, with the prompt's number under it.
  Each column stacks four colours, one for each part of what the prompt cost:

  | Colour | Part | What it is |
  |---|---|---|
  | Orange | cache read | Reading the old messages from the prompt cache. |
  | Blue | cache write | Writing messages to the prompt cache. |
  | Gold | output | What Claude wrote. |
  | Purple | new input | The input that was not read from the cache. |

  Next to the heading is the cost of all the prompts the mod has kept. That is every prompt since the last compact, or
  the newest 50 once the list is full, and the heading then says "over the newest 50 prompts". Under the graph, a
  legend gives each part's share of the cost across all the prompts that are split this way. A prompt saved by an
  earlier version of the mod has only a total, so its column is grey and labelled "not split". The columns are scaled
  to the dearest prompt shown. In the editor the graph is a picture with no hover, so read the exact figures in the
  prompt list under it. On the terminal it is drawn with coloured block characters. Where two parts meet inside a full
  character, it shows both colours: the lower part in the block and the upper part behind it. A partly filled character
  at the top of a column takes the colour of its larger part.
- Keys on the terminal: while the pane has the focus, `1`, `2` and `3` choose Auto compact "Off", "Ask me each time"
  and "Compact automatically", and `i` turns Idle compact on or off. Press "Compact now" with a click, or with Enter
  once the focus is on it. The chosen Auto compact option is highlighted. The Idle compact row reads `[x]` when it is
  on and `[ ]` when it is off. In the editor you use the buttons and the dropdown, and a drawn checkbox next to the
  Idle compact button shows whether it is on.

The mod counts what a compact saves until the next compact of any kind (its own, Claude Code's own, or one you typed).
Then it stops, because the chat is no longer the one it was counting for. Like every other figure here, this is an
estimate at list price.

Without a known price for the model, the Now and Budget rows are left out.

## Auto compact

The first time a chat's budget is used up and a prompt would be checked, the band asks once how the mod should act,
with this notice:

> When your budget for this chat is used up, Compactwise can compact the chat before your next prompt. To decide, it
> sends a short digest of the chat and your new prompt to Claude Sonnet through your own Claude Code account. A check
> costs about 2 cents and holds your prompt for a few seconds. A compact replaces the earlier messages with a summary.

Three buttons answer it:

- Off: the mod never compacts before a prompt. "Compact now" still shows when no request is left.
- Ask me each time: when the check finds new work, the band asks whether to compact first.
- Compact automatically: when the check finds new work, the mod compacts and then sends your prompt.

A prompt you type while the mod is busy with an earlier one is not lost:

- If the mod is compacting for an earlier prompt, your new prompt is sent after it, in order.
- If the band is asking, your new prompt closes the question. Both prompts are sent as they are, in order, without a
  compact.

Until you press one, the mod acts as if "Off" were chosen. The choice applies to all your chats. You can change it in
the Auto compact row of the details pane, with the dropdown in the editor or the keys `1`, `2` and `3` on the terminal.
Until you choose, the dropdown reads "Not chosen". If the choice cannot be saved, a short message says so and the row
stays as it was.

## Idle compact

The last row of the details pane is a switch, off by default. Press it to turn idle compact on or off. The choice
applies to all your chats. If it cannot be saved, a short message says so and the switch stays as it was. In the editor
a drawn checkbox next to the button shows whether it is on. On the terminal the button reads `[x]` or `[ ]`.

With the switch on, the mod compacts a chat you have left alone 2 minutes before its prompt cache expires, but only if
all of these are true at that moment:

- Claude is not working.
- The mod is not checking or holding a prompt.
- The cache is still warm, with at least 30 seconds left. If your computer was asleep, the moment has passed and the
  mod does nothing.
- Nothing has compacted the chat since its last request, Claude Code's own compaction included.
- The chat is larger than what your past compacts left behind, on average.
- Compacting now, plus writing the smaller chat to the cache when you come back, costs less than writing the whole chat
  to the cache when you come back.

A compact that is skipped or fails gets a short message, the same as with "Compact now". The rule assumes you will come
back to the chat. If you never do, the compact was wasted.

## Prices

All figures are estimates at list price, not a bill.

Every request also pays for its new input and its output. The band leaves those out, because they do not depend on how
old the chat is.

On a subscription you are not billed per token. The figures then show what the same usage would cost at list price,
which is still a fair measure of how much of your allowance a request uses.

If the mod has no price for a model, the band shows the context but no costs. Add a price with the option below. Use it
too when your prices differ from the list, for example on Amazon Bedrock or Vertex AI.

## Options

To change these, run `/plugin configure compactwise` in a chat. The mod reads them when a session starts, so restart
Claude Code afterwards.

| Option | Default | What it does |
|---|---|---|
| Keep the first words of each prompt | on | Saves the first 60 characters of each prompt on this computer, so the list of prompts can show them. Turn off to save only the counts. |
| Extra model prices | empty | Prices for models the mod does not know, or to replace a listed price. Dollars per million tokens, written model=input/output/cacheRead and separated by commas. Example: my-model=3/15/0.3 |

## What the mod stores

The mod keeps each chat's data in the chat's own transcript, which Claude Code keeps on your computer. That is the list
of prompts since the last compact with the requests and cost of each, the sizes measured after the last compact, the
last reading of the prompt cache, and the dollars carried since the last compact. Each prompt's cost is kept as four
amounts: reading the cache, writing to the cache, Claude's output, and new input that was not cached. A prompt saved by
an earlier version keeps only its total. The transcript also holds the figures behind the two tracking lines of the
details pane in the same way: what the compacts saved and cost, and what the checks cost, with the waits and estimates
of the last 50 checks. With "Keep the first words of each prompt" turned off and Claude Code restarted, the mod saves
no prompt text from then on. First words saved before that stay in the chat until its next compact, or until 50 newer
prompts have replaced them.

The mod's own store, also on your computer, holds what all your chats share: the auto compact choice, the idle compact
switch, the request counts of your last 20 prompts (which set the size of a large prompt), and the sizes your last 20
compacts left behind (which idle compact compares a chat with).

The mod itself makes no web request, starts no program, and reads and writes none of your files. Anything it sends goes
through Claude Code, to the same provider your chats go to, in two cases. The first is a compact the mod starts:
"Compact now", a compact before a prompt, or idle compact. That is Claude Code's own compact, with the mod's
instructions for the summary and, before a prompt, the prompt that is waiting. The second is the check.

With auto compact set to "Off", or before you choose, no prompt is checked. With "Ask me each time" or "Compact
automatically", the mod checks a prompt you type once your next prompt has room for no more requests than one of your
large prompts takes. The check sends a digest of the chat and your new prompt to Claude Sonnet through your own Claude
Code account. The digest is not stored, and it can be up to about 16,000 characters long. It also holds the first words
of up to eight of this chat's earlier prompts (the five most recent and the three that took the most requests), each
with the number of requests it took. With "Keep the first words of each prompt" turned off, none of them is sent. Slash
commands, prompts with images or @-mentions, and prompts sent while Claude is working are never checked.

## Limits

- The band has tests on the terminal and in the VS Code extension. The desktop and mobile apps draw it from the same
  code but have no tests of their own.

## Development

```
npm install
claude --plugin-dir .     # loads the mod from this folder and writes its type files
npm run check             # type check
npm test                  # the mod's tests
npm run validate          # the checks the plugin directory runs
```

Claude Code writes the type files in `.claude-plugin/types/` the first time it loads the mod, so run the second line
once before the type check.

## License

MIT. See [LICENSE](LICENSE).
