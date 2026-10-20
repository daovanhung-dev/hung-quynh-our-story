# October 20 garden model credits

The scene loads only the models listed here using the local Three.js GLTFLoader and Meshopt decoder. It does not fetch models from a remote host at runtime. The wooden bench is original Three.js geometry; no human-character or guitar model is bundled.

- `sparrow-microsoft.glb` — rigged Sparrow model, MIT License, Copyright (c) 2020 Microsoft. Source library: [CodeLove 3D Models](https://models.codelove.in/models/bird-sparrow-01). The wings are animated in the garden scene.
- `butterfly-rukh3d.gltf` — animated butterfly by Rukh3D, CC BY 4.0. The file is bundled byte-for-byte from the [ASCII Butterfly repository model](https://github.com/riki-k-dev/ascii-butterfly/blob/main/public/Model/butterflyDraco.gltf) (SHA-256 `c02f0aadc6d5368cac63c9a1c32e893c2a43b44c7559604106ffd5bdc31f1d0a`); the original creator and license are listed on the [Sketchfab model page](https://sketchfab.com/3d-models/butterfly-d642db74a3fa491a8143bd088b408094). The garden modifies the original scale, heading, banking and flight path while retaining its three wing animation clips.
- `quaternius-bamboo.glb` — Quaternius “Bamboo” clump, Public Domain (CC0). Source: [Poly Pizza model page](https://poly.pizza/m/FUgtfvqgMx). The culms are horizontally narrowed for the garden scale; the branch leaves and wind motion are original Three.js geometry in `garden-bamboo.ts`.

The pavilion, bench and layered rose meshes are original Three.js geometry. The [Quaternius Buildings Pack](https://quaternius.com/packs/buildings.html) (CC0) informed pavilion detailing. The [Rose model by jeremy](https://poly.pizza/m/ckI9DnS00xZ) (Creative Commons Attribution; version not specified on the page) was viewed as a visual reference only; no mesh or texture from it is bundled.

The MIT license text is retained in `LICENSE-MIT.txt` for the Sparrow model. Private memory photos stay in the site's existing gallery pipeline and are not loaded into the 20/10 garden.
