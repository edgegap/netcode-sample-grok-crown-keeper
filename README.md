# How to make a multiplayer game with Grok

![Make Your Grok Game Multiplayer](docs/images/card.jpg)

A worked example you can follow step by step: **Grok** (grok.com) writes a single-player browser
game as one HTML file that plays in its preview pane, then **Edgegap** takes it online with one
authoritative server per match, plus a matchmaker if you want a Find match button. Crown Keeper, a
4-knight game where you grab the crown, ram whoever holds it to knock it loose, and win by holding
it for 20 seconds in total, is the game built here.

This repo is a recipe, not a live demo. Nothing in it runs on its own: you create your own Edgegap
app version (and matchmaker), play, and remove them when you're done. Each server stops itself when
its match ends, so you only pay while people play.

```
Grok ──writes──> artifact/crown-keeper.html  (one HTML file, solo game vs bots,
                            │  rules between        plays in Grok's preview)
                            │  /* RULES:BEGIN */ ... /* RULES:END */
                            │
     tools/split-artifact.mjs ──copies the block──> client/rules.js (ES module, generated)
                                                       │
your page ──Find match──> Edgegap matchmaker ──starts──> one Node.js server per match
     <──────────── wss://<id>.pr.edgegap.net:<port> ──  runs rules.js at 60 Hz,
                                                        fills seats with bots,
                                                        stops itself after the match
```

Verified on Edgegap on 2026-11-30: two browser tabs joined one server in Toronto directly
(`?server=`) and played a match with two bots, and the server stopped itself afterwards; two
headless players then played a full match on a second server (a bot kept the crown for 20 s), and
that server stopped itself about 20 seconds after the results screen. Through the matchmaker, two
headless players were matched onto one server in 15 seconds, played a full match, and the server
stopped itself 11 seconds after it; then two browser tabs clicked **Find match** and landed on the
same server with two bots. Cost of a match: one 0.25 vCPU server for about a minute.

## What you need

- A Grok account (grok.com; Grok asks you to sign in before it answers). The game here was made on
  a free account with the model picker on Fast, the default.
- An Edgegap account (app.edgegap.com). The free tier is enough: one matchmaker that stops about
  3 hours after each start, one server at a time.
- Node.js 22 to run the split script, the local tests and the setup script, and Docker to build the server image (or a GitHub repo: Actions can build it for you).
- An Edgegap API token (app.edgegap.com > Account > API tokens), used by `scripts/edgegap-setup.mjs`.
- Optional but recommended: an AI coding agent with the Edgegap MCP server connected
  (`https://mcp.edgegap.com/mcp`). Its `edgegap-grok` skill holds the prompt, the split script, the
  server templates, the matchmaker config and the tests used here.

## Values you will fill in

| Placeholder | Where it comes from | Where it goes |
|---|---|---|
| `<registry-project>` | `POST /v3/container-registry` (the setup script prints it; looks like `edgegap-xxxxxxxx`) | Image name |
| Edgegap API token | Edgegap dashboard > Account > API tokens | `EDGEGAP_API_TOKEN` environment variable, or the GitHub secret of the same name (never in the code) |
| `<image-tag>` | The setup script or the Server image workflow summary (UTC `YYYYMMDD-HHMM`) | App version tag and name, `matchmaker/crown-keeper.json` |
| `<server-url>` | Your deployment's `gameport` address: `wss://<fqdn>:<external port>` | `?server=` on the page URL (step 6) |
| `<page-origin>` | Where you serve `client/` (`http://localhost:8080`, `https://<org>.github.io`...) | `allowed_cors_origins` in `matchmaker/crown-keeper.json` |
| `<matchmaker-url>`, `<matchmaker-token>` | Printed by the setup script (`/v3/managed-services/matchmaking/instances/<id>/access`) | `client/config.js` |

The matchmaker Auth Token is a client token: it can only ask for matches and is made to ship in
game pages. Never put your Edgegap API token in the page, the repo or the image.

## Set up with the API

