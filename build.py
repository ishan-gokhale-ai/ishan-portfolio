"""Build the single-page portfolio from the approved copy and supplied photos."""
from pathlib import Path, PurePosixPath
from html import escape as esc
import json
import re

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'dist'
projects=json.loads((ROOT/'content.json').read_text())
photos=json.loads((ROOT/'photos.json').read_text())
intro=json.loads((ROOT/'intro.json').read_text())
favicon=(ROOT/'favicon-data.txt').read_text()

def validate_portfolio(projects, photos):
    """Reject inconsistent data before replacing any generated pages."""
    if not isinstance(projects, list) or not isinstance(photos, list):
        raise ValueError('Projects and photos must be arrays.')
    if len(projects) != len(photos):
        raise ValueError('Each project must have exactly one corresponding photo.')
    reserved={'about','contact','cutting-boards','small-objects','404','upload','admin','api','assets','fonts','index','work','main','top'}
    ids=set()
    for number,(project,photo) in enumerate(zip(projects,photos),1):
        if not isinstance(project, dict) or not isinstance(photo, dict):
            raise ValueError(f'Project {number} and its photo must be objects.')
        project_id=project.get('id')
        if not isinstance(project_id,str) or len(project_id)>120 or not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',project_id):
            raise ValueError(f'Project {number} has an unsafe id.')
        if project_id in reserved or project_id in ids:
            raise ValueError(f'Project id {project_id!r} is reserved or repeated.')
        ids.add(project_id)
        for field in ('title','wood','sentence'):
            if not isinstance(project.get(field),str) or not project[field].strip():
                raise ValueError(f'Project {project_id!r} needs a nonempty {field}.')
        if type(photo.get('number')) is not int or photo['number'] != number:
            raise ValueError(f'Photo {number} is out of sequence.')
        for field in ('width','height'):
            if type(photo.get(field)) is not int or photo[field]<=0:
                raise ValueError(f'Photo {number} needs a positive integer {field}.')
        variants=photo.get('variants')
        if not isinstance(variants,list) or not variants:
            raise ValueError(f'Photo {number} needs at least one image variant.')
        previous_width=0
        for variant in variants:
            if not isinstance(variant,dict):
                raise ValueError(f'Photo {number} has an invalid variant.')
            for field in ('width','height'):
                if type(variant.get(field)) is not int or variant[field]<=0:
                    raise ValueError(f'Photo {number} needs positive integer variant dimensions.')
            if variant['width']<=previous_width:
                raise ValueError(f'Photo {number} variant widths must increase.')
            previous_width=variant['width']
            path=variant.get('path')
            if not isinstance(path,str) or not re.fullmatch(r'/assets/projects/[A-Za-z0-9_./-]+\.(?:webp|jpe?g|png|avif)',path):
                raise ValueError(f'Photo {number} has an unsafe image path.')
            if any(part in ('.','..') for part in path.split('/')) or str(PurePosixPath(path))!=path:
                raise ValueError(f'Photo {number} has an unsafe image path.')
            image=OUT/path.lstrip('/')
            if not image.is_file() or not image.resolve().is_relative_to((OUT/'assets/projects').resolve()):
                raise ValueError(f'Photo {number} references a missing image: {path}')

validate_portfolio(projects,photos)

def document(title,body,extra=''):
    desc='Woodworking and design by Ishan Gokhale. Furniture, tableware, and handmade objects.'
    favicon_attr=esc(favicon,quote=False).replace('"','&quot;')
    return f'<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#000000"><title>{esc(title)}</title><meta name="description" content="{desc}"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{desc}"><meta property="og:type" content="website"><link rel="icon" type="image/svg+xml" href="{favicon_attr}"><link rel="stylesheet" href="/style.css?v=6">{extra}</head><body>{body}</body></html>\n'

