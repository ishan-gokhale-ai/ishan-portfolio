"""Exercise portfolio builds in temporary directories, never the live content."""
from copy import deepcopy
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


class PortfolioParser(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.articles = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'article':
            self.articles.append({'id': attrs['id']})
        if tag == 'img' and self.articles:
            self.articles[-1]['image'] = attrs


class PortfolioBuildTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        for name in ('build.py', 'intro.json', 'favicon-data.txt'):
            shutil.copy2(ROOT / name, self.root / name)
        self.projects = json.loads((ROOT / 'content.json').read_text())
        self.photos = json.loads((ROOT / 'photos.json').read_text())
        (self.root / 'dist').mkdir()
        # The build uses image metadata, so fixtures need only stand-in files.
        for photo in self.photos:
            for variant in photo['variants']:
                self.image(variant['path'])
        self.write_inputs()

    def image(self, path):
        file = self.root / 'dist' / path.lstrip('/')
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(b'test image')

    def write_inputs(self, projects=None, photos=None):
        for name, value in (
            ('content.json', self.projects if projects is None else projects),
            ('photos.json', self.photos if photos is None else photos),
        ):
            (self.root / name).write_text(json.dumps(value))

    def build(self, *, success=True):
        result = subprocess.run(
            [sys.executable, str(self.root / 'build.py')],
            text=True, capture_output=True, check=False,
        )
        if success:
            self.assertEqual(result.returncode, 0, result.stderr)
            return (self.root / 'dist/index.html').read_text(), result.stdout
        self.assertNotEqual(result.returncode, 0)
        return result.stderr

    def test_existing_portfolio_keeps_its_content_and_order(self):
        html, output = self.build()
        articles = PortfolioParser(html).articles
        self.assertEqual(
            [article['id'] for article in articles],
            [project['id'] for project in self.projects],
        )
        for number, (project, photo, article) in enumerate(zip(self.projects, self.photos, articles), 1):
            self.assertIn(f'<h2 id="title-{number}">{escape(project["title"])}</h2>', html)
            self.assertIn(f'<p class="wood">{escape(project["wood"])}</p>', html)
            self.assertIn(f'<p class="sentence">{escape(project["sentence"])}</p>', html)
            self.assertIn(article['image']['src'], [variant['path'] for variant in photo['variants']])
        self.assertIn(f'{len(self.projects)} ordered projects', output)

    def test_single_variant_upload_at_first_middle_and_last(self):
        for index in (0, 13, len(self.projects)):
            with self.subTest(index=index):
                projects, photos = deepcopy(self.projects), deepcopy(self.photos)
                project = {
                    'id': 'upload-bd4c567a-4de0-4423-9e91-fc2f50687fbb',
                    'title': 'Ring box <small> & "keepsake"',
                    'wood': 'Tamboti | Maple & Walnut',
                    'sentence': 'A box for "yes". <script>alert("no")</script>',
                    'upload_sha256': 'not-used-by-the-builder',
                }
                path = '/assets/projects/uploads/example.jpg'
                photo = {
                    'number': index + 1, 'width': 2000, 'height': 1500,
                    'variants': [{'path': path, 'width': 2000, 'height': 1500}],
                }
                self.image(path)
                projects.insert(index, project)
                photos.insert(index, photo)
                for number, item in enumerate(photos, 1):
                    item['number'] = number
                self.write_inputs(projects, photos)
                html, output = self.build()
                articles = PortfolioParser(html).articles
                self.assertEqual(len(articles), len(self.projects) + 1)
                self.assertEqual(articles[index]['id'], project['id'])
                self.assertEqual(
                    [item['id'] for item in articles if item['id'] != project['id']],
                    [item['id'] for item in self.projects],
                )
                image = articles[index]['image']
                self.assertEqual(image['src'], path)
                self.assertEqual(image['srcset'], f'{path} 2000w')
                self.assertEqual(image['width'], '2000')
                self.assertEqual(image['height'], '1500')
                self.assertEqual(image['alt'], project['title'] + ' — ' + project['wood'])
                self.assertEqual(image['loading'], 'eager' if index == 0 else 'lazy')
                for field in ('title', 'wood', 'sentence'):
                    self.assertIn(escape(project[field]), html)
                self.assertNotIn('<script>alert', html)
                self.assertIn(f'{len(projects)} ordered projects', output)
                alias = self.root / 'dist' / project['id'] / 'index.html'
                self.assertIn('/#' + project['id'], alias.read_text())

    def test_invalid_inputs_fail_before_overwriting_pages(self):
        cases = (
            ('mismatched count', lambda p, ph: ph.pop()),
            ('duplicate id', lambda p, ph: p[1].update(id=p[0]['id'])),
            ('unsafe id', lambda p, ph: p[0].update(id='../upload')),
            ('attribute injection id', lambda p, ph: p[0].update(id='box" onclick="x')),
            ('reserved route', lambda p, ph: p[0].update(id='upload')),
            ('empty title', lambda p, ph: p[0].update(title='   ')),
            ('bad photo number', lambda p, ph: ph[0].update(number=2)),
            ('zero dimensions', lambda p, ph: ph[0].update(width=0)),
            ('noninteger dimensions', lambda p, ph: ph[0].update(height=1.5)),
            ('no image variant', lambda p, ph: ph[0].update(variants=[])),
            ('unsafe image path', lambda p, ph: ph[0]['variants'][0].update(path='/assets/projects/../private.jpg')),
            ('external image path', lambda p, ph: ph[0]['variants'][0].update(path='https://example.com/image.jpg')),
            ('missing image', lambda p, ph: ph[0]['variants'][0].update(path='/assets/projects/missing.jpg')),
            ('duplicate variant width', lambda p, ph: ph[0]['variants'][1].update(width=640)),
        )
        for name, mutate in cases:
            with self.subTest(name=name):
                projects, photos = deepcopy(self.projects), deepcopy(self.photos)
                mutate(projects, photos)
                self.write_inputs(projects, photos)
                target = self.root / 'dist/index.html'
                target.write_text('previous successful build')
                self.assertIn('ValueError', self.build(success=False))
                self.assertEqual(target.read_text(), 'previous successful build')


if __name__ == '__main__':
    unittest.main()