One script does steps 4, 5 and 7 with the Edgegap API (v3), no dashboard needed: it creates your container registry if needed, builds the image and pushes it with a short-lived credential (deleted after the push), creates the app `crown-keeper` and a version named with a UTC timestamp, creates and starts a matchmaker from [`matchmaker/crown-keeper.json`](matchmaker/crown-keeper.json), and prints its URL and token. It needs Node.js 22 and Docker. Create an API token (app.edgegap.com > Account > API tokens), then:

```bash
export EDGEGAP_API_TOKEN="token <your API token>"
```

```bash
node scripts/edgegap-setup.mjs --origin https://<user>.github.io
```

PowerShell: `$env:EDGEGAP_API_TOKEN = "token <your API token>"`, then the same `node` command. `--origin` adds the origin that serves your page to `allowed_cors_origins` (`http://localhost:8080` is already there). The script is idempotent: it reuses the registry, the app and a matchmaker with the same `--name` (default `crown-keeper`). `--app`, `--version`, `--skip-image` and `--no-matchmaker` (stop after the app version) are in the script header; `--delete` stops and removes the matchmaker. The free tier runs up to 3 matchmakers per organization. Then put the printed URL and token in `client/config.js` (or `client/config.local.js`) and run `MM_URL=<url> MM_TOKEN=<token> node tests/e2e.mjs crown-keeper 2`. The token is the matchmaker's client token, not your Edgegap API token.

### The same steps with curl

`$EDGEGAP_API_TOKEN` holds `token <your API token>`; `<tag>` is a UTC timestamp such as `20261217-1530`.

1. **Registry** (idempotent, no body; returns `registry_host` and `project`):

   ```bash
   curl -X POST https://api.edgegap.com/v3/container-registry -H "Authorization: $EDGEGAP_API_TOKEN"
   ```

2. **Short-lived credentials** (returns `id`, `username`, `secret`), then log in, build, push, and delete them:

   ```bash
   curl -X POST https://api.edgegap.com/v3/container-registry/short-lived-credentials -H "Authorization: $EDGEGAP_API_TOKEN" -H "Content-Type: application/json" -d '{"label":"crown-keeper"}'
   ```

   ```bash
   echo "<secret>" | docker login registry.edgegap.com --username "<username>" --password-stdin
   ```

   ```bash
   docker build --platform linux/amd64 -f server/Dockerfile -t registry.edgegap.com/<project>/crown-keeper:<tag> .
   ```

   ```bash
   docker push registry.edgegap.com/<project>/crown-keeper:<tag>
   ```

   ```bash
   curl -X DELETE https://api.edgegap.com/v3/container-registry/short-lived-credentials/<id> -H "Authorization: $EDGEGAP_API_TOKEN"
   ```

3. **App and version**: 256 CPU units, 512 MB, port `7777` named `gameport` with protocol WS and TLS Upgrade on, max duration 30 minutes, the three env vars from step 5:

   ```bash
   curl -X POST https://api.edgegap.com/v1/app -H "Authorization: $EDGEGAP_API_TOKEN" -H "Content-Type: application/json" -d '{"name":"crown-keeper","is_active":true,"image":"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="}'
   ```

   ```bash
   curl -X POST https://api.edgegap.com/v1/app/crown-keeper/version -H "Authorization: $EDGEGAP_API_TOKEN" -H "Content-Type: application/json" -d '{"name":"<tag>","is_active":true,"docker_repository":"registry.edgegap.com","registry_profile":"Edgegap","docker_image":"<project>/crown-keeper","docker_tag":"<tag>","req_cpu":256,"req_memory":512,"req_video":0,"max_duration":30,"restart_policy":"never","envs":[{"key":"EMPTY_TIMEOUT_S","value":"15"},{"key":"FIRST_JOIN_TIMEOUT_S","value":"60"},{"key":"RESULTS_SECONDS","value":"8"}],"ports":[{"name":"gameport","port":7777,"protocol":"WS","to_check":true,"tls_upgrade":true}]}'
   ```

