"""Local Windows and macOS installer for the Waveshare @@label@@ only."""
import tempfile, hashlib, os, re, subprocess, sys, time
from pathlib import Path
from serial.tools import list_ports
from flash_guard import APP_OFFSET, MIB, load_release

ROOT=Path(__file__).resolve().parent
IMAGE=ROOT/'release/Chumbii-S3.bin'
BACKUPS=Path.home()/'Chumbii Backups'
FLASH_MB=@@flash@@
SIZE=FLASH_MB*MIB

def check(ok,message):
    if not ok: raise SystemExit(message)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def verify(path):
    check(path.is_file() and path.stat().st_size==SIZE,'Backup missing or incomplete.')
    check(path.with_suffix('.sha256').read_text().strip()==digest(path),'Backup checksum mismatch.')

def select():
    def supported(port):
        if sys.platform=='win32':
            return re.fullmatch(r'COM[1-9][0-9]*',port.device,re.I)
        return port.device.startswith('/dev/cu.')
    ports=[p for p in list_ports.comports() if p.vid is not None and supported(p)]
    check(ports,'No USB serial board detected. Connect a data cable, close Studio’s port and try again.')
    for i,p in enumerate(ports,1): print(f'{i}. {p.device}  {p.description}')
    choice=input('Enter the number of your Waveshare @@label@@, or Return to exit: ')
    check(choice.isdigit() and 1<=int(choice)<=len(ports),'Cancelled.')
    return ports[int(choice)-1].device

def run(port,*args,capture=False):
    result=subprocess.run([sys.executable,'-m','esptool','--chip','esp32s3','--port',port,
        '--baud','460800','--after','no_reset',*map(str,args)],stdout=subprocess.PIPE if capture else None,text=True)
    if capture: print(result.stdout)
    check(result.returncode==0,'Device operation failed. Keep the backup. Check USB and try again.')
    return result.stdout

def identify(port):
    info=run(port,'flash_id',capture=True)
    sizes=re.findall(r'^Detected flash size: (\d+)MB\s*$',info,re.M)
    check('ESP32-S3' in info and sizes==[str(FLASH_MB)],f'Expected ESP32-S3 with {FLASH_MB} MB flash.')
    match=re.search(r'^MAC: ((?:[0-9a-f]{2}:){5}[0-9a-f]{2})[ \t]*$',info,re.I|re.M)
    check(match,'Could not identify board.')
    security=run(port,'get_security_info',capture=True)
    check(re.findall(r'^Secure Boot: (.+)$',security,re.M)==['Disabled']
          and re.findall(r'^Flash Encryption: (.+)$',security,re.M)==['Disabled'],
          'Secure or unknown device. No flashing allowed.')
    return match.group(1).replace(':','').lower()

def compatible_update(backup, image):
    # Only known menu builds with identical partition tables can skip NVS.
    old = backup.read_bytes()
    if len(old)<0x63ff0 or old[0x8000:0x9000]!=image[0x8000:0x9000]:
        return False
@@if lcd
    prev = hashlib.sha256(old[0x10000:0x63ff0]).hexdigest()
@@end
    known=@@known@@
    return (any(hashlib.sha256(old[65536:end]).hexdigest()==sha for end,sha in known)
@@if lcd
            or prev=='5a2bb8ff6499462750320d6b4511ec8f49134cfbd56652893a3914456b3b01c8'
@@end
            or old[0x10000:len(image)]==image[0x10000:])

def backup_folder(board):
@@if lcd
    return BACKUPS/board
@@else
    return BACKUPS/'@@profile@@'/board
@@end

def main():
    os.umask(0o077)
    restoring='--restore' in sys.argv
    if not restoring:
        try:
            image=load_release(IMAGE,FLASH_MB)
        except (OSError,ValueError) as error:
            raise SystemExit(f'Invalid firmware: {error}') from error
    port=select()
    board=identify(port)
    folder=backup_folder(board)
    folder.mkdir(parents=True,exist_ok=True)
    if restoring:
        options=sorted(p for p in folder.glob('*.bin') if p.with_suffix('.sha256').exists())
        check(options,'No completed backup for this board.')
        for i,p in enumerate(options,1): print(i,p.name)
        n=input('Choose backup number (oldest first): ')
        check(n.isdigit() and 1<=int(n)<=len(options),'Cancelled.')
        target=options[int(n)-1]
        verify(target)
    else:
        target=IMAGE
    print(f'Saving and verifying all {FLASH_MB} MiB before replacing firmware. Leave USB connected.')
    with tempfile.NamedTemporaryFile(prefix=time.strftime('%Y-%m-%d_%H-%M-%S_'),
                                     suffix='.bin',dir=folder,delete=False) as reserved:
        backup=Path(reserved.name)
    run(port,'read_flash','0',hex(SIZE),backup)
    check(backup.stat().st_size==SIZE,'Incomplete read.')
    original_hash=digest(backup)
    run(port,'verify_flash','0',backup)
    check(digest(backup)==original_hash,'Backup changed during verification.')
    backup.with_suffix('.sha256').write_text(original_hash+'\n')
    verify(backup)
    print('Verified backup:',backup)
    print('Target:',target.name,'on',board)
    update=not restoring and compatible_update(backup,image)
    if update: print('Recognized Chumbii update. Writing the app only to retain settings and loops.')
    else: print('This will REPLACE the installed firmware, modes and settings on this board.')
@@if lcd
    word='RESTORE' if restoring else 'INSTALL'
@@else
    word=('RESTORE ' if restoring else 'INSTALL ')+'@@profile@@'
@@end
    check(input('Confirm the board label is Waveshare @@label@@. Type '+word+' to continue: ')==word,'Cancelled. Backup retained.')
    with tempfile.TemporaryDirectory() as tmp:
        staged=Path(tmp)/target.name
        address=hex(APP_OFFSET) if update else '0'
        if restoring:
            staged.write_bytes(target.read_bytes())
            staged.with_suffix('.sha256').write_bytes(target.with_suffix('.sha256').read_bytes())
            verify(staged)
        else:
            check(image==IMAGE.read_bytes(),'Firmware changed.')
            staged.write_bytes(image[APP_OFFSET:] if update else image)
        check(identify(port)==board,'Board changed. Cancelled.')
        verify(backup)
        run(port,'write_flash','--flash_size','keep',address,staged)
        run(port,'verify_flash',address,staged)
    print('Verified. Tap RESET to start the pendant.')
    if not restoring:
        print('Open desktop Chrome: https://prism-play-studio-hp7.phalnx.chatgpt.site/#chumbii')
        print('Choose Pendant, then Send via USB. Close this terminal when done.')

if __name__=='__main__':main()
