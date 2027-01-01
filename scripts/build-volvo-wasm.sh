#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
# Emscripten 4.0.20, standalone reactor with no desktop terminal/audio APIs.
em++ -std=c++17 -O3 -DNDEBUG -Ivendor/firing-order vendor/firing-order/pig-engine.cpp \
  --no-entry -sSTANDALONE_WASM -sALLOW_MEMORY_GROWTH=0 -sINITIAL_MEMORY=33554432 \
  -sEXPORTED_FUNCTIONS='["_pig_init","_pig_hold","_pig_render"]' \
  -o public/assets/audio/volvo-engine.wasm

chmod 644 public/assets/audio/volvo-engine.wasm