4. **Matchmaker**: set `profiles["crown-keeper"].application.version` in `matchmaker/crown-keeper.json` to `<tag>` (and add your page's origin to `allowed_cors_origins`), then create the instance with that file as `config`, start it, and read its URL and token:

   ```bash
   curl -X POST https://api.edgegap.com/v3/managed-services/matchmaking/instances -H "Authorization: $EDGEGAP_API_TOKEN" -H "Content-Type: application/json" -d '{"name":"crown-keeper","config":<contents of matchmaker/crown-keeper.json>,"tier":"free","location":null,"service_version":"3.3.3"}'
   ```

   ```bash
   curl -X POST https://api.edgegap.com/v3/managed-services/matchmaking/instances/<id>/start -H "Authorization: $EDGEGAP_API_TOKEN"
   ```

   ```bash
   curl https://api.edgegap.com/v3/managed-services/matchmaking/instances/<id>/access -H "Authorization: $EDGEGAP_API_TOKEN"
   ```

Prefer the dashboard? Container Registry, Applications and Matchmakers there offer the same steps.

## Step 1: Ask Grok for a game that can go online

On grok.com, start a new chat and send the prompt. Grok answers with the game as one HTML code
block; the block's **Preview** button opens a side pane (**Preview** / **Source**) where the game
runs. The server needs the rules on their own, so ask Grok to keep every rule between two exact
marker lines, with nothing from the browser inside. The file stays one file that plays in Grok's
preview, and a script copies the block out for the server (step 2).

The prompt used for Crown Keeper, verbatim, in a new chat (model picker on Fast):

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

For your own game, change the gameplay sentences and keep the architecture part as it is.

Why the prompt is shaped this way:

| Prompt detail | Why it matters online |
|---|---|
| Rules between `/* RULES:BEGIN */` and `/* RULES:END */`, no `window`/`document`/canvas/timers, no `export` | The file still plays in Grok's preview, and the block runs unchanged in Node.js on the server. No port, no drift between solo and online. |
| The world is plain data | The server sends its world over the network as JSON (under 1 KB here), and the page draws it with Grok's own renderer. |
| `createWorld()` with no players, a start spot per `addPlayer()`, `setInput()` for every player, bots moved inside `step()` | The server seats its own players with its own ids and fills the empty seats with bots. Asking up front means no fix prompt. |
| `step(world, dt)` returns events | The server forwards grabs, knocks and the win for effects, and ends the match on the win. |
| "Paste the complete HTML file in one code block" | One **Copy code** click gives the exact file. |
| Bumping, chasing, running away | The game still feels right with 50 to 100 ms of network delay. Pick slippery movement, pushing, slow shots or turn-based play; avoid precise platforming, rhythm or instant-hit aiming. |

**Play it before you save it.** Click **Preview** on the code block and check that the bots chase
the crown. Grok's Crown Keeper was right on the first answer; no follow-up prompt was needed.

**Get the file out.** Click **Copy code** on the HTML block and save the clipboard unchanged as
`artifact/crown-keeper.html`. That commit is tag `before` here. `PROMPTS.md` has the prompt.

**Done when:** the file plays solo with moving bots, and it contains both marker lines.

## Step 2: Split out the rules

```
node tools/split-artifact.mjs artifact/crown-keeper.html --page
```

- Copies the block into `client/rules.js`, adds `export { createWorld, addPlayer, ... }` for every
  top-level name, and marks the file as generated.
- Refuses a block that uses `window`, `document`, `canvas`, timers, `console`, `import`/`export` and
  other browser-only or module code, with the line, and refuses one that lacks any of the six
  functions.
- `--page` (first time only) writes `client/index.html`: the artifact with the block removed and its
  `<script>` turned into a module that imports the rules. This is the page you make online in step 3.

When you change the game later in Grok, save the new file over `artifact/crown-keeper.html`
and run `npm run split`. CI runs `npm run check:rules`, which fails when `client/rules.js` no longer
matches the artifact, so the server can never run old rules.

**Done when:** `npm run check:rules` prints `client/rules.js matches artifact/crown-keeper.html`.

## Step 3: Add online play

The prompt for an AI coding agent with the Edgegap MCP:

> Make this Grok game online multiplayer on Edgegap. Use the Edgegap MCP and its
> edgegap-grok skill. Keep the solo mode, add a Find match button, 2 to 4 players per match,
> bots fill empty seats. Ask me before you create anything in my Edgegap account.

What gets added (all of it is in this repo, ready to copy):

| File | What it does |
|---|---|
| `tools/split-artifact.mjs` | Step 2: the rules block becomes `client/rules.js`; `--check` keeps them in sync. |
| `server/main.js`, `room.js`, `edgegap.js`, `util.js` | Edgegap templates: connections, phases (waiting, countdown, playing, over), bots, the self-stop when the match ends. |
| `server/game.js` | About 80 lines that wrap `client/rules.js`: take the four buttons from players, seat them in join order (Grok's `addPlayer()` gives each one the next free corner and its color), run `step()` (it moves the bots), score each player by the whole seconds they held the crown, send the world 20 times a second. The only server file you adapt to your game. |
| `client/online.js`, `client/net.js` | Find match through the Edgegap JS SDK, then the WebSocket to the match server, with retries while the server boots. |
| `client/index.html` | Grok's page, plus about 90 lines: Find match / Local server / Cancel buttons and a status line above the arena, drawing the server's world with Grok's renderer, easing knights (and the crown on the holder's head) between updates, waiting and countdown drawn on the canvas, your knight labelled "(you)", closing the socket when the tab closes. Space / R still restarts solo only. |
| `client/config.js` | `<matchmaker-url>` and `<matchmaker-token>`, empty until step 7. |
| `server/Dockerfile` | Node 22 image with `server/` and `client/rules.js`. |
| `tests/local-match.mjs` | Two headless players play a full match against a local server. Runs in CI on every build. |
| `tests/e2e.mjs` | The same through the real matchmaker and a real Edgegap server, then checks the server stopped itself. |

The server never trusts the browser: it only accepts four booleans, and decides movement, rams,
knocks and the crown timer itself. Grok's page set the human's input with a constant id (`'you'`):
that stays for solo play, and online the page uses the server's player id to label your knight.
Colors live in the world (each knight gets one in `addPlayer()`), names are drawn on the canvas and
the status line uses `textContent`, so there was no HTML to escape.

**Done when:** `npm install && npm run test:local` prints `PASS`, and two tabs on the local page
(**Local server :7777**) see the same match.

## Step 4: Build the server image with GitHub Actions

`.github/workflows/server-image.yml` builds the server on every push to `main` (and on demand),
checks the rules match the artifact, runs the local match test, and pushes the image to the
Edgegap Container Registry as `registry.edgegap.com/<registry-project>/crown-keeper:<image-tag>`.

One-time setup in the GitHub repo (Settings > Secrets and variables > Actions): the secret
`EDGEGAP_API_TOKEN` (the value starts with `token `). The workflow asks the Edgegap API for a
short-lived registry credential, pushes with it, and deletes it afterwards. No registry password is
stored anywhere. To skip GitHub, `node scripts/edgegap-setup.mjs` does the same from your computer
(see "Set up with the API" below).

> **Pitfall:** `docker/build-push-action` adds provenance attestations by default, which wrap the image in a multi-manifest index; Edgegap then fails with "Unable to pull image from registry". This workflow uses a plain `docker build` and `docker push`, which pushes a single-platform manifest. If you switch to build-push-action, set `provenance: false` and `sbom: false`.

**Done when:** the workflow's summary shows `Pushed registry.edgegap.com/...:<image-tag>`.

## Step 5: Create the app version

`node scripts/edgegap-setup.mjs` creates the application `crown-keeper` and this version for you (`POST /v1/app`, `POST /v1/app/crown-keeper/version`; raw calls in "Set up with the API"). The dashboard form (Applications > Create application) takes the same values:

| Setting | Value | Why |
|---|---|---|
| Version name | `<image-tag>` | Easy to match builds to versions. |
| vCPU | 0.25 (512 MB RAM) | Plenty for a 4-player Node.js match. |
| Registry | Edgegap (registry.edgegap.com), repository `<registry-project>/crown-keeper`, tag `<image-tag>` | Pull credentials are filled in for the Edgegap registry. |
| Max duration | 30 minutes | A backstop: the server normally stops itself much earlier. |
| Restart policy | Never | A crashed match should end, not restart half-played. |
| Port | 7777, protocol **WS**, name `gameport`, **TLS Upgrade on** | Pages on https can only open `wss://`. Edgegap adds TLS in front, so the server stays plain `ws`. |
| Env `EMPTY_TIMEOUT_S` | 15 | Stop 15 s after the last player leaves. |
| Env `FIRST_JOIN_TIMEOUT_S` | 60 | Stop if nobody connects. |
| Env `RESULTS_SECONDS` | 8 | Results screen length before the server stops. |

To ship a new server build later, change the tag on the version and save. Running matches are not
affected.

**Done when:** the version shows the port `7777 WS gameport` with TLS Upgrade `true` and the three
env vars.

## Step 6: Play online without a matchmaker

The quickest way online, and enough for playing with friends: start one server and share its
address.

1. Create a deployment of `crown-keeper` / `<image-tag>` near the players (`POST /v2/deploy`, the
   dashboard's Deployments > Create deployment, or your coding agent's `edgegap_deploy` through the Edgegap MCP).
2. When it is Ready, copy the `gameport` address: `wss://<fqdn>:<external port>` is `<server-url>`.
3. Everyone opens `<page>?server=<server-url>`. The page joins that server straight away. Bots fill
   the empty seats, and the match starts 15 seconds after the first player joins.

**Done when:** two windows on that URL play the same match, and the deployment disappears from the
list by itself once the match is over and everyone has left.

## Step 7: Add the matchmaker (optional)

For a **Find match** button that groups strangers and starts a server for each match:

1. Run `node scripts/edgegap-setup.mjs --origin <page-origin>` (see "Set up with the API"): it fills
   `application.version` in `matchmaker/crown-keeper.json` with your `<image-tag>`, adds every
   `<page-origin>` to `allowed_cors_origins` (the file starts with `http://localhost:8080`), creates
   the matchmaker instance, starts it, and prints its **API URL** and **Auth Token**.
2. Put them in `client/config.js` (or a git-ignored `client/config.local.js` with the same shape, or
   `?mm=<url>&token=<token>` on the page URL).

The profile `crown-keeper` matches 2 to 4 players. After 20 seconds in the queue, a lone player gets a
match on their own and bots fill the other seats, so nobody waits forever.

**Done when:** the matchmaker is running and **Find match** on the page says "Searching for
players...".

## Step 8: Prove it end to end

1. Serve the page: `npm run client`, then http://localhost:8080 (or publish `client/` with
   `.github/workflows/pages.yml`, and add `https://<org>.github.io` to the CORS list).
