# Firing Order (third-party source)

Upstream: https://github.com/Meenic/firing-order
Pinned commit: `dc060b54060f8f32d71622f90b04ef992350fa6d`.
Copyright (c) 2026 Meenic, MIT; see LICENSE.

The upstream `firing-order.cpp` and selected `engines/*.inc` files are unchanged.
`engines.inc` selects the automotive four, five, six, eight-cylinder and truck diesel sources.
The adapter offers a stock inline-four, diesel six, petrol V8, inline-five, a fictional
vintage inline-four and a fictional heavy-truck diesel V8. The latter two use explicitly
adapted sound parameters; neither is an exact recording or representation of a real model. `pig-engine.cpp` is the game
adapter: it calls the upstream library's Engine::hold and Studio::render for
the game's RPM, throttle, and gear changes. No real-world audio recording is used.

Rebuild the checked-in WASM using the official Emscripten SDK 4.0.20:
activate that version, then run `scripts/build-volvo-wasm.sh` from the game checkout.
The binary exports the init, hold, and render adapter and has no external WASM imports.

The public AudioWorklet consumes the game's changing RPM and throttle, renders samples
live at the upstream 48 kHz rate, and interpolates for other browser sample rates.
If WASM/AudioWorklet cannot run, the existing oscillator and road sound remain operational.
