from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for width in (390,1280):
        page=browser.new_page(viewport={'width':width,'height':844})
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(url)
        page.locator('.studyCards a[href="#training"]').first.click()
        assert page.locator('.trainTile').count()==15
        page.locator('.trainTile[href="#training/1"]').click()
        assert page.locator('.trainSection').count()==3
        assert page.locator('.trainTopic').count()==12
        page.locator('.trainTopic summary').first.click()
        page.locator('.trainText').first.wait_for()
        page.wait_for_function("document.querySelector('.trainText')?.textContent.length > 100")
        assert page.locator('.trainReadBar a').first.get_attribute('href')=='#read/rle149?section=149-265'
        page.locator('.trainSection').nth(1).locator('summary').first.click()
        page.wait_for_function("document.querySelectorAll('.trainText')[1]?.textContent.length > 100")
        page.locator('.trainSection').nth(2).locator('summary').first.click()
        assert '15 км' in page.locator('.trainSection').nth(2).inner_text()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        page.goto(url+'#training/15')
        assert page.locator('.trainSection').count()==1
        assert page.locator('.trainTopic').count()==4
        assert not errors,errors
        page.close()
    browser.close()
server.shutdown()
print('Мобильная и настольная проверка карточек пройдена')