2. Actions > **Matchmaker e2e** > Run workflow (it reads `client/config.js`). Two headless players
   queue, land on the same server, play a match, and the test checks that the server stopped
   itself. The passing run for this example:

   ```
   e2e-1: SEARCHING after 2s
   e2e-1: MATCH_FOUND after 13s
   e2e-1: HOST_ASSIGNED after 15s
   server: wss://<id>.pr.edgegap.net:<port>
   result: e2e-2 keeps the crown!; scores: e2e-2 20, e2e-1 0, Rusty (bot) 0, Zed (bot) 0
   deployment stopped itself 11s after the match
   PASS
   ```

   The same two headless players can also play on a server you started yourself in step 6:
   `SERVER_URL=wss://<fqdn>:<external port> node tests/local-match.mjs`.

3. Open the page in two browser windows and click **Find match** in both within 20 seconds. Both
   land in the same match with two bots, on a server near you. `?autoplay=1` on the URL starts
   Find match on page load.
4. `GET /v1/deployments` (or the Deployments list in the dashboard) shows nothing of yours running after the match.

**Done when:** the e2e workflow prints `PASS` and the two windows played one match together.

## Step 9: Clean up

Nothing here should run non-stop:

- Each match server stops itself when the match ends (or 15 s after everyone leaves, or 60 s if
  nobody joins; 30 minutes at most). Stop a direct deployment from step 6 yourself if nobody joined
  it.
