#!/bin/bash
set -eu
out=$(mktemp -d)
clang++ -std=c++14 -fsanitize=undefined,bounds -O1 tests/smoke.cpp -o "$out/test"
"$out/test" > "$out/frames.raw"
clang -I"$1" -c "$1/tjpgd.c" -o "$out/jpg.o"
clang++ -std=c++14 -Itests/mock -I"$1" tests/loop.cpp "$out/jpg.o" -lz -o "$out/loop"
"$out/loop" < "$2"
echo "Raw RGB565 frames in $out"
