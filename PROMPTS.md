# Prompts

## Grok: the solo game

Sent on 2026-11-30 in a new chat on grok.com (free account, model picker on Fast, the default).
The architecture part is the one from the Gemini Canvas sample (empty `createWorld()`, a start
spot per `addPlayer()`, `setInput()` for every player, bots driven inside `step()`), plus "Paste
the complete HTML file in one code block" so the file can be copied in one click.

> Build a small browser game as a single HTML file called "Crown Keeper" (plain Canvas 2D, no
> frameworks, no external libraries) and show it in a preview so I can play it here. Gameplay: 4
> round knights in a square arena (800x800 units) move with WASD/arrow keys with drift (velocity +
> friction). One crown starts in the middle; touching it picks it up. Ramming the crown holder at
> speed knocks the crown loose and it lands a short distance away (the old holder can't pick it
> back up for 1 s). The holder moves 15% slower. The first knight to hold the crown for 20 seconds
> in total wins, then a results screen and restart. The human plays against 3 simple bots. VERY
> IMPORTANT architecture: put ALL game rules in one block between the exact lines
> /* RULES:BEGIN */ and /* RULES:END */, with NO window, document, canvas, audio,
> requestAnimationFrame or timers inside, and no export keyword. The world is plain data
> (objects, arrays, numbers, strings; no classes or Maps). The block defines createWorld() that
> returns a world with no players, addPlayer(world, id, name, isBot) that places each new player
> at its own free start spot (up to 4 players, any ids), removePlayer(world, id), setInput(world,
> id, {up,down,left,right}) that works for every player, step(world, dt) that moves bot players
> itself with botInput() and returns an array of events ({type:'grab', id}, {type:'knock', by,
> from} and {type:'win', winner}), and botInput(world, id) using only positions and who holds the
> crown. Everything else (rendering, keyboard input, calling step() at 60 Hz) stays outside the
> block. Paste the complete HTML file in one code block.

Grok answered with the whole file in one HTML code block (548 lines) and a short "how to play".
The code block's **Preview** button opened a side pane (**Preview** / **Source** tabs) where the
game played: the bots chased the crown and each other. **Copy code** on the block put the exact
file on the clipboard; it is kept unchanged as `artifact/crown-keeper.html` (git tag `before`).

No follow-up prompt was needed: `createWorld()` returns no players, `addPlayer()` takes the first
free corner and gives each knight its color, `setInput()` accepts every player and `step()` drives
the bots, as asked.