- **Stop or delete the matchmaker** when you're done testing: `node scripts/edgegap-setup.mjs --delete`
  removes it. On the free tier it stops by itself about 3 hours after each start; rerun the script (or
  `POST .../instances/<id>/start`) for the next session.
- If you published the page, players only get "Could not find a match" while the matchmaker is
  off; **Play vs bots** keeps working. Unpublish it (Settings > Pages) if you don't want it up.
- The app version, registry images and the GitHub secret cost nothing while idle.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `split-artifact: markers not found` | The file lost the marker lines. Ask Grok to put back the exact lines `/* RULES:BEGIN */` and `/* RULES:END */`. |
| `split-artifact: the rules block uses browser-only or module code` | It names the line. Ask Grok to move that code outside the block (drawing, sounds and timers belong to the page). |
| CI fails at "client/rules.js matches the artifact's rules block" | You saved a new file without running `npm run split`. Run it and commit `client/rules.js`. |
| Deployment log: "Unable to pull image from registry" | no provenance/SBOM attestations in the build (plain `docker build`), check the push log, then put the new tag on the version. |
| Find match fails immediately in the browser | The page's origin is missing from `allowed_cors_origins`, the matchmaker is stopped, or `client/config.js` has the wrong URL or token. |
| "Server starting, connecting (n/10)" | Normal for a few seconds after a server is assigned. If it never connects, check the port is WS with TLS Upgrade on. |
| Matched but the page shows nobody else | Both players must queue within 20 seconds of each other, or each gets their own match with bots. |
| Servers keep running | Check the env vars in step 5 and that restart policy is Never. The 30-minute max duration stops them anyway. |

