#!/usr/bin/env python3
"""Push all canonical URLs from site/sitemap.xml to IndexNow (Bing / Yandex / etc.)."""

import json
from pathlib import Path
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / "site"
HOST = "clipforai.app"
INDEXNOW_KEY = "7e4a9c2f8b1d4e6a93c5f0b2d8e1a4c7"
KEY_LOCATION = f"https://{HOST}/{INDEXNOW_KEY}.txt"


def load_sitemap_urls():
    tree = ET.parse(SITE_DIR / "sitemap.xml")
    root = tree.getroot()
    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    return [loc.text.strip() for loc in root.findall("sm:url/sm:loc", ns) if loc.text]


def main():
    urls = load_sitemap_urls()
    payload = {
        "host": HOST,
        "key": INDEXNOW_KEY,
        "keyLocation": KEY_LOCATION,
        "urlList": urls,
    }
    body = json.dumps(payload).encode("utf-8")
    endpoints = [
        "https://api.indexnow.org/indexnow",
        "https://www.bing.com/indexnow",
    ]
    results = []
    for ep in endpoints:
        req = urllib.request.Request(
            ep,
            data=body,
            headers={"Content-Type": "application/json; charset=utf-8"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                results.append({"endpoint": ep, "status": resp.status, "body": resp.read().decode("utf-8", "ignore")})
        except urllib.error.HTTPError as err:
            results.append({"endpoint": ep, "status": err.code, "body": err.read().decode("utf-8", "ignore")})
    print(json.dumps({"keyLocation": KEY_LOCATION, "urlCount": len(urls), "urls": urls, "results": results}, indent=2))


if __name__ == "__main__":
    main()
