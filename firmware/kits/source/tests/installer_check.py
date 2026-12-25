"""Test the real installer entry point against a fake esptool subprocess."""

import hashlib
import io
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import installer as m

INSTALL = 'INSTALL@@word@@'
RESTORE = 'RESTORE@@word@@'


class InstallerTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.image = self.root / m.IMAGE.name
        self.image.write_bytes(m.IMAGE.read_bytes())
        self.image.with_name('SHA256SUMS').write_bytes(m.IMAGE.with_name('SHA256SUMS').read_bytes())
        self.board_flash = bytes([0xFF]) * m.SIZE
        self.mac = '10:20:30:40:50:60'
        self.flash_mb = m.FLASH_MB
        self.security = 'Secure Boot: Disabled\nFlash Encryption: Disabled'
        self.fail_call = None
        self.short_read = False
        self.calls = []
        self.writes = []
        self.board_reads = 0
        self.swap_board = False
        self.enterContext(patch.object(m, 'IMAGE', self.image))
        self.enterContext(patch.object(m, 'BACKUPS', self.root / 'backups'))
        self.select = self.enterContext(patch.object(m, 'select', return_value='COM11'))
        self.enterContext(patch.object(m.subprocess, 'run', side_effect=self.esptool))
        self.output = self.enterContext(redirect_stdout(io.StringIO()))

    def esptool(self, args, **kwargs):
        self.assertEqual(args[1:11], ['-m', 'esptool', '--chip', 'esp32s3', '--port', 'COM11',
                                      '--baud', '460800', '--after', 'no_reset'])
        command, *parameters = args[11:]
        self.assertIn(command, {'flash_id', 'get_security_info', 'read_flash',
                                'verify_flash', 'write_flash'})
        self.calls.append(command)
        if self.fail_call == len(self.calls):
            return SimpleNamespace(returncode=1, stdout='')
        output = ''
        if command == 'flash_id':
            self.board_reads += 1
            mac = '10:20:30:40:50:61' if self.swap_board and self.board_reads > 1 else self.mac
            output = f'ESP32-S3\nMAC: {mac}\nDetected flash size: {self.flash_mb}MB'
        elif command == 'get_security_info':
            output = self.security
        elif command == 'read_flash':
            self.assertEqual(parameters[:2], ['0', hex(m.SIZE)])
            Path(parameters[-1]).write_bytes(self.board_flash[:100] if self.short_read else self.board_flash)
        elif command == 'write_flash':
            self.assertEqual(parameters[:2], ['--flash_size', 'keep'])
            reports = {backup.read_text().strip() for backup in m.BACKUPS.rglob('*.sha256')}
            self.assertIn(hashlib.sha256(self.board_flash).hexdigest(), reports)
            self.writes.append((parameters[-2], Path(parameters[-1]).read_bytes()))
        else:
            address, file = parameters
            data = Path(file).read_bytes()
            expected = self.writes[-1] if self.writes else ('0', self.board_flash)
            self.assertEqual((address, data), expected)
        return SimpleNamespace(returncode=0, stdout=output)

    def install(self, confirm=INSTALL):
        with patch.object(sys, 'argv', ['installer.py']), patch('builtins.input', side_effect=[confirm]):
            m.main()

    def blocked(self, message, confirm=INSTALL):
        with self.assertRaisesRegex(SystemExit, message):
            self.install(confirm)
        self.assertEqual(self.writes, [])

    def test_install_and_restore(self):
        expected_order = ['flash_id', 'get_security_info', 'read_flash', 'verify_flash',
                          'flash_id', 'get_security_info', 'write_flash', 'verify_flash']
        original = self.board_flash
        self.install()
        self.assertEqual(self.calls, expected_order)
        self.assertEqual(self.writes, [('0', self.image.read_bytes())])
        self.calls.clear()
        self.writes.clear()
        self.board_flash = self.image.read_bytes().ljust(m.SIZE, b'\xff')
        with patch.object(sys, 'argv', ['installer.py', '--restore']), patch(
            'builtins.input', side_effect=['1', RESTORE]
        ):
            m.main()
        self.assertEqual(self.calls, expected_order)
        self.assertEqual(self.writes, [('0', original)])

    def test_recognized_app_only(self):
        image = self.image.read_bytes()
        self.board_flash = image.ljust(m.SIZE, b'\xff')
        self.install()
        self.assertEqual(self.writes, [(hex(m.APP_OFFSET), image[m.APP_OFFSET:])])

    def test_bad_checksum(self):
        self.image.write_bytes(b'corrupt')
        self.blocked('SHA-256 mismatch')
        self.select.assert_not_called()

    def test_matching_checksum_but_invalid_image(self):
        image = bytearray(self.image.read_bytes())
        image[-1] ^= 1
        self.image.write_bytes(image)
        self.image.with_name('SHA256SUMS').write_text(
            f'{hashlib.sha256(image).hexdigest()}  {self.image.name}\n')
        self.blocked('Invalid ESP image SHA-256')
        self.select.assert_not_called()

    def test_wrong_flash_capacity(self):
        self.flash_mb = 16 if m.FLASH_MB != 16 else 8
        self.blocked('Expected ESP32-S3')

    def test_secure_or_unknown_board(self):
        for security in ['', 'Secure Boot: Enabled\nFlash Encryption: Disabled',
                         'Secure Boot: Disabled\nFlash Encryption: Enabled']:
            with self.subTest(security=security):
                self.security = security
                self.blocked('Secure or unknown device')

    def test_invalid_mac(self):
        self.mac = ':::::::::::::::::'
        self.blocked('Could not identify board')

    def test_wrong_board_after_confirmation(self):
        self.swap_board = True
        self.blocked('Board changed')

    def test_partial_backup(self):
        self.short_read = True
        self.blocked('Incomplete read')
        self.assertEqual(list(m.BACKUPS.rglob('*.sha256')), [])

    def test_backup_read_or_verification_error(self):
        for failing_call in (3, 4):
            with self.subTest(failing_call=failing_call):
                self.calls.clear()
                self.fail_call = failing_call
                self.blocked('Device operation failed')
                self.assertEqual(list(m.BACKUPS.rglob('*.sha256')), [])

    def test_cancel(self):
        self.blocked('Cancelled', confirm='')
        self.assertEqual(len(list(m.BACKUPS.rglob('*.sha256'))), 1)

    def test_write_or_post_write_verification_failure(self):
        for failing_call in (7, 8):
            with self.subTest(failing_call=failing_call):
                self.calls.clear()
                self.writes.clear()
                self.fail_call = failing_call
                m.BACKUPS = self.root / str(failing_call)
                with self.assertRaisesRegex(SystemExit, 'Device operation failed'):
                    self.install()
                self.assertEqual(len(self.calls), failing_call)
                self.assertEqual(len(list(m.BACKUPS.rglob('*.sha256'))), 1)
                self.assertNotIn('Tap RESET', self.output.getvalue())

    def test_corrupt_restore(self):
        folder = m.backup_folder(self.mac.replace(':', ''))
        folder.mkdir(parents=True)
        backup = folder / 'old.bin'
        backup.write_bytes(self.board_flash)
        backup.with_suffix('.sha256').write_text('incorrect')
        with patch.object(sys, 'argv', ['installer.py', '--restore']), patch(
            'builtins.input', return_value='1'
        ), self.assertRaisesRegex(SystemExit, 'Backup checksum mismatch'):
            m.main()
        self.assertEqual(self.writes, [])
        self.assertNotIn('read_flash', self.calls)


class PortTests(unittest.TestCase):
    def test_windows_and_macos(self):
        devices = [SimpleNamespace(device=device, vid=vid, description='mock USB')
                   for device, vid in [('COM1', None), ('COM11', 123), ('COM0', 123),
                                       ('/dev/cu.usbmodem1', 123)]]
        for platform, expected in [('win32', 'COM11'), ('darwin', '/dev/cu.usbmodem1')]:
            with self.subTest(platform=platform), patch.object(sys, 'platform', platform), patch.object(
                m.list_ports, 'comports', return_value=devices
            ), patch('builtins.input', return_value='1'), redirect_stdout(io.StringIO()):
                self.assertEqual(m.select(), expected)


if __name__ == '__main__':
    unittest.main()