## Make your own

1. Run the step 1 prompt with your own game idea, keeping the architecture part. Play it, then save
   the file as `artifact/<game>.html`.
2. Copy `tools/`, `server/`, `client/online.js`, `client/net.js`, `client/config.js`, `tests/`,
   `matchmaker/` and `.github/workflows/` from this repo, run the split with `--page`, then adapt
   `server/game.js` to your rules (mostly the snapshot fields), `playLikeABot()` in
   `tests/headless-player.mjs`, and the online part of `client/index.html`.
3. Follow steps 4 to 9 with your own placeholders (set `--app`, `--name` and the profile name in `scripts/edgegap-setup.mjs` and `matchmaker/`).

## Repo layout

- `artifact/crown-keeper.html`: Grok's file, unchanged. The source of the rules.
- `PROMPTS.md`: the prompt, and what Grok did.
- `tools/split-artifact.mjs`: copies the rules block into `client/rules.js`, checks it, keeps it in sync.
- `client/rules.js`: generated from the artifact. Imported by the page and by the server.
- `client/index.html`: Grok's page with online play added; `client/online.js`, `net.js`, `config.js`: Edgegap JS SDK matchmaking, the WebSocket client, the matchmaker settings.
- `server/`: room, phases, bots, self-stop (Edgegap templates); `game.js` wraps the rules.
- `matchmaker/crown-keeper.json`: matchmaker config, sent to the Edgegap API by `scripts/edgegap-setup.mjs`.
- `scripts/edgegap-setup.mjs`: registry, image push, app version, matchmaker, URL and token, all through Edgegap API v3.
- `tests/`: local match test and matchmaker end-to-end test.
- `.github/workflows/`: server image build, matchmaker e2e, optional GitHub Pages.

## Run locally

```
npm install
npm run server        # ws://localhost:7777
npm run client        # http://localhost:8080 -> "Local server :7777" (open two tabs)
npm run test:local    # rules in sync + two headless players play a full match
```

Credits: game design, rules and renderer by Grok (grok.com); Edgegap integration from the
Edgegap MCP skills (`edgegap-grok`, `edgegap-chat-canvas`, `edgegap-threejs`).

License: MIT (see `LICENSE`).
