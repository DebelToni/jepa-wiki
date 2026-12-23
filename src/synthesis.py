"""Build editorial comparisons offline. Before release, bind each citation to a reviewed export."""
from html import escape as h
import json
from pathlib import Path
import re
from urllib.parse import urlencode, urlsplit
from uuid import UUID


SOURCE = Path(__file__).resolve().parents[1] / 'public/synthesis.json'
RELATIONS = {'complementary': 'What the tests separate', 'tension': 'Where the results diverge',
             'agreement': 'Where the results agree', 'different_scope': 'Why the tests differ'}


def require(value, message):
    if not value:
        raise ValueError(message)


def fields(row, text, other=''):
    require(isinstance(row, dict) and set(row) == set((text + ' ' + other).split()), 'Unexpected synthesis fields')
    for key in text.split():
        value = row[key]
        require(isinstance(value, str) and value.strip() == value and value and len(value) <= 1500
                and value.isprintable(), 'Invalid synthesis text: ' + key)


def unique(rows, key):
    require(isinstance(rows, list) and rows and len({row[key] for row in rows}) == len(rows), 'Missing or repeated ' + key)


def validate(data, papers=None):
    fields(data, 'schema assessment', 'questions')
    require(data['schema'] == 'jepa-synthesis-v1' and data['assessment'] == 'editorial_ai_synthesis', 'Unknown synthesis schema')
    unique(data['questions'], 'slug')
    for q in data['questions']:
        fields(q, 'slug question answer relation comparability open_question experiment decision', 'edition topics studies predictions')
        require(re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*', q['slug']) and q['relation'] in RELATIONS
                and type(q['edition']) is int and q['edition'] >= 1, 'Invalid question identity or relation')
        require(isinstance(q['topics'], list) and q['topics'] and all(isinstance(t, str) and t.strip() for t in q['topics']),
                'Missing topic')
        unique(q['predictions'], 'account')
        require(len(q['predictions']) >= 2, 'Specify divergent predictions')
        for pred in q['predictions']:
            fields(pred, 'account prediction')
        unique(q['studies'], 'work_id')
        require(len(q['studies']) >= 2, 'Comparison needs two independent works')
        for s in q['studies']:
            fields(s, 'work_id arxiv_id version revision finding_id paper contrast test observation limit', 'citations')
            require(str(UUID(s['work_id'])) == s['work_id'] and re.fullmatch(r'\d{4}\.\d{4,5}', s['arxiv_id'])
                    and re.fullmatch(r'v[1-9]\d*', s['version']) and re.fullmatch('[a-f0-9]{64}', s['revision'])
                    and re.fullmatch('f-[a-f0-9]{16}', s['finding_id']), 'Invalid finding identity')
            unique(s['citations'], 'id')
            for citation in s['citations']:
                fields(citation, 'id label url')
                parts = urlsplit(citation['url'])
                require(re.fullmatch(r'r[1-9]\d*', citation['id']) and parts.scheme == 'https' and parts.netloc == 'arxiv.org'
                        and not parts.query and parts.path in {'/' + prefix + '/' + s['arxiv_id'] + s['version']
                        for prefix in ('html', 'pdf', 'src')} and re.fullmatch(r'[A-Za-z0-9._:-]*|page=[1-9]\d*', parts.fragment),
                        'Expected an exact public paper link')
            if papers is not None:
                bind(s, papers[s['work_id']])
    return data['questions']


def bind(study, paper):
    review = paper.get('finding_review') or {}
    require(all(study[k] == paper[k] for k in ('work_id', 'arxiv_id', 'version')) and review.get('rubric') == 'findings-v1'
            and review.get('revision') == study['revision'], 'Stale paper or review revision: ' + study['paper'])
    finding = next((f for f in review['findings'] if f['id'] == study['finding_id']), None)
    require(finding and set(finding['result_evidence']).intersection(c['id'] for c in study['citations']),
            'No direct result citation for ' + study['paper'])
    evidence = {e['id']: e for e in review['evidence']}
    for c in study['citations']:
        e = evidence[c['id']]
        url = e['source_url']
        if e['page'] and '/pdf/' in url and '#' not in url:
            url += '#page=' + str(e['page'])
        require(c['id'] in finding['evidence'] and url == c['url'], 'Finding does not cite this location: ' + c['label'])


