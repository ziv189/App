#!/usr/bin/env python3
"""Put the page together from src/page.html and src/style.css:

  ../index.html     a complete page, for opening locally or hosting anywhere
  ../artifact.html  the same page without the outer document tags, for publishing as a Claude artifact

The JavaScript stays in separate ES module files (src/main.js and the modules it imports).
"""
import pathlib

GAME = pathlib.Path(__file__).resolve().parent.parent
src = GAME / "src"
page = (src / "page.html").read_text(encoding="utf-8").replace("/*CSS*/", (src / "style.css").read_text(encoding="utf-8"))
(GAME / "artifact.html").write_text(page, encoding="utf-8")
head_end = page.index("</script>", page.index('type="importmap"')) + len("</script>")
full = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        + page[:head_end] + "\n</head>\n<body>\n" + page[head_end:] + "\n</body>\n</html>\n")
(GAME / "index.html").write_text(full, encoding="utf-8")
print(f"index.html {len(full) / 1000:.0f} KB, artifact.html {len(page) / 1000:.0f} KB")
