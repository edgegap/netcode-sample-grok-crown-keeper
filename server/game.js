// Crown Keeper on the server. The rules are client/rules.js, generated from Grok's HTML file by
// tools/split-artifact.mjs: the same code the page runs for solo play. Here the server owns the
// world and players only send their four buttons.
// Implements the room.js game contract from the edgegap-threejs skill (assets/server/game.js).

import * as R from "../client/rules.js";
import { ranking } from "./util.js";

const r1 = (v) => Math.round(v * 10) / 10;

export function createGame() {
  let world = R.createWorld();
  let events = []; // grabs, knocks and the win since the last snapshot, for client effects

  return {
    name: "crown-keeper",
    // Bots fill every empty seat, so 1 to 4 humans always play a 4-knight match. A match ends when
    // someone has held the crown for 20 s in total; matchSeconds is only a backstop.
    config: { tickHz: 60, sendHz: 20, maxPlayers: 4, botFill: 4, matchSeconds: 240 },
    info: () => ({ arena: world.width, winTime: world.winTime }),

    addPlayer(p) {
      R.addPlayer(world, p.id, p.name, p.bot);
    },
    removePlayer(p) {
      R.removePlayer(world, p.id);
    },
    // Never trust the wire: four booleans, nothing else. step() drives the bots itself.
    input(p, msg) {
      R.setInput(world, p.id, { up: msg.up === true, down: msg.down === true, left: msg.left === true, right: msg.right === true });
    },
    // A fresh world for each match, seated in join order (Grok's addPlayer() gives each player the
    // first free corner and its color).
    start(room) {
      world = R.createWorld();
      for (const p of room.players.values()) R.addPlayer(world, p.id, p.name, p.bot);
      events = [];
    },
    reset() {
      world = R.createWorld();
    },

    // Score = whole seconds holding the crown, read from the world.
    update(dt, room) {
      for (const e of R.step(world, dt)) events.push(e);
      for (const rp of room.players.values()) rp.score = Math.floor(world.holdTime[rp.id] || 0);
    },

    result(room) {
      if (!world.finished) return null;
      const w = room.players.get(world.winnerId);
      return { winner: w ? `${w.name} keeps the crown!` : "Nobody keeps the crown!", ranking: ranking(room) };
    },
    timeUp(room) {
      const best = [...room.players.values()].sort((a, b) => b.score - a.score)[0];
      return { winner: `Time! ${best ? best.name : "Nobody"} held it longest`, ranking: ranking(room) };
    },

    // The world is plain data, so the snapshot is the world itself, rounded. The page draws it with
    // Grok's own renderer, and the test players feed it to botInput().
    snapshot() {
      const holdTime = {};
      for (const id in world.holdTime) holdTime[id] = r1(world.holdTime[id]);
      const s = {
        ...world,
        holdTime,
        crown: { ...world.crown, x: r1(world.crown.x), y: r1(world.crown.y), vx: r1(world.crown.vx), vy: r1(world.crown.vy) },
        players: world.players.map((p) => ({
          id: p.id, name: p.name, isBot: p.isBot, color: p.color, radius: p.radius, alive: p.alive,
          x: r1(p.x), y: r1(p.y), vx: r1(p.vx), vy: r1(p.vy), input: p.input,
        })),
        ev: events,
      };
      events = [];
      return s;
    },
  };
}
