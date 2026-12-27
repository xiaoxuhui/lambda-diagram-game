"""Use the historical sources as the independent inventory of offline pages."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent


def pages(root=ROOT):
    result = {'lambda-lab.html': root / 'dist/lambda-lab.html'}
    for source in sorted((root / 'versions').glob('*.source.txt')):
        version = source.name.removesuffix('.source.txt')
        if not re.fullmatch(r'[0-9]+[.][0-9]+[.][0-9]+', version):
            raise ValueError(f'Unexpected version source: {source.name}')
        name = f'versions/{version}.html'
        result[name] = root / 'dist' / name
    if len(result) == 1:
        raise ValueError('No historical sources found')
    return result


def verify_pages(archive, prefix='', root=ROOT):
    expected = pages(root)
    actual = [entry.filename for entry in archive.infolist()
              if entry.filename.startswith(prefix) and not entry.is_dir()]
    names = [prefix + path for path in expected]
    if sorted(actual) != sorted(names):
        raise ValueError(f'Offline pages missing, extra or duplicated: expected {names}, got {actual}')
    for path, source in expected.items():
        if archive.read(prefix + path) != source.read_bytes():
            raise ValueError(f'Offline page differs from build: {path}')
    return len(expected)
