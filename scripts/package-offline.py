"""Create an offline site with version navigation, without overwriting an earlier build."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
from offline_assets import pages, verify_pages


def package(destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(destination, 'x', compression=ZIP_DEFLATED) as archive:
        for name, source in pages().items():
            archive.write(source, name)
    with ZipFile(destination) as archive:
        return verify_pages(archive)


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    count = package(args.destination)
    print(f'{args.destination}: {count} verified pages')