def key(s):
    return '.'.join(s[k] for k in ('work_id', 'version', 'revision', 'finding_id'))


def question_page(q):
    text = ['<p><a href="/synthesis/">All research questions</a> &bull; AI synthesis, edition ' + str(q['edition']) + '</p>',
            '<p class="answer"><strong>' + h(q['answer']) + '</strong></p>']
    for study in q['studies']:
        citations = ' &middot; '.join(f'<a href="{h(c["url"])}">{h(c["label"])}</a>' for c in study['citations'])
        path = f'/papers/{study["work_id"]}/#{study["finding_id"]}'
        text.append(f'''<section><h2>{h(study['contrast'])}</h2>
<p>{h(study['test'])}</p><p>{h(study['observation'])}</p><p><b>Limit:</b> {h(study['limit'])}</p>
<p><cite><a href="{path}">{h(study['paper'])}</a> ({study['version']})</cite> &bull; {citations}</p></section>''')
    links = []
    for i, left in enumerate(q['studies']):
        for j, right in enumerate(q['studies'][i+1:], i+1):
            url = '/findings/?' + urlencode([('compare', key(left)), ('compare', key(right)), ('view', 'compare')])
            label = 'Compare pinned findings' if len(q['studies']) == 2 else f'Compare studies {i+1} and {j+1}'
            links.append(f'<a href="{h(url)}">{label}</a>')
    predictions = ''.join(f'<tr><th scope="row">{h(p["account"])}</th><td>{h(p["prediction"])}</td></tr>' for p in q['predictions'])
    text.append(f'''<h2>{RELATIONS[q['relation']]}</h2>
<p>{h(q['comparability'])} {' &bull; '.join(links)}</p>
<h2>Proposed test</h2><p><strong>{h(q['open_question'])}</strong></p>
<p>{h(q['experiment'])}</p>
<table><thead><tr><th scope="col">Explanation</th><th scope="col">Predicted pattern</th></tr></thead><tbody>{predictions}</tbody></table>
<p>{h(q['decision'])}</p>
<p><a href="/synthesis.json">Comparison data</a> &bull; <a href="/methodology/#synthesis">Method</a></p>''')
    return '\n'.join(text)


def build(page):
    questions = validate(json.loads(SOURCE.read_bytes()))
    rows = []
    for q in questions:
        page('synthesis/' + q['slug'] + '/index.html', q['question'], question_page(q), q['answer'], style='synthesis')
        terms = ' '.join(q['topics'] + [s['paper'] + ' ' + s['arxiv_id'] for s in q['studies']])
        rows.append(f'''<li data-terms="{h(terms)}"><a href="/synthesis/{q['slug']}/">{h(q['question'])}</a><p>{h(q['answer'])}</p></li>''')
    body = '''<form hidden role="search"><label for="question-q">Find a question:</label>
<input id="question-q" type="search" name="q" placeholder="e.g. physical reasoning"><button>Search</button></form>
<ul id="questions">''' + '\n'.join(rows) + '''</ul>
<p id="empty" hidden>No matching questions. <a href="/synthesis/">Show all</a></p>
<p><a href="/findings/">Browse individual findings</a> &bull; <a href="/synthesis.json">Comparison data</a> &bull; <a href="/methodology/#synthesis">How these AI syntheses are made</a></p>'''
    page('synthesis/index.html', 'Research questions', body,
         'Compare evidence from JEPA studies, check where protocols differ and see what experiment could decide between explanations.', script='synthesis')


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('catalog', type=Path, help='Public catalog.json from the intended release')
    args = parser.parse_args()
    papers = {p['work_id']: p for p in json.loads(args.catalog.read_bytes())['papers']}
    questions = validate(json.loads(SOURCE.read_bytes()), papers)
    print(f'{len(questions)} comparisons bound to {sum(len(q["studies"]) for q in questions)} versioned findings')
