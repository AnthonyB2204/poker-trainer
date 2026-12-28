# Poker Trainer

Simulates No-Limit Hold'em situations, asks what you would do, grades the decision, and explains the optimal play with the math in plain language — hand equity, pot odds, and expected value.

Built for Anthony's dad. Training only: no real money, no accounts.

See `CLAUDE.md` for the design brief.

## Run it

Needs Node 16 or newer. There is nothing to install and no build step.

    npm start               # http://localhost:8080
    npm start -- --lan      # also reachable from a phone on the same Wi-Fi
    npm test

## Put it online

Cloudflare's free plan serves the `public/` folder (set up in `wrangler.jsonc`). Needs `wrangler` and Node 22 or newer:

    wrangler deploy

## Where things are

- `public/js/assumptions.js`: every guess about how opponents play, next to the sentence the player sees. If a grade looks wrong, start here.
- `public/js/analyze.js`: the value of each choice, and the grade thresholds.
- `public/js/evaluator.js`, `equity.js`, `ranges.js`, `flop.js`: poker math.
- `public/js/spots.js`: which situations get dealt.
- `public/js/explain.js`: the wording of the feedback.
- `public/js/progress.js`: score and weak spots, saved in localStorage.
- `public/js/app.js`: the screen.

After changing an assumption, check the advice still makes sense:

    npm run charts          # best preflop play for all 169 hands
    node tools/flops.js     # best flop play by hand strength and bet size

The values are estimates from a simplified model of a typical opponent, not solver output.
