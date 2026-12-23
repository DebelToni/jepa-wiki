import copy
import json
from pathlib import Path
import sys
import unittest
from urllib.parse import parse_qs, urlsplit
from html import unescape
import re

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src import synthesis


class Comparisons(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(synthesis.SOURCE.read_bytes())
        self.question = self.data['questions'][0]

    def test_exact_comparison_links(self):
        for q in synthesis.validate(self.data):
            html = synthesis.question_page(q)
            links = re.findall(r'href="(/findings/\?[^\"]+)"', html)
            self.assertEqual(len(links), len(q['studies']) * (len(q['studies']) - 1) // 2)
            studies = {synthesis.key(s) for s in q['studies']}
            for link in links:
                params = parse_qs(urlsplit(unescape(link)).query)
                self.assertEqual(params['view'], ['compare'])
                self.assertEqual(len(set(params['compare']) & studies), 2)

    def test_invalid_queries_and_links(self):
        for change in (lambda q: q.update(slug='../papers'), lambda q: q.update(predictions=[]),
                       lambda q: q['studies'][0].update(version='v0'),
                       lambda q: q['studies'][0]['citations'][0].update(url='https://arxiv.org/html/1234.12345v1'),
                       lambda q: q['studies'].append(q['studies'][0]),
                       lambda q: q.update(verdict='supported')):
            data = copy.deepcopy(self.data)
            change(data['questions'][0])
            with self.assertRaises(ValueError):
                synthesis.validate(data)

    def test_evidence_must_be_used_by_the_finding(self):
        s = self.question['studies'][0]
        paper = {key: s[key] for key in ('work_id', 'arxiv_id', 'version')}
        evidence = [{'id': c['id'], 'source_url': c['url'], 'page': None} for c in s['citations']]
        item = {'id': s['finding_id'], 'evidence': [e['id'] for e in evidence], 'result_evidence': [evidence[-1]['id']]}
        review = {'rubric': 'findings-v1', 'revision': s['revision'], 'findings': [item], 'evidence': evidence}
        paper['finding_review'] = review
        synthesis.bind(s, paper)
        for change in (lambda r: r.update(revision='0' * 64), lambda r: r['findings'][0].update(evidence=[]),
                       lambda r: r['findings'][0].update(result_evidence=['other']),
                       lambda r: r['evidence'][0].update(source_url='https://arxiv.org/')):
            candidate = copy.deepcopy(paper)
            change(candidate['finding_review'])
            with self.assertRaises(ValueError):
                synthesis.bind(s, candidate)


if __name__ == '__main__':
    unittest.main()
