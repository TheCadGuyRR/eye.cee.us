"""Run with python3 server.py. Serve only the terminal and its news endpoint."""
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Lock
import time
from urllib.request import Request, urlopen
from xml.etree import ElementTree

feeds = {
    "BBC": "https://feeds.bbci.co.uk/news/world/rss.xml",
    "Guardian": "https://www.theguardian.com/world/rss",
    "Al Jazeera": "https://www.aljazeera.com/xml/rss/all.xml",
    "BBC Business": "https://feeds.bbci.co.uk/news/business/rss.xml"
}
lock = Lock()
cache = {}
deadline = 0


def fetch(pair):
    name, url = pair
    stories = []
    try:
        request = Request(url, headers={"User-Agent": "EyeCeeUs RSS Reader/1.0"})
        with urlopen(request, timeout=7) as response:
            root = ElementTree.fromstring(response.read(1500000))
        for item in root.findall("./channel/item")[:24]:
            title = item.findtext("title")
            link = item.findtext("link", "")
            if title and link.startswith("https://"):
                date = parsedate_to_datetime(item.findtext("pubDate")).timestamp()
                stories.append(dict(title=title, url=link, source=name, date=date*1000))
    except Exception as error:
        print(name, error, flush=True)
    return stories


def news():
    global deadline
    with lock:
        if time.monotonic() >= deadline:
            with ThreadPoolExecutor(max_workers=4) as pool:
                groups = list(pool.map(fetch, feeds.items()))
            stories = sorted(sum(groups, []), key=lambda item: -item["date"])
            if stories:
                cache.update(items=stories, updated=time.time()*1000)
            cache["offline"] = [name for name, group in zip(feeds, groups) if not group]
            deadline = time.monotonic() + (600 if stories else 60)
        return json.dumps(cache).encode()


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/news":
            data, mime = news(), "application/json"
        elif path in ("/", "/index.html", "/app.js", "/style.css"):
            name = path[1:] or "index.html"
            mime = {"js": "text/javascript", "css": "text/css", "html": "text/html"}[name.split(".")[-1]]
            data = Path(name).read_bytes()
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    import os
    import webbrowser

    os.chdir(Path(__file__).resolve().parent)
    local = not os.environ.get("CODESPACES")
    host = "127.0.0.1" if local else ""
    with ThreadingHTTPServer((host, 8000), Handler) as server:
        if local:
            print("Eye of Sov is running at http://127.0.0.1:8000")
            print("Keep this window open. Press Ctrl+C to stop.")
            webbrowser.open("http://127.0.0.1:8000")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
