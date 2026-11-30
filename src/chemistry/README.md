# WhatIf Chemistry Lab

Run the Vite development server from the repository root and open
[the Chemistry Lab preview](http://localhost:3000/src/chemistry/).
The preview works with the Vite server alone. It opens on the starter shelf
with an empty vessel. Use **pH indicator** to switch experiments or
**Circuit Bench** to open the existing bench on the same server.

Walk up to the shelf and click a 3D bottle or its formula label to grab it.
Carry it to the vessel and look at the rim. When the rim lights up, hold
**E**, press and hold the vessel, or use **Hold to pour**. Each completed
hold adds one dose. Press **R** or choose **Put back** to free your hand.
Reactions begin when the reagent lands and can show bubbles, liquid
color, or solids. Typed commands such as `add oxygen with nitrogen`
remain available.

Drag on the scene to look around. With the scene focused, use WASD or
the arrow keys to move. On touchscreens, use the walk buttons.
**Recenter view** returns to the starting view.
Enable **Voice guide** to hear the latest observation, explanation, and
safety note through an installed browser speech voice.

Use a shelf name or a typed molecular formula such as `add C6H12O6`.
The vessel records formulas outside the starter shelf and reports when
the model lacks data for the mixture.
Use `link switch to spark` and `toggle switch` to activate the virtual input.
The vessel displays its current contents in simulated reaction units.
Reaction rules cover selected examples. Acid, base, and precipitation
examples assume aqueous reagents. Use `reset` to clear the vessel and switch.

Choose a bottle to add a sample. Choose **Universal indicator**, then
click an untested cup. The bench keeps each tested cup and its simulated
pH visible for comparison. **Reset bench** clears the cups.

The typed controls support `add <sample>`, `apply indicator to <sample>`,
and `reset`. Sample names are `lemon juice`, `distilled water`, and
`baking soda solution`.

Run the Chemistry tests from the repository root with
`node --test src/chemistry/*.test.mjs`.
