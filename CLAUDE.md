# Poker Trainer

A poker training app for Anthony's dad: simulate poker situations, ask the player what they would do, grade the decision, and explain the optimal play from statistics and game state.

## The player
- Anthony's dad: experienced casual player, not a solver grinder. Plain language, no jargon without a one-line explanation. Big readable cards, big tap targets, works on phone and desktop browser.
- The goal is better decisions, not memorizing charts. Every grade must teach *why* in one or two sentences.

## Core loop (v1)
1. Deal a situation: No-Limit Hold'em, player's hole cards, position, stack sizes, pot, board (preflop/flop/turn/river), action so far, bet facing the player.
2. Player chooses: fold / call / raise (with sizing options).
3. Grade immediately: optimal / good / mistake / blunder, with the math shown simply:
   - Hand equity vs a reasonable opponent range (Monte Carlo simulation is fine)
   - Pot odds: "You need to win about X% of the time to call profitably; your hand wins about Y%."
   - Expected value of each option in big blinds
   - Position and stack-depth notes when they matter
4. Next hand. Track score over time: accuracy by street and by decision type, so weak spots are visible.

## Design principles
- Decisions, not outcomes: grade the choice with the information available, never by whether the card came. Say so in the UI.
- Honest ranges: state the assumed opponent range in plain words ("assuming he bets his strong hands and some draws") so the grade is checkable.
- Start simple, deepen later: v1 = preflop + flop decisions, one opponent, fixed stack (100bb). Add turn/river, multiway, short stacks, and tournaments only after v1 is fun.
- No real money, no accounts, no gambling mechanics. Training only.
- Fast: a hand every 20-30 seconds. Keyboard shortcuts on desktop (F/C/R), taps on phone.

## Tech
- Anthony's call, but default: single-page web app, no build step if possible, deployable as static files (Cloudflare Workers/Pages like the Korean game). Keep the poker math (evaluator, equity simulation) in pure, unit-tested modules separate from UI.
- Card rendering: text/CSS/SVG cards, no image assets needed.
- Save progress in localStorage; no backend for v1.

## Roles
- Anthony directs and playtests. Claude Code builds.
- Slothy (Muse) wrote this brief and can help with poker math/design questions in chat.

## First task
Build a playable v1 prototype: deal preflop and flop spots, fold/call/raise, equity + pot-odds grading with plain-language explanation, session score. Then stop and let Anthony try it before adding depth.
