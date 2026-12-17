# Model design

Notes on 3D models: where to find free ones, what their licences allow, and how to fit
them to this game. Researched 17 December 2026. Licences change, so check each asset's
own page on the day it is downloaded.

## What this means for the art style

Most free, safe-to-use game models are **low-poly and stylised**. If the game picks that
style, models from several sources can be mixed and still look like one game. A
realistic style would mean paying for models or making them.

Suggested direction (not decided): low-poly, with a slightly chunky "painted miniature"
look, a small shared colour palette, and figures standing on bases. Free packs are a
starting point to modify, not the final look. Every character must still pass the IP
check below.

## Licences in short

| Licence | Use in the game | Change it | Credit needed | Notes |
|---|---|---|---|---|
| CC0 | Yes, also if sold | Yes | No | The safest choice. |
| CC BY | Yes, also if sold | Yes | **Yes** | Credit the author and the source in the game's credits. |
| CC BY-SA | Yes | Yes | Yes | Changed versions must carry the same licence. **Avoid**: it can spread to our own work. |
| CC BY-ND | Yes | **No** | Yes | **Avoid**: no changes allowed, and we want to change things. |
| CC BY-NC | **No, if the game ever earns money** | Yes | Yes | **Avoid**: it rules out selling the game later. |
| Store or "royalty free" | Usually yes | Usually yes | Usually no | Read each store's terms. Usually forbids passing the raw files on. |

Rules for this project:
- Prefer CC0. CC BY is fine if it is recorded in the asset log below.
- Never use NC, ND or SA assets, even as placeholders, since placeholders tend to stay.
- Keep the downloaded licence file next to each asset.

## Free and paid versions of free packs

Many CC0 creators (Quaternius, KayKit and others) offer a free version and a paid
"source" or "pro" version of the same pack.
- **Both hold the same models.** The paid version adds the creator's original project
  files (such as `.blend`), with the full rig and the controls for posing and
  animating. Some also add extra engine-ready exports.
- **The free version is enough for almost all edits.** Blender opens FBX, OBJ and glTF
  files, so shapes, colours and textures can all be changed, parts added or
  removed, models combined, and the result exported again.
- **Editing is allowed either way.** CC0 covers the free download too. Paying is
  about convenience, not permission.
- **When paying saves real work:** making new animations, or heavily reshaping a rigged
  character. Imported files keep the bones and existing animations, but lose the
  animator's handles, so new posing is slower.
- **Plan:** start with free versions. Buy the paid version of the one character base
  we build the hero and classes on, which also supports its creator.
- Check each pack's listing for what its paid version actually adds before buying.

## Where to find models

### KayKit (Kay Lousberg): CC0
<https://kaylousberg.itch.io/kaykit>
- **Dungeon Remastered**: over 200 stylised dungeon pieces and props. Walls, floors,
  chests, barrels, doors. Could replace our placeholder walls, doors and loot.
- **Character Pack: Adventurers**: 4 textured, rigged and animated characters. A base
  for the hero to change (body, armour pieces, salvage-tech additions).
- **Medieval Hexagon**: over 200 stylised hex tiles, buildings and props. Its hex
  tiles may suit our board directly. The hexagon part was remastered into a newer
  version; use that one.
- Kay asks that unmodified copies are not resold or claimed as our own. That is fine
  for using them in a game.

### Quaternius: CC0
<https://quaternius.itch.io/>
- Over 250 models across many packs, all downloadable for free.
- **Animated Knight** and **LowPoly RPG Characters**: rigged, with idle, walk, run,
  attack and death animations. Another base for the hero and for human enemies.
- **Sci-Fi Essentials Kit**: animated robot enemies, guns and crates. A start for
  the "futuristic" half: husks, automatons and salvage.
- **Modular Sci-Fi MegaKit**: over 270 modular pieces for sci-fi rooms.
- Check the licence on each pack's own page; most are CC0, but not every listing
  says so.

### Kenney: CC0
<https://kenney.nl/assets>
- **Hexagon Kit**: over 70 hex models in OBJ, FBX and glTF. Very clean and simple.
- **Mini Dungeon**: 20 small dungeon models. Check which file formats it comes in.
- Kenney's style is the simplest of the three and may look too plain next to KayKit.

### Poly Pizza: mixed licences
<https://poly.pizza>
- Over 7,000 low-poly models from many authors. A search engine more than a pack.
- **The licence differs per model** (CC0 or CC BY). Check every one and log CC BY
  credits.

### Poly Haven: CC0
<https://polyhaven.com>
- Textures, lighting (HDRIs) and models, all CC0, with glTF downloads.
- Realistic, so its models will not match a low-poly style. Its HDRIs are still useful
  for board lighting, and its textures for stone or metal surfaces.

### Sketchfab: mixed licences
<https://sketchfab.com>
- Huge. Search with "Downloadable" turned on and filter by licence.
- Many models are CC BY (credit needed), and some are NC, ND or SA (avoid).
- Quality and style vary widely. Good for one-off props, poor for a matching set.

