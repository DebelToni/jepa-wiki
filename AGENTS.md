# Contributing to jepa.wiki

Use Python 3.11+ from the repository root. No packages, accounts or credentials are needed for the site build.

```sh
python3 build.py     # validate the data and rebuild generated pages offline
python3 preview.py   # rebuild and serve http://127.0.0.1:8000/
```

Restart the preview after changing build inputs. Missing media, paper details and API requests go to the live site. The preview does not run Worker code. For local routing and rendering tests use Node 22+ and `node --test tests/*.test.mjs`. The [agent guide](https://jepa.wiki/llms.txt) documents the public API; the [catalogue backend](https://github.com/DebelToni/JEPA-research-landscape) is a separate project.

## Where to edit

| Change | Source |
| --- | --- |
| Reading list | `public/papers/index.html`: use the `/papers/{work_id}/` link from `/api/search?q=ARXIV_ID` first, then authors, year, a specific result or question and the original source. `data-terms` adds editorial search synonyms. |
| Catalogue and topics | `public/papers.js`, `public/topics.js`, `public/topics/index.html`, `public/catalogue.css`. Use same-origin paths. Keep editorial ranking out of the API. |
| Paper details | `src/worker/paper.mjs` renders public JSON, with `public/paper.css`. Escape all record text, validate outgoing URLs, and handle metadata-only records. |
| API and downloads | `src/pages/{developers,methodology,data}.html` are built by `build.py`. `src/worker/decks.js` delegates allowlisted research routes to `src/worker/catalogue.mjs`. Never forward visitor credentials or cache mutable API results. |
| Talk | `src/notes/*.json`: follow `src/notes/featured.json`. Use a unique YouTube ID, integer duration in seconds and increasing `[second, topic]` chapters. For embeddable recordings add the upload date (`YYYY-MM-DD`) to `src/media/upload-dates.json`. |
| Slides | `src/media/slides.csv` maps events to the hosted files in `src/media/decks.json`. For a new deck, open an issue with its official source, date and event so a maintainer can verify and stage it. |
| Short explainer | `src/pages/guide.html` is the article body. `build.py` wraps it and renders talks, slides and the sitemap. |
| Interactive course | Edit the chapter fragments in `src/jepa/` and experiments in `public/lab/`. `build.py` assembles `/jepa`. Keep measured scores, image credits and the matching controls together; `tests/labs.test.mjs` checks the published numbers. |
| Home and demos | `public/index.html`, `public/wiki.js`, `public/wiki.css`. Keep the flat directory layout, native links and mobile widths. |
| Talk search and playback | `public/talks.js`, `public/watch.js`. |

## Before a PR

- Link the primary source and cite a page, figure or timestamp for factual corrections. Describe what was measured separately from what the authors infer.
- Run the build. Open the affected route, check internal links and try a relevant search or chapter jump. For visual changes check both phone and desktop widths.
- Submit source changes only. Leave generated pages, transcripts, downloaded media and credentials out of Git. Do not deploy from a contribution branch.

Original text, summaries, annotations and curated data are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with attribution to [jepa.wiki contributors](https://jepa.wiki/). Code is [MIT](LICENSE). Linking a third-party work does not relicense it.
