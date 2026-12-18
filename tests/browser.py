"""Дополнительная проверка в Chromium или WebKit, включая чтение при выключенном сервере."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import quote

from playwright.sync_api import sync_playwright

parser = ArgumentParser(description=__doc__)
parser.add_argument("--browser", choices=("chromium", "webkit"), default="chromium")
parser.add_argument("--executable", help="Необязательный путь к браузеру")
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]


class StaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def run(browser, url, server):
    errors = []
    context = browser.new_context(viewport={"width": 390, "height": 844}, locale="ru-RU")
    page = context.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(30000)

    def shown(selector):
        page.locator(selector).first.wait_for(state="visible")

    def click(selector):
        page.locator(selector).first.click()

    def action(name):
        click(f'[data-action="{name}"]')

    def check_book(page_id):
        page.goto(url + "#read/" + page_id, wait_until="domcontentloaded")
        shown("#page canvas")
        assert page.locator("#page canvas").evaluate("c=>c.width>600 && c.height>600")
        print(page.locator(".rtitle span").inner_text())

    page.goto(url)
    shown(".shelf")
    for width in (320, 390, 768, 1024, 1440, 390):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    query = "коэффициент подъёмной силы"
    page.locator("#hero-input").press_sequentially(query, delay=25)
    assert page.locator("#query").input_value() == query
    page.keyboard.press("Enter")
    shown('#matches .result a[href*="pad15"]')
    click("#matches .result .mark")
    click('#matches .result a[href*="pad15"]')
    shown("#page canvas")
    action("text")
    shown(".transcript mark")
    action("back")
    shown("#matches .result .checked")
    click(".best")
    click('.barlist [data-number="2"]')
    assert "44°" in page.locator("#config-body").inner_text()
    click(".asidefig .figcard")
    shown(".viewer[open]")
    action("close")
    check_book("ao45")
    for n in (46, 47, 48, 49):
        action("next")
        shown("#page canvas")
        assert f"с. {n} " in page.locator(".rtitle span").inner_text()
    action("readmore")
    action("spread")
    shown("#page canvas")
    action("next")
    shown("#page canvas")
    assert "PDF 26" in page.locator(".rtitle span").inner_text()
    page.goto(url + "#home")
    page.wait_for_function("!!navigator.serviceWorker?.controller")
    click(".offline")
    action("download")
    shown('[data-action="remove"]')
    action("close")
    # Остановка сервера проверяет реальное чтение из Cache Storage.
    server.shutdown()
    server.server_close()
    if args.browser == "chromium":
        context.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    shown(".shelf")
    page.goto(url + "#search?q=" + quote(query))
    shown('#matches .result a[href*="pad15"]')
    for page_id in ("ao46", "pad15", "sd20", "rle204"):
        check_book(page_id)
    page.goto(url + "#saved")
    shown(".result .checked")
    assert not errors, errors
    print("Поиск, чтение, закладки и запуск без сервера работают.")


with ThreadingHTTPServer(("127.0.0.1", 0), partial(StaticHandler, directory=root)) as http:
    Thread(target=http.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            engine = getattr(pw, args.browser)
            opened = engine.launch(headless=True, executable_path=args.executable)
            try:
                run(opened, f"http://127.0.0.1:{http.server_port}/", http)
            finally:
                opened.close()
    finally:
        http.shutdown()

