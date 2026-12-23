"""Build the two reference sections from public notes and the verified deck inventory."""
from src import synthesis
import csv
from datetime import date
import hashlib
from html import escape
from itertools import groupby
import json
from pathlib import Path
import re

src = Path(__file__).parent / 'src'
public = src.parent / 'public'
media = src / 'media'
pages = src / 'pages'
archive = media / 'slides.csv'
with archive.open() as f:
    decks = sorted(csv.DictReader(f), key=lambda row: row['date'], reverse=True)
files = json.loads((media / 'decks.json').read_text())['files']
if len(decks) != len(files) or {row['filename'] for row in decks} != files.keys():
    raise ValueError('slides.csv must list each decks.json filename once')
if not all(re.fullmatch(r'lecun-[a-z0-9-]+\.(pdf|odp)', name) for name in files):
    raise ValueError('Invalid slide filename')
home = (public / 'index.html').read_text()
nav = home.split('<nav class="site">')[1].split('</nav>')[0]
clips = json.loads((media / 'clips.json').read_text())
if set(re.findall(r'<video [^>]*src="clips/([a-z0-9-]+\.mp4)"', home)) != clips.keys():
    raise ValueError('clips.json must match the homepage videos')
for name, (size, digest) in clips.items():
    if not 0 < size <= 6 * 1024 * 1024:
        raise ValueError(f'Clip exceeds single-part serving limit: {name}')
    path = public / 'demos' / name
    if path.parent.is_dir() and (path.stat().st_size != size or hashlib.sha256(path.read_bytes()).hexdigest() != digest):
        raise ValueError(f'Clip does not match clips.json: {name}')


origin = 'https://jepa.wiki'
urls = ['/', '/checks/', '/findings/', '/papers/', '/topics/', '/timeline/']
uploads = json.loads((media / 'upload-dates.json').read_text())


