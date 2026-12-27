"""Compile the portable loop code for ESP32-S3 without opening a serial port."""

from pathlib import Path
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parents[1] / "firmware" / "procedural"

with tempfile.TemporaryDirectory() as temp:
    sketch = Path(temp) / "CompileProbe"
    shutil.copytree(HERE / "CompileProbe", sketch)
    for header in SOURCE.glob("*.h"):
        shutil.copy2(header, sketch)
    subprocess.run(["arduino-cli", "compile", "--build-path", str(Path(temp) / "build"),
                    "--fqbn", "esp32:esp32:esp32s3:FlashMode=dio,FlashSize=16M,CDCOnBoot=default,PSRAM=disabled",
                    str(sketch)], check=True)
