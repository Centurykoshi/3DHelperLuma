# Luma · V36

A browser-based 3D drawing reference studio for posing figures, studying anatomy and facial planes, and exploring light. Built with JavaScript, HTML, CSS and Three.js.

## Run locally

From this folder, run `python -m http.server 8000 --bind 127.0.0.1` or use `py` in place of `python` on Windows. Open [Luma](http://127.0.0.1:8000/). You can also serve this folder with VS Code Live Server.

Use a WebGL-capable browser. Opening index.html directly from disk can block model loading. No npm installation or build is required.

## Repository layout

- `dist/` contains the editable application source, models, runtime libraries, shaders and attribution files. Keep this folder in Git.
- `tools/` contains tests and asset preparation scripts. Some preparation scripts require external donor data. All runtime assets are included.
- The root index redirects into `dist/` using a relative URL. A static host can also serve `dist/` directly.

## Tests

From `dist/`, run `node ../tools/test-arm-profile.mjs` with Node 24 to check the V36 elevated arm contours. Additional test scripts are in `tools/`.

## Credits

Preserve the asset credits and license files in dist, including the Asaro, CheRa, BodyParts3D, University of Denver, Poly Haven, Three.js and computer vision notices. Anatomical fits and regional labels are approximate artist references.

App snapshot from commit `ca15d02229376f9d1e0bd1f1830d2a1c2f5a1769`.
