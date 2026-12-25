#!/bin/bash
set -eu
cd "$(dirname "$0")"
mkdir -p release
out=$(mktemp -d release/.build.XXXXXX)
trap 'rm -rf "$out"' EXIT
arduino-cli compile --build-property "compiler.cpp.extra_flags=-fno-exceptions -fno-unwind-tables -fno-asynchronous-unwind-tables" --fqbn esp32:esp32:esp32s3:FlashMode=dio,FlashSize=@@flash@@M,CDCOnBoot=@@cdc@@,PSRAM=disabled --build-path "$out" Chumbii
python3 -m esptool --chip esp32s3 merge_bin -o "$out/Chumbii-S3.bin" --flash_mode dio --flash_size @@flash@@MB --flash_freq 80m 0x0 "$out/Chumbii.ino.bootloader.bin" 0x8000 "$out/Chumbii.ino.partitions.bin" 0x10000 "$out/Chumbii.ino.bin"
(cd "$out" && shasum -a 256 Chumbii-S3.bin > SHA256SUMS)
python3 -B flash_guard.py "$out/Chumbii-S3.bin" @@flash@@
mv "$out/Chumbii-S3.bin" "$out/SHA256SUMS" release/
