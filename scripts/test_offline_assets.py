from io import BytesIO
from unittest import TestCase, main
from zipfile import ZipFile
from offline_assets import pages, verify_pages


class PageTests(TestCase):
    def test_current_and_historical_assets(self):
        data = {name: source.read_bytes() for name, source in pages().items()}
        history = next(name for name in data if name.startswith('versions/'))
        for case in ('valid', 'missing', 'unexpected', 'modified', 'duplicate'):
            with self.subTest(case=case), ZipFile(BytesIO(), 'w') as archive:
                archive.writestr('AndroidManifest.xml', b'manifest')
                for name, content in data.items():
                    if case == 'missing' and name == history:
                        continue
                    if case == 'modified' and name == history:
                        content += b'!'
                    archive.writestr('assets/' + name, content)
                if case == 'unexpected':
                    archive.writestr('assets/other.html', b'extra')
                if case == 'duplicate':
                    with self.assertWarns(UserWarning):
                        archive.writestr('assets/' + history, data[history])
                if case == 'valid':
                    self.assertEqual(verify_pages(archive, 'assets/'), len(data))
                else:
                    with self.assertRaises(ValueError):
                        verify_pages(archive, 'assets/')


if __name__ == '__main__':
    main()
