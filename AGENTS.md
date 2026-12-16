# Contributing to jepa.wiki

Use Python 3.11+ from the repository root. No packages, accounts or credentials are needed for the site build.

```sh
python3 build.py     # validate the data and rebuild generated pages offline
python3 preview.py   # rebuild and serve http://127.0.0.1:8000/
```

Restart the preview after changing build inputs. Images, videos and decks not in Git load from jepa.wiki. Paper search also queries the [public research catalogue](https://jepa.toni.foo/llms.txt). The catalogue backend is a separate project.

## Where to edit

| Change | Source |
| --- | --- |
| Paper | `public/papers/index.html`: add a list item to the relevant section. Put the paper URL first, then authors, year and a specific result or question. `data-terms` adds search synonyms. |
| Talk | `notes/*.json`: follow `notes/featured.json`. Use a unique YouTube ID, integer duration in seconds and increasing `[second, topic]` chapters. For embeddable recordings add the upload date (`YYYY-MM-DD`) to `upload-dates.json`. |
| Slides | `slides.csv` maps events to the hosted files in `decks.json`. For a new deck, open an issue with its official source, date and event so a maintainer can verify and stage it. |
| Explainer | `guide.html` is the article body. `build.py` wraps it and renders talks, slides and the sitemap. |
| Home and demos | `public/index.html`, `public/wiki.js`, `public/wiki.css`. Keep the flat directory layout, native links and mobile widths. |
| Search and playback | `public/papers.js`, `public/talks.js`, `public/watch.js`. |

## Before a PR

- Link the primary source and cite a page, figure or timestamp for factual corrections. Describe what was measured separately from what the authors infer.
- Run the build. Open the affected route, check internal links and try a relevant search or chapter jump. For visual changes check both phone and desktop widths.
- Submit source changes only. Leave generated pages, transcripts, downloaded media and credentials out of Git. Do not deploy from a contribution branch.

Original text, summaries, annotations and curated data are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with attribution to [jepa.wiki contributors](https://jepa.wiki/). Code is [MIT](LICENSE). Linking a third-party work does not relicense it.
