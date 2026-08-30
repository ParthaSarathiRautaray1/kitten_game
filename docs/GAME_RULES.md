# Blast Deck — Rulebook (v1)

Blast Deck is a fast, chaotic elimination card game for **2–5 players**. Somewhere in the deck
are **Blast** cards. Draw one without a **Shield** and you're out. The last player standing wins.

All terminology, card names and rules in this document are original to this project.

---

## 1. Components

| Card          | Kind       | Count in deck                    | Effect                                                                                                |
| ------------- | ---------- | -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Blast**     | `BLAST`    | players − 1                      | Drawn: you are eliminated unless you immediately play a Shield.                                       |
| **Shield**    | `SHIELD`   | 6 total (1 dealt to each player) | Neutralises a Blast you drew. You then secretly place the Blast back anywhere in the deck.            |
| **Skip**      | `SKIP`     | 4                                | End your turn without drawing.                                                                        |
| **Strike**    | `STRIKE`   | 4                                | End your turn without drawing. The next player must take **2** turns.                                 |
| **Rebound**   | `REBOUND`  | 4                                | Reverse turn direction, then end your turn without drawing.                                           |
| **Mix**       | `MIX`      | 4                                | Shuffle the deck.                                                                                     |
| **Scout**     | `SCOUT`    | 5                                | Privately look at the top 3 cards of the deck.                                                        |
| **Trade**     | `TRADE`    | 4                                | Choose a player. They must give you a card of **their** choice.                                       |
| **Nullify**   | `NULLIFY`  | 5                                | Cancel the action card just played (any player can play it, even off-turn). Nullify can be Nullified. |
| **Creatures** | `CREATURE` | 4 each × 5 species               | No effect alone. Play a **matching pair** to steal a random card from a chosen player.                |

Creature species: **Ember Fox**, **Storm Owl**, **Mud Toad**, **Frost Hare**, **Thunder Yak**.

Exact counts live in [`src/game/rules/config.ts`](../src/game/rules/config.ts) and can be
re-balanced without touching the engine.

## 2. Setup

1. Remove all Blast and Shield cards from the deck.
2. Shuffle the remainder and deal each player **7** cards.
3. Give each player **1 Shield**. Put the remaining Shields into the deck
   (at least 1, so the deck never lacks a spare).
4. Insert **players − 1** Blast cards into the deck.
5. Shuffle. Place the deck face down. The player in seat 0 goes first; play proceeds clockwise.

## 3. A turn

A turn has two phases:

### 3a. Action phase (optional, repeatable)

Play **any number** of action cards, one at a time, from your hand. Each played card goes to the
discard pile and resolves after a short **reaction window** (see §4) unless Nullified.

Skip, Strike and Rebound **end your turn immediately** (no draw). Everything else lets you
continue acting.

### 3b. Draw phase (mandatory)

If your turn has not ended via Skip/Strike/Rebound, you **must draw one card** from the top of
the deck. Drawing ends your turn.

- If the card is **not** a Blast, add it to your hand.
- If it **is** a Blast:
  - If you hold a Shield you **must** play it. The Shield is discarded and you choose where to
    put the Blast back into the deck (any position from top to bottom, hidden from others).
  - Otherwise you are **eliminated**. The Blast is discarded and your hand is discarded.

### 3c. Multiple turns

If a Strike was played on you, you owe **2** turns. Each turn is a full action + draw cycle.
Playing Skip uses up **one** owed turn. Playing Strike while you still owe more than one turn
passes **all** of your remaining owed turns (including the current one) plus 2 to the next
player, so a chain of Strikes stacks: 2 → 4 → 6… Once you are down to your last owed turn a
Strike passes on just 2. Rebound also uses up one owed turn. Owed turns are forfeited if the
player is eliminated.

## 4. Nullify and the reaction window

When any action card (everything except Shield, Creature-pairs excluded — see below) is played,
a **reaction window** opens (default 5 seconds, tunable). During that window **any living player,
including the one who played the card**, may play **Nullify** to cancel it. A Nullify opens a new
window in which another Nullify may cancel _it_, and so on. When the window closes (or all players
pass), the stack resolves: an odd number of Nullifies means the original card is cancelled; an
even number means it resolves normally.

Creature pairs and Trade **can** be Nullified. Shields **cannot** (a Shield resolves instantly).
Nullifying a Skip/Strike/Rebound means the player's turn continues and they must still draw.

## 5. Targeted cards

- **Trade**: the target enters a _trade response_ state and must pick one card from their hand to
  give. Play pauses until they do (or the turn timer picks a random card).
- **Creature pair**: the target's hand is not shown; a random card is transferred immediately.
- You cannot target yourself or an eliminated player. If the target's hand is empty the card
  resolves with no effect.

## 6. Elimination and winning

- Eliminated players take no further turns, cannot play Nullify, and cannot be targeted.
- Their hand and the Blast they drew go to the discard pile.
- The game ends **immediately** when only one living player remains. That player wins.
- If the deck is empty when a player must draw, the discard pile (minus Blasts already removed)
  is not reshuffled — by construction a Blast is always drawn before the deck runs out, because
  the deck contains `players − 1` Blasts and each Blast eliminates a player or is re-inserted.

## 7. Timers (server-enforced)

| Timer           | Default | On expiry                                     |
| --------------- | ------- | --------------------------------------------- |
| Reaction window | 5 s     | Stack resolves.                               |
| Turn            | 60 s    | Server draws a card for the player.           |
| Trade response  | 20 s    | Server gives a random card.                   |
| Blast placement | 20 s    | Server places the Blast at a random position. |

Timers are optional per game; a game can be created with timers disabled.

## 8. Information

| Information              | Visible to                                             |
| ------------------------ | ------------------------------------------------------ |
| Own hand                 | Owner only                                             |
| Others' hand **size**    | Everyone                                               |
| Deck order               | Nobody (server only); Scout reveals top 3 to the scout |
| Deck size                | Everyone                                               |
| Discard pile             | Everyone                                               |
| Blast placement position | Placer only (others see only that it happened)         |
| Card given via Trade     | Both parties                                           |
| Card stolen via pair     | Both parties                                           |
