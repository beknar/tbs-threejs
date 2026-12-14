"""Cache small OSM API extracts, subdividing dense tiles on the node limit."""
from pathlib import Path
import time
import urllib.request
from urllib.error import HTTPError, URLError
from xml.etree import ElementTree as ET


def tile(x, y, w, h, name):
    path = Path('.export/moscow' + name + '.osm')
    if path.exists():
        return [path]
    children = [(x + i*w/2, y + j*h/2, w/2, h/2, name + str(i) + str(j))
                for i in range(2) for j in range(2)]
    if any(Path('.export/moscow' + child[-1] + '.osm').exists() for child in children):
        return [file for child in children for file in tile(*child)]
    bbox = ','.join('%.7f' % k for k in (x, y, x+w, y+h))
    req = urllib.request.Request("https://api.openstreetmap.org/api/0.6/map?bbox=" + bbox,
        headers={'User-Agent': 'BeautifulSyndicateGame/1.0 (https://github.com/beknar/tbs-threejs)'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=100) as response:
                body = response.read()
            ET.fromstring(body)
            path.write_bytes(body)
            time.sleep(2)
            return [path]
        except (URLError, TimeoutError, ET.ParseError) as error:
            if isinstance(error, HTTPError) and error.code == 400 and len(name) < 4:
                return [file for child in children for file in tile(*child)]
            if attempt == 2:
                raise
            time.sleep(5)


def extracts():
    Path('.export').mkdir(exist_ok=True)
    return [file for i in range(4) for j in range(4)
            for file in tile(37.587+i*.0165, 55.7385+j*.00925, .0165, .00925, str(i)+str(j))]
