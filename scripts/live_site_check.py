"""Live availability and SEO-route monitor for the public PDF Globe site.

Runs with the Python standard library only. It checks every URL currently
listed in the production sitemap, critical frontend assets, robots.txt, and
the deployed API health/capability manifest.
"""
from __future__ import annotations

import concurrent.futures
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

SITE_URL = "https://pdf-globe.pages.dev"
API_URL = "https://pdf-globe.onrender.com"
USER_AGENT = "PDF-Globe-Live-Monitor/1.0 (+https://github.com/hamedasaad591-cyber/PDF-Globe)"
TIMEOUT = 30
RETRIES = 4
RETRYABLE_STATUS = {429, 500, 502, 503, 504}
REQUIRED_CAPABILITIES = (
    "compress_pdf",
    "pdf_to_word",
    "pdf_to_excel",
    "pdf_to_powerpoint",
    "word_to_pdf",
    "excel_to_pdf",
    "powerpoint_to_pdf",
    "dicom_to_pdf",
    "image_conversion",
    "dwg_to_pdf",
    "protect_pdf",
    "unlock_pdf",
    "repair_pdf",
    "translate",
)


def fetch(url: str, timeout: int = TIMEOUT, user_agent: str = USER_AGENT) -> tuple[int, bytes, str, float, str]:
    """GET a URL with bounded retries for transient CDN/server responses."""
    last_error = "unknown network error"
    for attempt in range(RETRIES):
        started = time.monotonic()
        request = urllib.request.Request(
            url,
            headers={
                "User-Agent": user_agent,
                "Accept": "text/html,application/xml,text/plain,application/json,*/*",
                "Cache-Control": "no-cache",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                body = response.read(5 * 1024 * 1024 + 1)
                if len(body) > 5 * 1024 * 1024:
                    raise RuntimeError(f"Response exceeds 5 MB safety limit: {url}")
                elapsed = time.monotonic() - started
                return (
                    response.status,
                    body,
                    response.headers.get("Content-Type", "").lower(),
                    elapsed,
                    response.geturl(),
                )
        except urllib.error.HTTPError as exc:
            body = exc.read(2048)
            last_error = f"HTTP {exc.code}: {body[:200]!r}"
            if exc.code not in RETRYABLE_STATUS:
                return exc.code, body, exc.headers.get("Content-Type", "").lower(), time.monotonic() - started, exc.geturl()
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = str(exc)[:250]
        if attempt < RETRIES - 1:
            time.sleep(min(2 ** attempt, 8))
    raise RuntimeError(f"Request failed after {RETRIES} attempts: {url} ({last_error})")


def fetch_api_health(
    url: str,
    timeout: int = 12,
    max_wait_seconds: int = 150,
) -> tuple[int, bytes, str, float, str]:
    """Wait for Render's free instance with a strict overall deadline.

    Each probe has a short socket timeout, while the overall startup budget
    accommodates normal free-instance wake-up delays. This prevents a monitor
    run from spending more than six minutes in repeated per-request timeouts.
    """
    started_all = time.monotonic()
    deadline = started_all + max_wait_seconds
    last_error = "unknown startup error"
    attempts = 0

    while True:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            break

        attempts += 1
        started = time.monotonic()
        request = urllib.request.Request(
            url,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "application/json,text/plain,*/*",
                "Cache-Control": "no-cache",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=max(1, min(timeout, remaining))) as response:
                body = response.read(1024 * 1024 + 1)
                if len(body) > 1024 * 1024:
                    raise RuntimeError(f"API health response exceeds 1 MB safety limit: {url}")
                return (
                    response.status,
                    body,
                    response.headers.get("Content-Type", "").lower(),
                    time.monotonic() - started_all,
                    response.geturl(),
                )
        except urllib.error.HTTPError as exc:
            body = exc.read(2048)
            last_error = f"HTTP {exc.code}: {body[:200]!r}"
            if exc.code not in RETRYABLE_STATUS:
                return (
                    exc.code,
                    body,
                    exc.headers.get("Content-Type", "").lower(),
                    time.monotonic() - started_all,
                    exc.geturl(),
                )
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = str(exc)[:250]

        if attempts == 1:
            print(
                "INFO: API health is not ready yet; retrying for up to "
                f"{max_wait_seconds}s (last response: {last_error})."
            )
        pause = min(5, max(0, deadline - time.monotonic()))
        if pause <= 0:
            break
        time.sleep(pause)

    elapsed = time.monotonic() - started_all
    raise RuntimeError(
        f"API did not become ready within the {max_wait_seconds}s startup window "
        f"({attempts} probes): {url} ({last_error})"
    )

def fetch_public_playlist(
    url: str,
    max_wait_seconds: int = 180,
) -> tuple[int, bytes, str, float, str]:
    """Wait for a newly published Pages asset to replace a stale 200/404 response."""
    started = time.monotonic()
    deadline = started + max_wait_seconds
    last_error = "playlist has not been published yet"
    while True:
        try:
            result = fetch(url)
            status, body, content_type, elapsed, final_url = result
            if status == 200 and body.startswith(b"#EXTM3U") and b"#EXTINF" in body:
                return status, body, content_type, time.monotonic() - started, final_url
            last_error = f"HTTP {status}; response does not contain a valid M3U playlist"
        except Exception as exc:
            last_error = str(exc)[:300]
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise RuntimeError(
                f"Public playlist did not become available within {max_wait_seconds}s: {url} ({last_error})"
            )
        time.sleep(min(5, remaining))


def require(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(message)


def _html_attributes(markup: str) -> dict[str, str]:
    attributes: dict[str, str] = {}
    for match in re.finditer(r"""([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')""", markup):
        attributes[match.group(1).lower()] = match.group(2) if match.group(2) is not None else match.group(3)
    return attributes


def check_page(url: str) -> tuple[str, float, int, str, list[str]]:
    status, body, content_type, elapsed, final_url = fetch(url)
    require(status == 200, f"{url}: expected HTTP 200, received {status}")
    require(final_url == url, f"{url}: redirects to {final_url}; sitemap URLs must be final canonical URLs")
    require("text/html" in content_type, f"{url}: expected HTML, received {content_type or 'unknown content type'}")
    require(body.strip(), f"{url}: empty response body")
    html = body.decode("utf-8", errors="replace")

    html_tag = re.search(r"<html\b[^>]*>", html, re.I)
    lang = _html_attributes(html_tag.group(0)).get("lang", "") if html_tag else ""
    require(lang in {"ar", "en"}, f"{url}: missing or unsupported HTML language declaration")

    title_match = re.search(r"<title[^>]*>([\s\S]*?)</title>", html, re.I)
    title = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", title_match.group(1))).strip() if title_match else ""
    require(len(title) >= 16, f"{url}: missing or too-short page title")

    description = ""
    for markup in re.findall(r"<meta\b[^>]*>", html, re.I):
        attrs = _html_attributes(markup)
        if attrs.get("name", "").lower() == "description":
            description = attrs.get("content", "").strip()
            break
    require(len(description) >= 70, f"{url}: missing or too-short meta description")

    canonical = ""
    for markup in re.findall(r"<link\b[^>]*>", html, re.I):
        attrs = _html_attributes(markup)
        if attrs.get("rel", "").lower() == "canonical":
            canonical = attrs.get("href", "").strip()
            break
    require(canonical == url, f"{url}: canonical URL mismatch (found {canonical or 'none'})")

    h1_match = re.search(r"<h1[^>]*>([\s\S]*?)</h1>", html, re.I)
    h1_text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h1_match.group(1))).strip() if h1_match else ""
    require(len(h1_text) >= 5, f"{url}: missing or empty H1 heading")

    # Record same-origin navigation and static resources from every indexed page.
    local_references: set[str] = set()
    for markup in re.findall(r"<(?:a|link|script|img|source)\b[^>]*>", html, re.I):
        attrs = _html_attributes(markup)
        for attribute in ("href", "src"):
            value = attrs.get(attribute, "").strip()
            if not value:
                continue
            parsed = urllib.parse.urlsplit(urllib.parse.urljoin(url, value))
            if parsed.scheme in {"http", "https"} and parsed.netloc == "pdf-globe.pages.dev":
                local_references.add(urllib.parse.urlunsplit((
                    parsed.scheme, parsed.netloc, parsed.path or "/", "", ""
                )))
    return url, elapsed, len(body), title, sorted(local_references)


def check_local_reference(url: str) -> tuple[str, float, int]:
    status, body, content_type, elapsed, final_url = fetch(url)
    require(status == 200, f"Internal reference {url}: expected HTTP 200, received {status}")
    require(final_url == url, f"Internal reference {url} redirects to {final_url}; update the link to its final URL")
    require(body, f"Internal reference {url}: empty response body")
    return url, elapsed, len(body)


def main() -> int:
    failures: list[str] = []
    checked_pages: list[tuple[str, float, int]] = []
    seo_titles: list[tuple[str, str]] = []
    local_references: set[str] = set()

    # Public homepage: language, title, canonical and indexability.
    for path, expected_lang, expected_canonical in (
        ("/", "ar", SITE_URL + "/"),
        ("/en/", "en", SITE_URL + "/en/"),
    ):
        url = SITE_URL + path
        try:
            status, body, content_type, elapsed, final_url = fetch(url)
            html = body.decode("utf-8", errors="replace")
            require(status == 200, f"{url}: expected HTTP 200, received {status}")
            require("text/html" in content_type, f"{url}: expected HTML, received {content_type}")
            require(re.search(r"<html\b[^>]*\blang=[\"']" + re.escape(expected_lang) + r"[\"']", html, re.I),
                    f"{url}: expected html lang={expected_lang}")
            require(re.search(r"<title>.*?PDF Globe.*?</title>", html, re.I | re.S),
                    f"{url}: PDF Globe title is missing")
            require(re.search(r'<link\b[^>]*rel=["\']canonical["\'][^>]*href=["\']' + re.escape(expected_canonical), html, re.I),
                    f"{url}: canonical URL is missing or incorrect")
            require(re.search(r'<meta\b[^>]*name=["\']robots["\'][^>]*content=["\']index,follow', html, re.I),
                    f"{url}: index/follow robots directive is missing")
            checked_pages.append((url, elapsed, len(body)))
            print(f"PASS homepage {expected_lang}: HTTP 200, title, canonical, language and indexability ({elapsed:.2f}s)")
        except Exception as exc:
            failures.append(str(exc))

    # robots.txt and the sitemap must be reachable through the public rewrite rules.
    try:
        status, body, content_type, elapsed, final_url = fetch(SITE_URL + "/robots.txt")
        robots = body.decode("utf-8", errors="replace")
        require(status == 200, f"/robots.txt: HTTP {status}")
        require("Sitemap: " + SITE_URL + "/sitemap.xml" in robots, "/robots.txt does not point to the public sitemap")
        print(f"PASS robots.txt rewrite and sitemap declaration ({elapsed:.2f}s)")
    except Exception as exc:
        failures.append(str(exc))

    # Public IPTV playlists are hosted from the same static root; keep their
    # published paths covered so a repository-root/static-root mismatch is caught.
    for playlist_path in (
        "/iptv/global-free-official-hls.m3u",
        "/iptv/global-all-public-channels.m3u",
    ):
        try:
            playlist_url = SITE_URL + playlist_path
            status, body, content_type, elapsed, final_url = fetch_public_playlist(playlist_url)
            require(status == 200, f"{playlist_path}: HTTP {status}")
            require(final_url == playlist_url, f"{playlist_path} redirects to {final_url}")
            require(body.startswith(b"#EXTM3U"), f"{playlist_path} is not a valid M3U playlist")
            require(b"#EXTINF" in body, f"{playlist_path} contains no channel entries")
            print(f"PASS public IPTV playlist {playlist_path}: HTTP 200, {len(body)} bytes ({elapsed:.2f}s)")
        except Exception as exc:
            failures.append(str(exc))

    urls: list[str] = []
    try:
        sitemap_url = SITE_URL + "/sitemap.xml"
        googlebot_ua = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
        status, body, content_type, elapsed, final_url = fetch(sitemap_url, user_agent=googlebot_ua)
        require(status == 200, f"/sitemap.xml: HTTP {status}")
        require(final_url == sitemap_url, f"/sitemap.xml redirects to {final_url}")
        require(
            "application/xml" in content_type or "text/xml" in content_type,
            f"/sitemap.xml has an unsupported Content-Type: {content_type or 'missing'}",
        )
        require(body.lstrip().startswith(b"<"), "/sitemap.xml does not begin with XML markup")
        root = ET.fromstring(body)
        namespace = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        urls = [node.text.strip() for node in root.findall(".//sm:loc", namespace) if node.text and node.text.strip()]
        require(len(urls) >= 30, f"Sitemap unexpectedly contains only {len(urls)} URLs (expected at least 30)")
        require(len(urls) == len(set(urls)), "Sitemap contains duplicate URLs")
        require(all(not urllib.parse.urlsplit(item).path.endswith(".html") for item in urls), "Sitemap contains a redirecting .html URL")
        require(SITE_URL + "/" in urls and SITE_URL + "/en/" in urls, "Sitemap is missing Arabic or English homepage")
        for item in urls:
            parsed = urllib.parse.urlparse(item)
            require(parsed.scheme == "https" and parsed.netloc == "pdf-globe.pages.dev",
                    f"Sitemap contains an off-domain or non-HTTPS URL: {item}")
        print(f"PASS public sitemap: HTTP 200, {content_type}, no redirect, {len(urls)} unique HTTPS URLs ({elapsed:.2f}s)")
    except Exception as exc:
        failures.append(str(exc))

    # Every public route advertised to search engines must resolve successfully.
    if urls:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            futures = {pool.submit(check_page, url): url for url in urls}
            for future in concurrent.futures.as_completed(futures):
                url = futures[future]
                try:
                    page_url, page_elapsed, page_size, page_title, page_links = future.result()
                    checked_pages.append((page_url, page_elapsed, page_size))
                    seo_titles.append((page_url, page_title))
                    local_references.update(page_links)
                except Exception as exc:
                    failures.append(str(exc))

        title_groups: dict[str, list[str]] = {}
        for page_url, page_title in seo_titles:
            title_groups.setdefault(page_title.casefold(), []).append(page_url)
        duplicate_titles = [items for items in title_groups.values() if len(items) > 1]
        if duplicate_titles:
            failures.append("Duplicate SEO page titles: " + "; ".join(", ".join(items) for items in duplicate_titles))
        else:
            print(f"PASS SEO metadata for all {len(seo_titles)} sitemap pages: unique titles, descriptions, canonical URLs, language and H1")

    # Visit every same-origin link and local asset discovered across the sitemap.
    if local_references:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            futures = {pool.submit(check_local_reference, item): item for item in sorted(local_references)}
            for future in concurrent.futures.as_completed(futures):
                try:
                    reference, elapsed, size = future.result()
                    checked_pages.append((reference, elapsed, size))
                except Exception as exc:
                    failures.append(str(exc))
        if not failures:
            print(f"PASS all {len(local_references)} unique same-domain links and page assets")

    # Critical frontend files referenced by both language versions.
    for path, expected_type in (
        ("/style.css", "text/css"),
        ("/app.js", "javascript"),
        ("/api-config.js", "javascript"),
        ("/favicon.svg", "image/svg+xml"),
    ):
        url = SITE_URL + path
        try:
            status, body, content_type, elapsed, final_url = fetch(url)
            require(status == 200, f"{path}: HTTP {status}")
            require(expected_type in content_type, f"{path}: unexpected content type {content_type}")
            require(body, f"{path}: empty asset")
            checked_pages.append((url, elapsed, len(body)))
            print(f"PASS frontend asset {path}: HTTP 200, {content_type} ({elapsed:.2f}s)")
        except Exception as exc:
            failures.append(str(exc))

    # Public API health and feature manifest. Allow Render's free instance time to wake from idle.
    try:
        status, body, content_type, elapsed, final_url = fetch_api_health(API_URL + "/api/health")
        require(status == 200, f"API health: HTTP {status}")
        health = json.loads(body.decode("utf-8"))
        require(health.get("ok") is True, "API health did not report ok=true")
        capabilities = health.get("capabilities") or {}
        missing = [name for name in REQUIRED_CAPABILITIES if capabilities.get(name) is not True]
        require(not missing, "API is missing required capabilities: " + ", ".join(missing))
        print(f"PASS deployed API health and {len(REQUIRED_CAPABILITIES)} required capabilities ({elapsed:.2f}s)")
    except Exception as exc:
        failures.append(str(exc))

    if checked_pages:
        slowest = sorted(checked_pages, key=lambda item: item[1], reverse=True)[:5]
        print("SLOWEST CHECKED URLS:")
        for url, elapsed, size in slowest:
            print(f"  {elapsed:.2f}s  {size:>8} bytes  {url}")

    print(f"SUMMARY: {len(checked_pages)} page/asset URLs checked; {len(urls)} sitemap URLs discovered; {len(failures)} failure(s)")
    if failures:
        for failure in failures:
            print("FAIL:", failure, file=sys.stderr)
        return 1
    print("PASS ALL LIVE SITE MONITOR CHECKS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