def page(path, title, body, description, script='', *, headline=None, video=None, style=''):
    route = '/' + path.removesuffix('index.html').removesuffix('.html')
    urls.append(route)
    url = origin + route
    headline = headline or title
    image = video['thumbnailUrl'] if video else origin + '/jepa-wiki.png'
    data = {'@type': 'CollectionPage' if route in ('/slides', '/talks/') else 'WebPage',
            'name': headline, 'description': description, 'isPartOf': {'@id': origin + '/#website'}}
    if script == 'watch':
        data['breadcrumb'] = {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Talks', 'item': origin + '/talks/'},
            {'@type': 'ListItem', 'position': 2, 'name': title, 'item': url}]}
        if video:
            data['mainEntity'] = {**video, 'url': url}
    elif route == '/data/':
        data['mainEntity'] = {
            '@type': 'Dataset', '@id': url + '#catalogue', 'url': url,
            'name': 'JEPA research landscape', 'description': description,
            'creator': {'@type': 'Person', 'name': 'Anton Hristov'},
            'distribution': [{'@type': 'DataDownload', 'contentUrl': url + filename, 'encodingFormat': fmt}
                             for filename, fmt in [('catalog.json', 'application/json'), ('papers.jsonl', 'JSONL')]]}
    elif route in ('/what-is-jepa/', '/developers/', '/methodology/'):
        data['mainEntity'] = {'@type': 'TechArticle', 'headline': headline, 'description': description, 'url': url}
    schema = json.dumps({'@context': 'https://schema.org', 'url': url, **data}, ensure_ascii=False).replace('<', r'\u003c')
    output = public / path
    output.parent.mkdir(exist_ok=True, parents=True)
    js = f'\n  <script defer src="/{script}.js"></script>' if script else ''
    output.write_text(f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{escape(headline)} | JEPA.wiki</title>
  <meta name="description" content="{escape(description)}">
  <link rel="canonical" href="{url}">
  <meta property="og:site_name" content="JEPA.wiki">
  <meta property="og:type" content="{'video.other' if video else 'website'}">
  <meta property="og:title" content="{escape(headline)}">
  <meta property="og:description" content="{escape(description)}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{image}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">{schema}</script>
  <link rel="icon" href="/globe.png">
  <link rel="stylesheet" href="/wiki.css">{js}
</head>
<body class="archive {style or script}">
  <header>
    <a href="/"><img src="/masthead.svg" alt="JEPA.wiki" width="206" height="52"></a>
    <nav class="site">{nav}</nav>
    <h1>{escape(title)}</h1>
  </header>
  <main>
{body}
  </main>
  <footer><a href="/">Back to JEPA.wiki</a> &bull; <a href="mailto:contact@jepa.wiki">contact@jepa.wiki</a></footer>
</body>
</html>
''')


def deck(name, label, start=None):
    size = files[name][0] / 1024**2
    fragment = f'#page={start}' if start else ''
    return f'<a href="/decks/{name}{fragment}" title="{size:.1f} MiB">{escape(label)}</a>'


picks = [
    ('20260529-zurich', 'ETH Zürich', 21, 'Start with the two prediction diagrams on p. 21. Compare the dense features on p. 59.'),
    ('20220720-leshouches-03', 'Les Houches, Part III', 44, 'The original H-JEPA sketch: how a slower model can look further ahead (pp. 44–45).'),
    ('20250109-jmm-gibbs', 'Gibbs Lecture', 29, 'Three energy surfaces show why a perfectly flat one is a problem (p. 29).'),
    ('20250916-harvard-geometry', 'Harvard Geometry', 65, 'From decoding the missing part of a video to detecting a physical surprise (pp. 65–67).'),
    ('20260204-world-model-workshop', 'Mila World Model Workshop', 80, 'How LeJEPA uses random projections to check for a Gaussian distribution (pp. 80–82).'),
    ('20260911-eccv-keynote', 'ECCV keynote', 41, 'LeWorldModel training and planning results side by side (pp. 41–44).'),
]
slides = ['''    <a href="/zurich.jpg"><img class="strip" src="/zurich.jpg" width="820" height="153" alt="ETH Zürich slides 21, 26 and 59: generative models vs. JEPA, collapse prevention and dense features"></a>
    <h2><img src="/photo.png" alt="">Top picks</h2>
    <ul class="picks">''']
for slug, title, start, note in picks:
    link = deck(f'lecun-{slug}.pdf', f'{title} ({slug[:4]})', start)
    slides.append(f'      <li>{link}. {note}</li>')
slides.append('    </ul>')
odp = 'lecun-20250409-agent-rep-learning-workshop.odp'
slides.append(f'''    <h2><img src="/disk.png" alt="">Editable slides</h2>
    <p>{deck(odp, 'Agent Representation Learning Workshop')} (ODP, {files[odp][0]/1024**2:.0f} MiB). 120 slides including the hidden ones.</p>
    <h2><img src="/papers.png" alt="">PDFs by year</h2>''')
for year, group in groupby(decks, key=lambda row: row['date'][:4]):
    links = [deck(row['filename'], row['event']) for row in group if row['filename'].endswith('.pdf')]
    slides.append(f'    <h3>{year}</h3>\n    <p class="years">' + ' •\n      '.join(links) + '</p>')
page('slides.html', 'Yann LeCun’s Slides', '\n'.join(slides),
     'Browse Yann LeCun’s lecture slides on JEPA, energy-based models and self-supervised learning, with direct PDF links to key diagrams and an editable workshop deck.',
     headline='Yann LeCun’s JEPA and world model slides')
page('what-is-jepa/index.html', 'What is JEPA?', (pages / 'guide.html').read_text().rstrip(),
     'How does a Joint-Embedding Predictive Architecture learn? Follow a masked stopwatch through I-JEPA, then see how an action-conditioned world model plans a push.',
     headline='What is JEPA? From image features to world models', style='guide')


page('developers/index.html', 'The JEPA.wiki API', (pages / 'developers.html').read_text().rstrip(),
     'Free public JEPA research API. Point your agent at llms.txt or search papers, findings and citations with no API key.', 'developers')
page('data/index.html', 'Download the catalogue', (pages / 'data.html').read_text().rstrip(),
     'Download the JEPA research catalogue, findings, numerical results, topics and citation edges as JSON or JSONL.')
page('methodology/index.html', 'How the catalogue works', (pages / 'methodology.html').read_text().rstrip(),
     'How JEPA.wiki discovers papers, identifies versions and reports AI-extracted evidence, contribution reviews and limitations.')


synthesis.build(page)


def clock(seconds):
    h, rest = divmod(seconds, 3600)
    m, s = divmod(rest, 60)
    return (f'{h}:{m:02}' if h else str(m)) + f':{s:02}'


videos = {}
for path in sorted((src / 'notes').glob('*.json')):
    for talk in json.loads(path.read_text()):
        key = talk['id']
        if not re.fullmatch(r'[A-Za-z0-9_-]{11}', key) or key in videos:
            raise ValueError(f'{path}: invalid or duplicate YouTube ID {key!r}')
        if not all(talk[field].strip() for field in ('speaker', 'venue', 'title', 'summary')):
            raise ValueError(f'{path}: missing text for {key}')
        if type(talk['embed']) is not bool or type(talk['seconds']) is not int or type(talk['year']) is not int:
            raise ValueError(f'{path}: check embed, seconds and year for {key}')
        previous = -1
        for sec, topic in talk['chapters']:
            if type(sec) is not int or not previous < sec < talk['seconds'] or not topic.strip():
                raise ValueError(f'{path}: invalid chapter at {sec!r} in {key}')
            previous = sec
        if previous == -1:
            raise ValueError(f'{path}: missing chapters for {key}')
        if talk['embed']:
            if key not in uploads:
                raise ValueError(f'{path}: add {key} to upload-dates.json')
            date.fromisoformat(uploads[key])
        videos[key] = talk


def group(talk):
    speaker = talk['speaker']
    if speaker == 'Welch Labs':
        return 'Intro to JEPA'
    for name in ['Randall Balestriero', 'Yann LeCun']:
        if name in speaker:
            return name
    return 'Other researchers'


index = ['''    <form role="search">
      <label for="q">Find a talk:</label>
      <input id="q" name="q" type="text" placeholder="Speaker, topic or event" maxlength="180">
      <button>Search</button>
      <a href="/talks/">Show all</a>
    </form>
    <p id="matches" role="status"></p>''']
for heading in ['Intro to JEPA', 'Randall Balestriero', 'Yann LeCun', 'Other researchers']:
    talks = [t for t in videos.values() if group(t) == heading]
    if not talks:
        continue
    index.append(f'    <section><h2><img src="/tape.png" alt="">{heading}</h2><ul>')
    for t in sorted(talks, key=lambda v: -v['year']):
        key = t['id']
        url = f'/talks/{key}/'
        speaker, venue, title = map(escape, (t['speaker'], t['venue'], t['title']))
        byline = f'{speaker} · {venue}, {t["year"]} · {clock(t["seconds"])}'
        if 'deck' in t:
            byline += ' · ' + deck(t['deck'], 'Slides')
        stamps = []
        for sec, topic in t['chapters']:
            stamp = f'<time>{clock(sec)}</time> {escape(topic)}'
            if t['embed']:
                stamp = f'<a href="{url}#t={sec}">{stamp}</a>'
            stamps.append(f'<li>{stamp}</li>')
        chapters = '\n'.join(stamps)
        caption = f'<p>{byline}</p>\n    <p>{escape(t["summary"])}</p>'
        video = None
        if t['embed']:
            embed = f'https://www.youtube-nocookie.com/embed/{key}?playsinline=1'
            player = f'<iframe src="{embed}" title="{title}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>'
            video = {'@type': 'VideoObject', 'name': t['title'], 'description': t['summary'],
                     'embedUrl': embed, 'thumbnailUrl': f'https://i.ytimg.com/vi/{key}/hqdefault.jpg',
                     'uploadDate': uploads[key], 'duration': f'PT{t["seconds"]}S',
                     'hasPart': [{'@type': 'Clip', 'name': topic, 'startOffset': sec,
                                  'url': f'{origin}{url}?t={sec}'} for sec, topic in t['chapters']]}
        else:
            player = '<p>Notes only. The publisher has disabled embedded playback.</p>'
        restart = f'\n    <a id="restart" hidden href="{url}">From the beginning</a>' if t['embed'] else ''
        headline = t['title']
        presenter = heading if heading in ('Yann LeCun', 'Randall Balestriero') else t['speaker']
        if presenter not in headline:
            headline = f'{presenter}: {headline}'
        description = re.split(r'(?<=[.!?])\s+', t['summary'], maxsplit=1)[0]
        if len(description) < 70:
            description = t['summary']
        if len(description) > 185:
            description = description[:182].rsplit(' ', 1)[0].rstrip(',:;') + '…'
        page(f'talks/{key}/index.html', t['title'], f'''    {caption}
    {player}{restart}
    <h2>Chapters</h2>
    <ul class="chapters">{chapters}</ul>
    <p><a href="/talks/">All talks</a> · <a href="/jepa">What is JEPA?</a> · <a href="/papers/">Paper index</a></p>''', description, 'watch', headline=headline, video=video)
        index.append(f'''      <li data-summary="{escape(t['summary'])}"><a href="{url}">{title}</a><br> {byline}
        <ul class="hits" hidden>{chapters}</ul></li>''')
    index.append('    </ul></section>')
page('talks/index.html', 'Talks & Lectures', '\n'.join(index),
     'Search JEPA talks by speaker, topic or event. Find Yann LeCun and Randall Balestriero lectures, the Welch Labs introduction, summaries and timestamped chapters.',
     'talks', headline='JEPA talks and lectures by Yann LeCun, Randall Balestriero and others')
# The illustrated explainer has its own layout.
urls.append('/jepa')
book = src / 'jepa'
chapters = ['diagram', 'train', 'uncertainty', 'gaussian', 'planning', 'reading']
text = '\n'.join((book / f'{name}.html').read_text() for name in chapters)
for fragment in ('robot', 'barlow', 'slice'):
    text = text.replace(f'<!-- {fragment} -->', (book / f'{fragment}.html').read_text())
(public / 'jepa.html').write_text((book / 'book.html').read_text().replace('<!-- chapters -->', text))

entries = '\n'.join(f'  <url><loc>{origin}{route}</loc></url>' for route in sorted(urls))
(public / 'sitemap.xml').write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{entries}
</urlset>
''')
print(f'{len(videos)} recordings, {sum(len(t["chapters"]) for t in videos.values())} chapters')