header='<a class="skip" href="#main">Skip to content</a><header class="header shell"><a class="brand" href="/">Ishan Gokhale</a></header>'
footer='<footer id="contact" class="footer shell"><div class="footer-top"><div class="contact-links"><a href="mailto:idgokhale@gmail.com">idgokhale@gmail.com</a></div></div><div class="footer-bottom"><span>© 2026 Ishan Gokhale</span><a href="https://www.linkedin.com/in/ishan-gokhale" target="_blank" rel="noopener noreferrer">LinkedIn</a><a href="#top">Back to top ↑</a></div></footer>'
# The introduction and portfolio now share one page.
lead='<section id="about" class="welcome shell" aria-label="Introduction"><h1 class="name-slot"><a class="hero-name" href="#top">Ishan Gokhale</a></h1><div class="welcome-content"><p class="welcome-role">Product designer &amp; woodworker</p><div class="welcome-bio"><p class="bio-heading">'+esc(intro['heading'])+'</p>'
for paragraph in intro['paragraphs']:
    lead+='<p>'+esc(paragraph).replace('say hi','<a href="mailto:idgokhale@gmail.com?subject=hi">say hi</a>')+'</p>'
lead+='</div><a class="scroll-cue" href="#work">Scroll down to see my work <span aria-hidden="true">↓</span></a></div></section>'
home_header='<a class="skip" href="#work">Skip to work</a><header class="site-header"><div class="shell"></div></header>'
body=home_header+'<main id="main">'+lead+'<section id="work" class="projects shell" aria-label="Woodworking projects">'
for number,(p,photo) in enumerate(zip(projects,photos),1):
    ratio=photo['width']/photo['height'];shape='portrait' if ratio<.9 else 'square' if ratio<1.1 else 'landscape'
    sizes='(max-width: 600px) calc(100vw - 40px), (max-width: 900px) 55vw, '+('480px' if shape=='portrait' else '620px' if shape=='square' else '720px')
    srcset=', '.join(f'{v["path"]} {v["width"]}w' for v in photo['variants'])
    source=photo['variants'][-2 if len(photo['variants'])>1 else -1]['path']
    loading='loading="eager" fetchpriority="high"' if number==1 else 'loading="lazy"'
    body+=f'<article id="{esc(p["id"])}" class="project {shape}" aria-labelledby="title-{number}"><figure><img src="{esc(source)}" srcset="{esc(srcset)}" sizes="{sizes}" width="{photo["width"]}" height="{photo["height"]}" alt="{esc(p["title"])} — {esc(p["wood"])}" {loading} decoding="async"></figure><div class="description"><h2 id="title-{number}">{esc(p["title"])}</h2><p class="wood">{esc(p["wood"])}</p><p class="sentence">{esc(p["sentence"])}</p></div></article>'
body+='</section></main>'+footer+'<script src="/intro.js?v=6" defer></script>'
(OUT/'index.html').write_text(document('Ishan Gokhale — Design & Woodworking',body.replace('<body>','<body id="top">')).replace('<body>','<body id="top">'))

# Retain old incoming links, but lead them to their place in the one-page portfolio.
aliases={p['id']:p['id'] for p in projects}
aliases.update({'about':'about','contact':'contact','cutting-boards':'checkered-cutting-board','small-objects':'dragonfly-tableware'})
for route,anchor in aliases.items():
    target='/#'+anchor;folder=OUT/route;folder.mkdir(exist_ok=True)
    content=f'<main class="shell error"><p>This project is now part of the main portfolio.</p><a href="{esc(target)}">View the portfolio</a></main>'
    (folder/'index.html').write_text(document('Ishan Gokhale — Portfolio',content,f'<meta http-equiv="refresh" content="0;url={esc(target)}">'))
error=header+'<main id="main" class="shell error"><h1>Page not found.</h1><p><a href="/">Return to the portfolio</a></p></main>'
(OUT/'404.html').write_text(document('Page not found — Ishan Gokhale',error))
(OUT/'404').mkdir(exist_ok=True);(OUT/'404/index.html').write_text((OUT/'404.html').read_text())
print(f'Built single-page introduction and portfolio; retained {len(projects)} ordered projects.')
