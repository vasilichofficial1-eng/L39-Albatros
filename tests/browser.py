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
    page.set_default_timeout(60000)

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
    shown('a[href="#book/nav"]')
    for width in (320, 390, 768, 1024, 1440, 390):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    click('.studyCards a[href="#cases"]')
    shown("#studyquery")
    assert page.locator(".studyRows a").count() == 66
    page.fill("#studyquery", "самовыключение")
    click(".studyRows a")
    shown(".headingMark")
    assert "с. 150 " in page.locator(".rtitle span").inner_text()
    action("back")
    shown("#studyquery")
    assert page.input_value("#studyquery") == "самовыключение"
    click("#studyreset")
    page.select_option("#studygroup", label="Кресла К-93.Л39")
    assert page.locator(".studyRows a").count() == 6
    page.goto(url + "#questions")
    click('.studyRows a[href="#questions/001"]')
    click("#keep")
    assert page.locator("#keep").get_attribute("aria-pressed") == "true"
    click('.answer .studyRows a[href="#read/pad14"]')
    shown("#page canvas")
    action("back")
    shown("#keep")
    page.goto(url + "#home")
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
    shown('.studyHints a[href^="#questions"]')
    page.goto(url + "#questions?repeat=1")
    shown('.studyRows a[href="#questions/001"]')
    assert page.locator(".studyRows a").count() == 1
    page.goto(url + "#cases?q=" + quote("помпаж"))
    click(".studyRows a")
    shown(".headingMark")
    assert "с. 154 " in page.locator(".rtitle span").inner_text()
    # Полные изображения и миниатюры доступны после отключения сети.
    page.goto(url + "#gallery")
    shown("#figbook")
    for book, count in (("rle", 77), ("air", 141), ("ao", 128), ("av", 55), ("nav", 217), ("pad", 101)):
        page.select_option("#figbook", book)
        assert f"Найдено {count} из 719" in page.locator(".atlas-count").inner_text()
        click("#figresults .figcard")
        shown(".figure-scroll img")
        action("fignext")
        shown(".figure-scroll img")
        action("close")
    page.fill("#figquery", "Рис. 1.7")
    assert page.locator("#figresults .figcard").count() == 1
    page.wait_for_function("""() => {
        const el = document.querySelector('#figresults .tile img')
        return el.naturalWidth > 0 && el.parentElement.offsetWidth > 70
    }""")
    click("#figresults .figcard")
    shown(".figure-scroll img")
    action("figzoom")
    shown(".figure-scroll.enlarged")
    click(".viewer .primary")
    shown("#page canvas")
    assert page.url.endswith("#read/pad15")
    for page_id in ("ao46", "pad15", "air14", "air28", "av45", "rle204"):
        check_book(page_id)
    for n in (1, 4, 5, 26, 61, 100, 122, 123, 238, 239, 240, 241, 248):
        check_book("pad" + str(n))
        assert f"PDF {n}" in page.locator(".rtitle span").inner_text()
        assert page.locator("#page canvas").evaluate("""c=>{
            const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
            let dark=0;
            for(let i=0;i<a.length;i+=40)if(a[i]<140)dark++;
            return dark>c.width*c.height*0.00015;
        }"""), n
    action("readmore")
    assert page.locator('[data-action="spread"]').count()==0
    action("close")
    click('.rfoot [data-action="jump"]')
    page.select_option("#type","file")
    page.fill("#number","61")
    click("#jumpform button[type=submit]")
    shown("#page canvas")
    assert page.url.endswith("#read/pad61")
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

