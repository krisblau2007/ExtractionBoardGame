# Extraction dungeon crawler (working title)

A turn-based extraction RPG that runs in your browser.

## Before you start

Install [Node.js](https://nodejs.org). Then open a terminal in this folder (in VS Code: **Terminal → New Terminal**) and run this once:

```
npm install
```

## Start the game

```
npm run dev
```

Keep this terminal open while you play. Changes to the code show up in the browser automatically, so there is no separate build step.

## Open it in a browser

Go to **http://localhost:5173**

If that port is already in use, the game picks another one. The terminal shows the address to use, next to "Local".

## Stop the game

Click in the terminal where the game is running and press **Ctrl+C**.

Closing that terminal also stops it. Closing only the browser tab does not.

## Build the finished version

You only need this to publish the game or to try the published version.

```
npm run build
npm run preview
```

The first command puts the finished game in the `dist` folder. The second runs it at **http://localhost:4173**. Stop it with **Ctrl+C**.

## Run the tests

```
npm test
```

## Edit the game's data

With the game running (`npm run dev`), open **http://localhost:5173/editor**. It edits the cards, items, enemies,
loot pools, dungeons, room shapes, fixed floors and rules in `src/data`, previews generated floors, checks them as you go, and saves them back to the files, laid out as
they are written by hand. A game open in another tab reloads with the change.

The editor only exists while `npm run dev` runs. It is not part of the published game.

## Troubleshooting

**"npm is not recognized":** close VS Code completely and reopen it. If that doesn't help, reinstall Node.js.
