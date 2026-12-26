# Wook pendant menu

Power on with BOOT released. Tap a row on the round screen, or tap BOOT to move the gold highlight and hold BOOT for 0.55 seconds to open it. Release after opening. Hold BOOT for 1.4 seconds to return to the menu or saved loop list.

@@if chumbii
- **Chumbii** keeps touch gestures. Tap BOOT to change colour. Hold until Call appears (0.65 seconds), then release before 1.4 seconds to call him.
@@end
@@if orbit
- **Orbit Explorer** lets you drag a planet and release it around the sun.
@@end
@@if ouroboros
- **Ouroboros** — pull the head inward, steer toward fruit and avoid the coils.
@@end
- **My loops** appears after the first successful LOOP1 transfer. Select a numbered recording and choose **Play**, **Replace**, **Delete** or **Back**. Tap BOOT during playback to cycle through the built-in and saved loops. Hold BOOT for 1.4 seconds to return to the list.

## Managing recordings

New transfers append up to three recordings. When full, select **Replace** for one loop and leave the USB prompt showing while starting the next transfer. Choose **Cancel** to keep it. If the transfer fails, select **Replace** again before retrying. **Delete** asks for confirmation and renumbers later entries. It removes the entry without securely erasing its flash data.

Each upload needs a contiguous free area in one of two @@bank_mib@@ MiB banks. The previous copy stays intact during a replacement. If the new clip does not fit, try a shorter clip or remove an unwanted recording first.

@@if chumbii
A successful CHUM2 transfer opens Chumbii.
@@end

RESET restarts the board at the menu. Leave BOOT released during reset. Wait until USB transfers finish before using the controls.

## Pending pendant checks

Verify the four rows fit the circular bezel, test touch and BOOT selection, check the saved recording after a restart, and confirm a failed USB transfer leaves the previous recording available. Check frame rate and touch latency on hardware.

New uploads reuse identical bytes from the first JPEG without changing the image. The controller still accepts the original USB packets and reads older saved loops. Older firmware cannot read the compact records. To roll back, restore the full backup from before the upgrade.
