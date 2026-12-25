# Cloth Lab
An independent English-only clothing reference adapted from [HandRef](https://github.com/moayuisuda/handref) (466996fd). Three bottoms, three tops and seven full-body outfits, including the source's interactive pose, material, crease, light and camera controls. The hand model, tracking and training datasets are not included. Each tab keeps its current garment and pose. Full body uses an articulated mannequin with arm, torso and leg controls. The skirt responds to leg contact during pose transitions. Run `npm run test:dresses` to verify both cuts and tab switching. Run `npm run test:modern` for the sleeveless patterns and cropped jacket. The jacket uses a separate set of panels in the cloth solver and a darker shade of the selected dress fabric.
 
Run `npm ci` and `npm run dev`; build with `npm run build`. Requires WebGL2 and WebGPU for live cloth. Click **?** for instructions and attribution. See LICENSE, NOTICE, and skirt-public/credits for original licenses.

## Luma integration

This source is the clothing-only adaptation of upstream HandRef 466996fd06950d689c0c94669e7b832b0a0a53dc, staged as Cloth Lab revision 5439538518d5618a9fc8a21cc92f1bf6ecef3625. It excludes the camera model, hand meshes and tracking/training datasets. The root Luma application remains a static site and has no new build-time dependency on this directory.

For changes, run `npm ci` and `npm run build` in this folder, then replace the contents of the repository's `../dist/cloth-lab/` with the contents of this folder's generated `dist/`. Preserve the credits and test the nested URL from the root Luma `dist/` first. Vite uses a relative base so the scripts, worker and model all resolve within the nested path.

The standalone and embedded versions use separate cloth archives. The same-origin embed contract is used to pause the renderer when returning to Luma and to resume it when reopening without changing the user's Freeze state.

## Backdrop and colored lighting

The Display inspector includes six backdrops, a custom color picker and hex entry, and adjustable approximate color bounce. The Lighting inspector has independent key, ambient and rim colors. Colors and bounce persist in this browser, separately from named cloth folds; resets restore the original color settings. Studio retains the original neutral ambient environment, and bounce 0 disables background tint. The actual hemisphere light approximates indirect diffuse color, with neutral room specular illumination; this is not global illumination. Notan and unshaded Line art intentionally remain tonal drawing studies. No pattern, collision or simulation worker changes.

Run `npm run test:studio` to check defaults, custom color validation, bounce direction and light independence.

## Fabric pulling

Click and drag directly on visible fabric; no Pull mode activation is required. The grab picks only the visible cloth face. Hold and drag; release to settle using the original bounded physics. Freeze folds (E) holds the last complete rendered native frame, not an uncomputed pointer location. Resume cloth (E) continues the simulation. Save folds retains named studies. Empty-space and modified drags control the camera; a second touch on the canvas relinquishes the fabric and starts pinch/pan until both fingers release.

## Fabric color and pose reset

Choose a Fabric color in the Garment panel with the native picker or validated hex. The original texture, seam relief, material finishes, body, light and hardware remain unchanged; Reset fabric color restores that garment's source albedo. Per-garment preferences persist locally and are separate from saved folds. Notan and Line art retain the original tonal drawing palette. Reset pose in the viewport's right glass toolbar restores the current garment's canonical Stand preset and clears joint edits, held state and grip, preserving the selected garment, fit, view, colors, lighting and saved data. Run `npm run test:fabric` for focused checks.
