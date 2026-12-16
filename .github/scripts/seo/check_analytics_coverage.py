#!/usr/bin/env python3
"""Verify that sitemap pages load the shared, consent-aware GTM bootstrap."""

from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlsplit

from check_sitemap import BASE_URL, REPO_ROOT, load_sitemap_urls


class AnalyticsMarkup(HTMLParser):
    def __init__(self, url: str) -> None:
        super().__init__()
        self.url = url
        self.in_head = False
        self.loaders: list[bool] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "head":
            self.in_head = True
        if tag != "script":
            return
        attributes = dict(attrs)
        src = attributes.get("src")
        if not src or urljoin(self.url, src) != urljoin(BASE_URL, "js/cookie-consent.js"):
            return
        self.loaders.append(
            self.in_head
            and attributes.get("data-gtm-id") == "GTM-PBS8M2JR"
            and attributes.get("type") in (None, "text/javascript", "application/javascript")
            and not {"async", "defer", "nomodule"}.intersection(attributes)
        )

    def handle_endtag(self, tag: str) -> None:
        if tag == "head":
            self.in_head = False


def main() -> int:
    urls = sorted(url for url in load_sitemap_urls() if url.startswith(BASE_URL))
    failures: list[str] = []
    for url in urls:
        path = unquote(urlsplit(url).path).lstrip("/")
        if not path or path.endswith("/"):
            path += "index.html"
        page = REPO_ROOT / path
        if not page.is_file():
            failures.append(f"{path}: sitemap page not found")
            continue
        markup = AnalyticsMarkup(url)
        markup.feed(page.read_text(encoding="utf-8-sig"))
        if markup.loaders != [True]:
            failures.append(f"{path}: expected one synchronous site consent script in <head>")

    print(f"Analytics coverage: {len(urls) - len(failures)}/{len(urls)} sitemap pages")
    for failure in failures:
        print(failure)
    return int(bool(failures) or not urls)


if __name__ == "__main__":
    raise SystemExit(main())
