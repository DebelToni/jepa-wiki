"""Build and preview locally. Large or third-party assets stay on jepa.wiki."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import runpy
from urllib.parse import quote, urlsplit

ROOT = Path(__file__).resolve().parent
MEDIA = re.compile(r'/(?:decks/[\w.-]+\.(?:pdf|odp)|clips/[\w-]+\.mp4|demos/[\w-]+\.(?:mp4|webp|gif)|[\w-]+\.(?:jpg|webp)|jepa-wiki\.png)')


class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / 'public'), **kwargs)

    def send_head(self):
        path = urlsplit(self.path).path
        if path in ('/slides', '/jepa'):
            self.path = path + '.html'
        elif (MEDIA.fullmatch(path) and not Path(self.translate_path(path)).is_file()
              or re.fullmatch(r'/papers/[0-9a-f-]{36}/?', path)
              or path in ('/llms.txt', '/openapi.json', '/catalog-index.json', '/papers.xml', '/api')
              or path.startswith(('/api/', '/data/')) and path != '/data/'):
            self.send_response(302)
            query = urlsplit(self.path).query
            target = 'https://jepa.wiki' + quote(path, safe='/%-._')
            self.send_header('Location', target + ('?' + query if query else ''))
            self.end_headers()
            return None
        return super().send_head()


if __name__ == '__main__':
    runpy.run_path(str(ROOT / 'build.py'))
    with ThreadingHTTPServer(('127.0.0.1', 8000), Preview) as server:
        print('Preview: http://127.0.0.1:8000/', flush=True)
        server.serve_forever()
