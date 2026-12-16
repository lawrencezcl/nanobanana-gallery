#!/usr/bin/env python3
"""Post-deploy live verification for bananagallery.art (AI action plan E4).

Checks (all must pass):
 1  /                        200 for normal browser UA
 2  /                        403 for AhrefsBot (WAF)
 3  /                        403 for HeadlessChrome (WAF)
 4  /                        200 for Googlebot (search unaffected)
 5  robots.txt               blocks AhrefsBot, /api/ disallowed
 6  index.html               no fonts.googleapis.com link
 7  /fonts/fonts.css         200
 8  /fonts/*.woff2           200
 9  mirror domains           301 -> https://bananagallery.art
10  /api/t bot POST          204 without D1 write (edge gate)
11  /api/t rate limit        429 after 60 req/10s from one IP
12  prompt page              200, edge cache HIT on 2nd request
13  JS bundle                contains outbound_click funnel code
"""
import concurrent.futures as cf
import json
import sys
import urllib.error
import urllib.request

BASE = "https://bananagallery.art"
UA_BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0 Safari/537.36"
UA_GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
UA_AHREFS = "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)"
UA_HEADLESS = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/155.0 Safari/537.36"

results = []


def hit(url, ua=UA_BROWSER, method="GET", data=None, headers=None, timeout=15, follow_redirects=True):
    h = {"User-Agent": ua}
    if headers:
        h.update(headers)
    handlers = [] if follow_redirects else [_NoRedirect()]
    op = urllib.request.build_opener(*handlers) if handlers else urllib.request.build_opener()
    req = urllib.request.Request(url, method=method, headers=h, data=data)
    try:
        with op.open(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()
    except Exception as e:  # noqa: BLE001
        return 0, {}, str(e).encode()


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS" if ok else "FAIL") + f": {name}" + (f" ({detail})" if detail else ""))


def main():
    # 1-4 UA gates (home can transiently time out right after deploys; retry 3x)
    for attempt in range(3):
        s, _, _ = hit(BASE + "/")
        if s == 200:
            break
    check("home 200 for browser", s == 200, s)
    s, _, _ = hit(BASE + "/", UA_AHREFS)
    check("AhrefsBot blocked 403", s == 403, s)
    s, _, _ = hit(BASE + "/", UA_HEADLESS)
    check("HeadlessChrome blocked 403", s == 403, s)
    s, _, _ = hit(BASE + "/", UA_GOOGLEBOT)
    check("Googlebot allowed 200", s == 200, s)

    # 5 robots
    s, _, body = hit(BASE + "/robots.txt")
    txt = body.decode("utf-8", "ignore")
    check("robots blocks AhrefsBot", s == 200 and "User-agent: AhrefsBot" in txt and "Disallow: /" in txt)
    check("robots disallows /api/", "Disallow: /api/" in txt)

    # 6-8 fonts
    s, _, body = hit(BASE + "/")
    html = body.decode("utf-8", "ignore")
    check("no fonts.googleapis link", "fonts.googleapis.com/css2" not in html and "preconnect\" href=\"https://fonts.googleapis.com" not in html)
    s, _, _ = hit(BASE + "/fonts/fonts.css")
    check("fonts.css 200", s == 200, s)
    s, _, _ = hit(BASE + "/fonts/PlusJakartaSans-400-latin.woff2")
    check("woff2 200", s == 200, s)

    # 9 mirrors (no redirect follow: urllib follows 301s by default)
    for d in ("https://bananagallery.site", "https://bananagallery.cn", "https://nanobananagallery.com"):
        s, h, _ = hit(d + "/", follow_redirects=False)
        loc = h.get("location", "") or h.get("Location", "")
        check(f"mirror {d} 301->art", s == 301 and loc.rstrip("/") == "https://bananagallery.art", f"{s} {loc}")

    # 10 bot POST /api/t: WAF may 403 the bot UA at zone level (stronger than
    # the function's own 204 gate). Either way no D1 row is written.
    s, _, _ = hit(BASE + "/api/t", UA_AHREFS, method="POST", data=json.dumps({"event": "page_view"}).encode(),
                  headers={"Content-Type": "application/json"})
    check("bot POST /api/t rejected (204/403)", s in (204, 403), s)

    # 11 rate limit (concurrent burst 80)
    def beacon(i):
        return hit(BASE + "/api/t", UA_BROWSER, method="POST",
                   data=json.dumps({"event": "page_view", "path": "/"}).encode(),
                   headers={"Content-Type": "application/json"}, timeout=10)[0]
    with cf.ThreadPoolExecutor(max_workers=20) as ex:
        codes = list(ex.map(beacon, range(80)))
    check("rate limit 429 triggered", 429 in codes, f"{codes.count(204)}x204 {codes.count(429)}x429")

    # 12 edge cache HIT on prompt page
    s1, h1, _ = hit(BASE + "/prompt/gh-50206")
    s2, h2, _ = hit(BASE + "/prompt/gh-50206")
    st2 = (h2.get("cf-cache-status") or h2.get("Cf-Cache-Status") or "?")
    check("prompt page 200 + 2nd HIT", s1 == 200 and s2 == 200 and st2 == "HIT", f"{s1}/{s2} {st2}")

    # 13 bundle has funnel code
    m = None
    import re
    mm = re.search(r"/assets/index-[^\"']+\.js", html)
    if mm:
        s, _, jb = hit(BASE + mm.group(0))
        jtxt = jb.decode("utf-8", "ignore")
        check("bundle has outbound_click", s == 200 and "outbound_click" in jtxt)
        check("bundle has generate-same CTA", "generate-same-cta" in jtxt)
    else:
        check("bundle asset found", False, "no index js in html")

    # 14 restored catalog: 61 shards, manifest 60200, sitemap 60224
    s, _, body = hit(BASE + "/data/catalog-manifest.json")
    md = json.loads(body.decode())
    check("manifest totalCases 60200", s == 200 and md.get("totalCases") == 60200, md.get("totalCases"))
    check("manifest has 61 shards", len(md.get("shards", [])) == 61, len(md.get("shards", [])))
    s, _, body = hit(BASE + "/data/shard-51.json")
    check("shard-51 (NB3 expansion) live", s == 200 and len(body) > 500000, s)
    s, _, body = hit(BASE + "/data/shard-60.json")
    check("shard-60 live", s == 200 and len(body) > 100000, s)

    # 15 collections SSR
    s, _, body = hit(BASE + "/collection/ecommerce-heroshots")
    ch = body.decode("utf-8", "ignore")
    check(
        "collection ecommerce-heroshots 200 with SSR title",
        s == 200 and "电商主图转化精选" in ch and "CollectionPage" in ch,
    )
    s, _, body = hit(BASE + "/collection/typography-posters")
    ch = body.decode("utf-8", "ignore")
    check("collection typography-posters 200", s == 200 and "零乱码双语排版海报" in ch)

    # 16 sitemap-core lists collections
    s, _, body = hit(BASE + "/sitemap-core.xml")
    sm = body.decode("utf-8", "ignore")
    check("sitemap-core has 5 collections", sm.count("/collection/") >= 5, sm.count("/collection/"))

    # 17 WebP thumbs live
    s, _, _ = hit(BASE + "/images/thumbs/case_3d_pavilion_1796776314233-640.webp")
    check("webp thumb 640w live", s == 200, s)

    failed = [n for n, ok in results if not ok]
    print(f"\n{'='*50}\n{len(results)-len(failed)}/{len(results)} passed")
    if failed:
        print("FAILED:", failed)
        sys.exit(1)
    print("ALL CHECKS PASSED")


if __name__ == "__main__":
    main()
