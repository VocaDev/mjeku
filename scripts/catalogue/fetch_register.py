#!/usr/bin/env python3
"""Read the public register of authorised medicines, page by page, for the prescription status.

    python -I -X utf8 scripts/catalogue/fetch_register.py <output.json>

It reads the pages a visitor sees, the way a browser's "Tjetra" (next) button does: one request at a time,
with a pause between them. It stops at the first refusal or unexpected page and writes nothing then: no
retries, no login, no CAPTCHA, no way around a block. The output is raw data: keep it outside the repository.
"""
import html
import http.cookiejar
import json
import re
import sys
import time
import urllib.parse
import urllib.request

URL = 'https://barnatari.rks-gov.net/PublicLists/ProdAppAuthMarketingActiveProducts.aspx'
NEXT = 'ctl00$MainContent$dpProducts$ctl00$ctl02'
PAUSE_SECONDS = 3
AGENT = 'medicine-catalogue-import/1.0'
# Columns of the page's table, in order. Prices are read past and never stored.
COLUMNS = ['name', 'substance', 'strength', 'form', 'pack', 'atc', 'legal', 'holder', 'manufacturer', 'ma', None, 'status']


def text_of(fragment):
    return html.unescape(re.sub(r'<[^>]+>', '', fragment)).strip()


def hidden_fields(page):
    return {name: html.unescape(value) for name, value in
            re.findall(r'<input type="hidden" name="(__\w+)" id="\w+" value="([^"]*)"', page)}


def rows_of(page):
    out = []
    for row in re.findall(r'<tr[^>]*>(.*?)</tr>', page, flags=re.S):
        cells = [text_of(cell) for cell in re.findall(r'<td[^>]*>(.*?)</td>', row, flags=re.S)]
        if len(cells) == len(COLUMNS):
            out.append({key: value for key, value in zip(COLUMNS, cells) if key})
    return out


def main(target):
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    opener.addheaders = [('User-Agent', AGENT)]

    def load(data=None):
        body = urllib.parse.urlencode(data).encode() if data else None
        # A refusal (4xx, 5xx, timeout) raises and ends the run.
        with opener.open(URL, body, timeout=60) as response:
            page = response.read().decode('utf-8', 'replace')
        if response.status != 200 or 'captcha' in page.lower():
            raise SystemExit('Stopped: the register did not answer with a normal page.')
        return page

    page = load()
    total = re.search(r'Gjithsej produkte:\s*(\d+)', page)
    if not total:
        raise SystemExit('Stopped: the page no longer shows the product count.')
    total = int(total.group(1))
    products = []
    number = 1
    while True:
        found = rows_of(page)
        if not found:
            raise SystemExit(f'Stopped: page {number} has no product rows.')
        products.extend(found)
        if number % 25 == 0:
            print(f'page {number}: {len(products)} of {total}', flush=True)
        # The "next" link is a plain disabled anchor on the last page.
        if urllib.parse.quote(NEXT, safe='$') not in page and NEXT not in page:
            break
        if number > total:
            raise SystemExit('Stopped: more pages than products.')
        time.sleep(PAUSE_SECONDS)
        page = load({**hidden_fields(page), '__EVENTTARGET': NEXT, '__EVENTARGUMENT': ''})
        number += 1

    if len(products) != total:
        raise SystemExit(f'Stopped: read {len(products)} rows, the page says {total}.')
    with open(target, 'w', encoding='utf-8') as out:
        json.dump({'source': URL, 'read': time.strftime('%Y-%m-%d'), 'products': products}, out, ensure_ascii=False)
    print(f'done: {number} pages, {len(products)} products')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('usage: fetch_register.py <output.json>')
    main(sys.argv[1])
