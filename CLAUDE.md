# Poker Trainer

A poker training app for Anthony's dad: simulate poker situations, ask the player what they would do, grade the decision, and explain the optimal play from statistics and game state.

## The player
- Anthony's dad: experienced casual player, not a solver grinder. Plain language, no jargon without a one-line explanation. Big readable cards, big tap targets. Web only, phone-first: Anthony Dec 28, 2026 — get it running straight in the web, no need to worry about desktop for this.
- The goal is better decisions, not memorizing charts. Every grade must teach *why* in one or two sentences.

## Core loop (v1) — Anthony's design, Dec 28, 2026
"It just gives you a situation. Maybe current cards, current bet or option, current flop — basically all context needed to make a decision. Then you make a decision. Then it grades your decision, tells you what would have been best, and then shows probabilities to reinforce its best choice."

1. Present ONE decision with all context needed: No-Limit Hold'em, player's hole cards, position, stack sizes, pot, board/flop, action so far, current bet facing the player.
2. Player decides: fold / call / raise (with sizing options).
3. Grade the decision, name what would have been best, then show the probabilities that reinforce the best choice:
   - Win probability (hand equity vs a reasonable opponent range; Monte Carlo simulation is fine)
   - Pot odds: "You need to win about X% of the time to call profitably; your hand wins about Y%."
   - Expected value of each option in big blinds, best option highlighted
   - One plain sentence on why, plus position/stack notes only when they change the answer
4. Next situation immediately. Track score over time: accuracy by street and by decision type, so weak spots are visible.
No hand plays out to showdown, no opponents acting after the decision — the decision and its grade are the whole game.

## Design principles
- Decisions, not outcomes: grade the choice with the information available, never by whether the card came. Say so in the UI.
- Honest ranges: state the assumed opponent range in plain words ("assuming he bets his strong hands and some draws") so the grade is checkable.
- Start simple, deepen later: v1 = preflop + flop decisions, one opponent, fixed stack (100bb). Add turn/river, multiway, short stacks, and tournaments only after v1 is fun.
- No real money, no accounts, no gambling mechanics. Training only.
- Fast: a hand every 20-30 seconds, taps only. Portrait phone layout is the target; it just shouldn't break if opened wider.

## Tech
- Web app from day one, phone-first portrait. Single-page, no build step if possible, deployable as static files (Cloudflare Workers/Pages like the Korean game) so Anthony can send his dad a link. Keep the poker math (evaluator, equity simulation) in pure, unit-tested modules separate from UI.
- Card rendering: text/CSS/SVG cards, no image assets needed.
- Save progress in localStorage; no backend for v1.

## Roles
- Anthony directs and playtests. Claude Code builds.
- Slothy (Muse) wrote this brief and can help with poker math/design questions in chat.

## First task
Build a playable v1 prototype and get it live on the web (Cloudflare, like the Korean game) so Anthony can open it on his phone: deal preflop and flop spots, fold/call/raise, equity + pot-odds grading with plain-language explanation, session score. Then stop and let Anthony try it before adding depth.
