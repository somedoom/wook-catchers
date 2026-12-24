"""Validate the exact merged image layout supported by the pendant kits."""

import hashlib
import struct
import sys
from pathlib import Path

APP_OFFSET = 0x10000
PARTITION_OFFSET = 0x8000
NVS_OFFSET = 0x9000
APP_LIMIT = 0x210000
MIB = 1024 * 1024
ERASED = 0xFF
# ESP32 Arduino core 2.0.17 bootloaders from the checked-in release kits.
BOOTLOADER_SHA256 = {
    8: '876f58f4c5e2b2a3eae9e025b29096f034af99f6617edae3676817306d306dcf',
    16: '1033730a6df733f53a7a347353c1c5450547f76e98e0746da633079310a563b9',
    32: '4f60c2d770b214388f67c0fcfa9d7fb07bd83ebb22dc09d16f62386166f854dc',
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate_esp_image(data, flash_mb):
    """Return the end of a complete ESP32-S3 bootloader or application image."""
    require(len(data) >= 24 and data[0] == 0xE9 and data[12:14] == b'\x09\x00',
            'Expected an ESP32-S3 image.')
    require(data[2] == 2 and data[3] == ((flash_mb.bit_length() - 1) << 4 | 0xF),
            'Unexpected flash size, SPI mode or clock.')
    require(1 <= data[1] <= 16 and data[23] == 1, 'Invalid ESP image header.')
    end = 24
    checksum = 0xEF
    for _ in range(data[1]):
        require(end + 8 <= len(data), 'Truncated segment header.')
        size = struct.unpack_from('<I', data, end + 4)[0]
        start = end + 8
        end = start + size
        require(end <= len(data), 'Truncated image segment.')
        for byte in data[start:end]:
            checksum ^= byte

    hash_start = (end | 15) + 1
    require(hash_start + 32 <= len(data), 'Truncated ESP image footer.')
    require(data[hash_start - 1] == checksum, 'Invalid ESP image checksum.')
    require(hashlib.sha256(data[:hash_start]).digest() == data[hash_start:hash_start + 32],
            'Invalid ESP image SHA-256.')
    return hash_start + 32


def partition_table(flash_mb):
    bank_size = 0x2F0000 if flash_mb == 8 else 0x600000
    entries = [
        (1, 2, NVS_OFFSET, 0x6000, b'nvs'),
        (0, 0, APP_OFFSET, APP_LIMIT - APP_OFFSET, b'factory'),
        (1, 0x40, APP_LIMIT, bank_size, b'bank0'),
        (1, 0x41, APP_LIMIT + bank_size, bank_size, b'bank1'),
    ]
    records = b''.join(struct.pack('<HBBII16sI', 0x50AA, *entry, 0) for entry in entries)
    marker = b'\xeb\xeb' + b'\xff' * 14
    return (records + marker + hashlib.md5(records).digest()).ljust(
        NVS_OFFSET - PARTITION_OFFSET, b'\xff')


def validate_image(image, flash_mb):
    require(flash_mb in (8, 16, 32), 'Unsupported pendant flash capacity.')
    require(APP_OFFSET < len(image) <= APP_LIMIT, 'Application exceeds its flash partition.')
    boot_region = image[:PARTITION_OFFSET]
    boot_end = validate_esp_image(boot_region, flash_mb)
    require(hashlib.sha256(boot_region[:boot_end]).hexdigest() == BOOTLOADER_SHA256[flash_mb],
            'Unexpected bootloader for this board profile.')
    require(all(byte == ERASED for byte in boot_region[boot_end:]),
            'Unexpected data after the bootloader.')
    require(image[PARTITION_OFFSET:NVS_OFFSET] == partition_table(flash_mb),
            'Unexpected partition table or partition checksum.')
    require(all(byte == ERASED for byte in image[NVS_OFFSET:APP_OFFSET]),
            'Unexpected data in the settings region.')
    app = image[APP_OFFSET:]
    require(validate_esp_image(app, flash_mb) == len(app), 'Unexpected data after the application.')


def load_release(path, flash_mb):
    image = path.read_bytes()
    checksum = path.with_name('SHA256SUMS').read_text().split()
    require(checksum == [hashlib.sha256(image).hexdigest(), path.name],
            'Firmware SHA-256 mismatch.')
    validate_image(image, flash_mb)
    return image


if __name__ == '__main__':
    try:
        load_release(Path(sys.argv[1]), int(sys.argv[2]))
    except (OSError, ValueError) as error:
        sys.exit(str(error))
