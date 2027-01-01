# Complete the 8

**[Try it live](https://complete-the-8.vercel.app)**

An unofficial interactive concept for Save8, India's AI shopping agent. It shows why a shopping agent waits before it buys, without charts or forms. Two coins, one deal:

- **Top coin, the right time.** It turns to face you as the price gets better.
- **Bottom coin, the right way to pay.** It turns to face you as you add offers that work together.

When both face you, they make an 8. Press and hold to buy.

**This branch adds a wallet.** It holds your money and cards, and shows what you'd keep if you bought that day. Discounts drop into it, notes fly out when the agent pays, and the 8 lands inside as the money you saved. The live link shows the version without the wallet.

![The finished 8](preview.png)

## Controls

| Do this | What happens |
|---|---|
| Drag sideways, scroll, or use the arrow keys | Travel through January |
| Grab a coin and turn it | It spins with your throw, then returns to the angle the deal gives it |
| Throw or tap a card in the wallet | It hits the coin and its discount drops into the wallet, or it bounces off with a reason. Tap it again to take it off |
| Press and hold the 8 | The agent waits for the day, then pays from the wallet |
| "What if the forecast is wrong?" | The agent holds off and finds the next best day |

It follows the system's reduced-motion setting, and works with a keyboard.

## Run it

```
npm install
npm run dev     # http://localhost:5188
npm test
npm run build   # static site in dist/
```

## Deploy

`dist/` is a plain static site with no outside requests. On Vercel, import the repo: `vercel.json` already sets the build command and output folder. Any other static host works too.

## Where things are

- `src/deal.js`: prices, days, offer rules and what the wallet keeps, with no graphics
- `src/objects.js`: coins, cards, wallet, notes and studio lighting
- `src/main.js`: springs, gestures, words and the main loop
- `src/sound.js`: every sound, made in the browser with no audio files. It starts at the first touch, and on iPhone it respects the silent switch

Not made by or linked to Save8. All prices, offers and forecasts are invented. Built with three.js; fonts are League Spartan and Inter (SIL Open Font License).
