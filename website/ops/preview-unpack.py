"""Read the single GitHub ZIP entry as a bounded USTAR stream. Never extractall."""
import json
import os
from pathlib import Path
import re
import stat
import sys
import tarfile
import zipfile


MIB = 1024 ** 2
BLOCK = bytes(512)
CONTROL = {'package.json', 'package-lock.json', 'src/data/catalog.json',
           'dist/.release.json', 'dist/robots.txt'}
REQUIRED = CONTROL | {'server/index.mjs', 'dist/ro/index.html', 'dist/404.html'}
STATIC = {'.html', '.css', '.js', '.json', '.webp', '.xml', '.txt', '.svg', '.woff2',
          '.ico', '.pdf', '.vtt', '.mp4', '.png', '.avif', '.jpg', '.jpeg'}


def check(condition):
    if not condition:
        raise ValueError('Invalid package')


def validate_path(name, directory):
    parts = name.split('/')
    check(len(parts) <= 16 and len(name) <= 240)
    for part in parts:
        if name == 'dist/.release.json' and part == '.release.json':
            continue
        check(re.fullmatch(r'[a-zA-Z0-9_-][a-zA-Z0-9_.~-]{0,99}', part)
              and not part.endswith('.') and part.lower() != 'node_modules'
              and not re.fullmatch(r'con|prn|aux|nul|com\d|lpt\d', part.split('.')[0].lower()))
    if directory:
        check(parts[0] in ('server', 'dist') or name in ('src', 'src/data'))
    elif name not in CONTROL:
        check(len(parts) > 1 and (parts[0] == 'server' and Path(name).suffix in {'.mjs', '.sql'}
              or parts[0] == 'dist' and Path(name).suffix in STATIC))


def copy_regular(stream, target, size):
    with target.open('xb') as output:
        while size:
            data = stream.read(min(size, 64 * 1024))
            check(data)
            output.write(data)
            size -= len(data)
    if os.name == 'posix':
        target.chmod(0o400)


def unpack(stream, root):
    seen, files = set(), set()
    for _ in range(10001):
        header = stream.read(512)
        if header == BLOCK:
            check(stream.read(512) == BLOCK)
            while data := stream.read(64 * 1024):
                check(not data.strip(b'\0'))
            check(REQUIRED <= files)
            return
        check(len(header) == 512 and header[257:263] == b'ustar\0')
        entry = tarfile.TarInfo.frombuf(header, 'utf-8', 'strict')
        check(entry.type in (tarfile.REGTYPE, tarfile.DIRTYPE)
              and not entry.linkname and entry.mode & 0o7000 == 0)
        name = entry.name
        validate_path(name, entry.isdir())
        check(name.lower() not in seen)
        seen.add(name.lower())
        target = root / name
        if entry.isdir():
            check(entry.size == 0)
            target.mkdir(mode=0o700, parents=True)
            continue
        limit = (8 if name in CONTROL else 256) * MIB
        check(0 <= entry.size <= limit and (entry.size or name not in REQUIRED))
        target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        copy_regular(stream, target, entry.size)
        files.add(name)
        padding = -entry.size % 512
        check(stream.read(padding) == bytes(padding))
    raise ValueError('Too many entries')


def validate_runtime(root, origin):
    def read(name):
        return json.loads((root / name).read_text('utf-8'))

    release = read('dist/.release.json')
    check(release['mode'] == 'preview' and release['origin'] == origin
          and release['analytics'] is False
          and isinstance(release['hashes'], dict) and isinstance(release['redirects'], dict))
    for hashes in release['hashes'].values():
        check(isinstance(hashes, list)
              and all(re.fullmatch(r"'sha256-[A-Za-z0-9+/]{43}='", value) for value in hashes))
    for dest in release['redirects'].values():
        check(re.fullmatch(r'/(?:[A-Za-z0-9_-]+/)*', dest))
    check((root / 'dist/robots.txt').read_bytes() == b'User-agent: *\nDisallow: /\n')
    check(read('package.json')['type'] == 'module' and read('package-lock.json')['lockfileVersion'] == 3)
    catalog = read('src/data/catalog.json')
    check(set(catalog) == {'products', 'applications'})
    for group, items in catalog.items():
        check(isinstance(items, list))
        for item in items:
            if group == 'products':
                check(item.pop('published') is True)
            check(set(item) == {'slug', 'name'} and isinstance(item['name'], str)
                  and item['name'].strip() and re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', item['slug']))


def main(archive, directory, origin):
    check(sys.version_info >= (3, 10))
    if sys.platform == 'linux':
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (256 * MIB, 256 * MIB))
        resource.setrlimit(resource.RLIMIT_CPU, (20, 20))
    os.umask(0o077)
    root = Path(directory)
    with zipfile.ZipFile(archive) as package:
        entry, = package.infolist()
        check(entry.filename == entry.orig_filename == 'dist.tar'
              and stat.S_IFMT(entry.external_attr >> 16) in (0, stat.S_IFREG)
              and not entry.flag_bits & 1
              and entry.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)
              and 1024 <= entry.file_size <= 512 * MIB and entry.file_size % 512 == 0)
        root.mkdir(mode=0o700)
        with package.open(entry) as stream:
            unpack(stream, root)
            check(stream.tell() == entry.file_size)
    validate_runtime(root, origin)


if __name__ == '__main__':
    try:
        main(*sys.argv[1:])
    except Exception:
        sys.exit('Invalid preview package')
