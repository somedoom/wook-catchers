# Wook • Windows and Mac installation

This is an experimental standalone firmware for the **Waveshare @@label@@ with @@flash@@ MB flash**. Verify that exact board name before use. The chip check cannot identify the display or its wiring. [Waveshare hardware notes](https://docs.waveshare.com/@@docs@@)

@@if amoled
**USB bench build.** Display, touch, USB and battery operation still need hardware checks. The original 240 × 240 canvas is mapped to 466 × 466 without filtering. Check @@chip@@ before proceeding.

@@end
## Your kit

@@variant@@

These are native pendant editions. The browser demo has additional effects and gestures. Confirm the installer recognizes an existing Chumbii update if you need to retain saved loops. Cancel if it warns that settings will be replaced.

## One-time installation

1. Open the unzipped folder in File Explorer or Finder. Connect the pendant with a USB data cable and close other serial tools. Keep BOOT released.
2. On Windows, use **Extract All**, then double-click **Install firmware.cmd**. On Mac, double-click **Install firmware.command**. Keep all files together. Python 3 (3.12 recommended, with the Python launcher on Windows) and internet access are needed the first time to install esptool in a separate environment.
3. Choose the board by number. Wait for the full @@flash@@ MiB backup and verification. Keep the backup and its checksum private under **Chumbii Backups** in your home folder. It can contain settings and personal data.
4. Only type **INSTALL@@word@@** if you want to replace the previous firmware, modes and settings. Keep USB connected until verification finishes. Press RESET after the installer reports verification succeeded. The menu shows your selected presets.
5. To return to the previous firmware, run **Restore Backup.cmd** on Windows or **Restore Backup.command** on Mac, select the same board and original dated backup, then follow the prompts. This makes another backup before restoring. On a failed flash keep the original backup. If auto-connect fails, hold BOOT, tap RESET, release BOOT and retry.

## Sending from Studio

Use the matching Wook Studio build in desktop Chrome. For local testing, open the Studio preview. USB is only needed to send changes.

@@if chumbii
- **Chumbii** — open Edit colours, choose your five colours and select **↑ Pendant → Send via USB**. Wait for confirmation. The pendant saves five colours and the swim seed. Its 240 × 240 drawing blends each part with the water in RGB565. The browser uses a separate renderer. Check timing and colours on your display.
@@end
- **Loop mixer** — choose **Play & capture**, paint, press **Stop**, then **Send loop → Send via USB**. Try two seconds first. Leave the tab open until confirmed. New transfers fill **My loops** with up to three recordings. Choose a numbered loop and **Replace** before sending to overwrite it. A new transfer requires enough contiguous free space alongside the old recordings. The device plays silent rendered frames with a touch ring. It does not decode the existing WOOK command exports or reproduce per-mode touch physics. Limit 720 frames at 12 fps, @@bank_mib@@ MiB, 32 KiB per frame. At 115200 baud a detailed loop can take minutes. On interruption wait 12 seconds before retrying.
- Hold BOOT for 1.4 seconds to return to the menu, then choose an installed preset or **My loops**. RESET restarts at the menu. See [Navigation](Navigation.md).

## Evidence and limits

Built for ESP32-S3. Bootloader and application image hashes verified. Desktop tests cover the animation, gesture state, menu, preset validation, simulated backup/restore, and Chrome loop packets through the firmware JPEG decoder using mock flash and serial. Mock tests covered migration, three recordings, replacement, deletion, CRC rejection, timeout and a failed directory write. The installer preserves settings on recognized menu builds with matching partitions. Other installs can clear saved recordings. COM port selection and installer logic were simulated. The Windows launcher has not been run on Windows. No board was connected. Still verify the actual USB handshake, backup/restore, boot, display orientation, touch alignment, frame rate, reboot retention and battery life on hardware.


Motion references — [Grendelkhan, 4–11 s](https://commons.wikimedia.org/wiki/File:Chrysaora_achlyos_swimming_downwards_in_tank.gk.webm) shows the edge spreading while the distal arms trail. [Gh5046, 3–11 s](https://commons.wikimedia.org/wiki/File:Chrysaora_fuscescens-Sea_nettle_(jellyfish).ogv) shows long curves persisting through the next stroke. The first desktop frames bunched the strands. Stronger near-root flow kept the revised strands extended. The turn and rainbow are artistic choices.

## Rebuild and tests

Use Arduino CLI 1.3.1, esp32:esp32 2.0.17, @@display_library@@GFX 2.0.1, BusIO 1.17.4, TJpg_Decoder 1.1.0 and Python esptool 4.8.1. Run ./build.sh in this folder. The installer uses the merged image in release. With Clang, zlib and the JPEG library source installed, run tests/run.sh /path/to/TJpg_Decoder/src tests/studio.packet and compile and run tests/navigation.cpp and tests/parts.cpp separately with C++14. Run python3 -B tests/installer_check.py with esptool installed.