### Mixamo (Adobe): free animations
<https://www.mixamo.com>
- Thousands of free character animations, applied automatically to any humanoid
  model.
- Reportedly allowed in commercial games without credit, as long as the animations
  are part of the game and the raw files are not offered as a separate product.
  This comes from Adobe forum posts, not the terms themselves; read Adobe's Mixamo
  FAQ before relying on it.
- In a web game the model files can be downloaded by anyone who digs into the page.
  That is normal for browser games, but worth knowing.

### AI-generated models (Meshy, Tripo and others)
- Fast for rough shapes, but output often needs cleanup before it works as a game
  asset: messy geometry, no rig, uneven style.
- **Meshy free plan**: CC BY 4.0, commercial use with credit to Meshy. Paid plans give
  a private licence with no credit needed.
- **Tripo free plan**: sources disagree on whether commercial use is allowed, and
  Tripo says its own pages are not fully consistent. Treat it as placeholder-only
  unless a paid plan is used.
- **Steam** requires games to disclose AI-generated content that players see, such as
  art. That is shown on the store page. AI coding tools do not need disclosing.
- Prompts and reference images must not name or copy other IP, or the result carries
  the same problem.

## Fitting models to this game

- **Format:** glTF (`.glb`). Three.js loads it directly with `GLTFLoader`. Every source
  above offers it, or Blender can convert to it.
- **Tool:** Blender (free) for changing, combining and recolouring models.
- **Size and direction:** about 1 unit tall before the board's `MINI_SCALE`, feet at
  the origin, facing +Z. Hexes are 1 unit from centre to corner.
- **Budget:** keep each miniature small (low-poly, one material where possible) so a
  full board stays fast in a browser and on weaker laptops. Compress files with
  Draco or meshopt when there are many.
- **Animations** the board already uses: idle, move (hop), attack, hit and death. Name
  clips the same in every model (`Idle`, `Walk`, `Attack`, `Hit`, `Death`) so one piece
  of code plays them all.
- **Gear on the hero:** name meshes or bones by equipment slot (`helmet`, `body`,
  `boots`, `hand-1`, `hand-2`, `amulet`). Today's rare-gear tint looks for those
  parts, and later the slots can hold real item models.
- **One palette:** many low-poly packs colour models from a small texture of colour
  swatches. Swapping in our own palette texture makes models from different packs
  match. Check how each pack is coloured before relying on this.

## IP check for every character and model

Same genre is fine; the same look is not. Before a model goes in, ask: would someone
who knows the original say "that's a [thing]"? Avoid in particular Warhammer 40k's
signature look: oversized pauldrons with chapter icons, gothic purity seals, the
specific helmet shapes and names like "Space Marine". Draw from several real-world
sources at once (monastic orders, diving suits, industrial machinery) so no single
source dominates.

## Asset log

Every third-party asset in the game, so credits and licences can be checked at any
time.

| Asset | Source and link | Author | Licence | Changed? | Used for |
|---|---|---|---|---|---|
| (none yet) | | | | | |

## Sources

- [KayKit: all packs](https://kaylousberg.itch.io/kaykit),
  [Dungeon Remastered](https://kaylousberg.itch.io/kaykit-dungeon-remastered),
  [Adventurers](https://kaylousberg.itch.io/kaykit-adventurers),
  [Medieval Hexagon](https://kaylousberg.itch.io/kaykit-medieval-hexagon)
- [Quaternius on itch.io](https://quaternius.itch.io/),
  [Standard and Source contents (itch.io reply)](https://itch.io/post/8657605),
  [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html),
  [LowPoly Bundle](https://quaternius.itch.io/quaternius-lowpoly-bundle),
  [Animated Knight](https://quaternius.itch.io/lowpoly-animated-knight),
  [Sci-Fi Essentials Kit](https://opengameart.org/content/sci-fi-essentials-kit)
- [Kenney Hexagon Kit](https://kenney.nl/assets/hexagon-kit),
  [Kenney Mini Dungeon](https://www.kenney.nl/assets/mini-dungeon)
- [Poly Pizza fact sheet](https://poly.pizza/docs/press)
- [Poly Haven FAQ](https://polyhaven.com/faq)
- [Sketchfab licence filters](https://sketchfab.com/blogs/community/refine-downloadable-model-searches-with-new-license-filters),
  [Introduction to Creative Commons licences](https://sketchfab.com/blogs/community/an-introduction-to-creative-commons-licenses)
- [Mixamo FAQ thread on Adobe's forum](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775)
- [Meshy pricing and licences](https://docs.meshy.ai/en/webapp/pricing),
  [Tripo on AI model licensing](https://www.tripo3d.ai/blog/commercial-use-ai-3d-models)
- [Steam's AI disclosure changes (PC Gamer)](https://www.pcgamer.com/software/ai/steam-updates-ai-disclosure-form-to-specify-that-its-focused-on-ai-generated-content-that-is-consumed-by-players-not-efficiency-tools-used-behind-the-scenes/)
