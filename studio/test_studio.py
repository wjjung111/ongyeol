"""Run with Python Playwright and Chrome. All data is confined to a disposable context."""
import json
import threading
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
case = json.loads((root/'tests/fixtures/toji_xlsx_case.json').read_text(encoding='utf8'))
for i, floor in enumerate(case['bld']):
    floor['지번'] = case['LANDS'][i % len(case['LANDS'])]['지번']

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def run(browser, base):
    page = browser.new_page(viewport={'width':1440,'height':960})
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def route(req):
        url = req.request.url
        if url.startswith(base) and url.endswith(('arap_access.js','arap_user.js')):
            return req.fulfill(body='', content_type='text/javascript')
        return req.continue_() if url.startswith(base) else req.abort()
    page.route('**/*', route)
    url = base+'toji-studio.html'
    page.goto(url)
    def hit(name):
        page.locator('[data-do="'+name+'"]:visible').first.click()
    page.evaluate("localStorage.setItem('tojigeonmul-v0.2','untouched')")
    page.fill('#ov_caseNo','STUDIO-TEST')
    page.fill('#ov_client','테스트 의뢰인')
    page.click('#caseStatus .save-btn')
    hit('new')
    hit('list')
    page.fill('#st-search input','테스트 의뢰인')
    page.locator('#caseListPanel .caselist-tbl .btn').first.click()
    assert page.input_value('#ov_client') == '테스트 의뢰인'
    page.click('#ek_land')
    page.wait_for_selector('#st-menu [data-do="bld"]',state='detached')
    page.click('#ek_bld')
    page.wait_for_selector('#st-menu [data-do="gongsi"]',state='detached')
    page.click('#ek_tb')
    page.evaluate("""c=>{
      doSave();
      localStorage.setItem('tojigeonmul-v2-studio',JSON.stringify(c));
      localStorage.setItem('tojigeonmul-case:'+c._curId,JSON.stringify(c))
    }""", case)
    page.goto(url+'?last=1')
    page.wait_for_selector('#st-board table')
    value = page.inner_text('#sd_total')
    assert value != '-' and value in page.inner_text('#st-board')
    hit('pick:1')
    hit('gongsi')
    assert page.locator('#st-jumps .picked').get_attribute('data-do') == 'pick:1'
    for name in ['edit','view','georae','edit','gyeoljeong','bld']:
        hit(name)
    assert case['LANDS'][1]['지번'] in page.locator('#st-board .st-head').first.inner_text()
    hit('nextGroup')
    for name in ['edit','layout','desk','final','yohang','doc']:
        hit(name)
    assert value == page.inner_text('#sd_total')
    assert page.evaluate("localStorage.getItem('tojigeonmul-v0.2')") == 'untouched'
    checks=page.locator('#tab-doc label input')
    for i in [1,2,4]:
        checks.nth(i).uncheck()
    downloads=[]
    page.on('download',lambda file: downloads.append(file))
    page.click('#btnAllDocs')
    page.wait_for_function("document.querySelector('#doc_status').textContent.includes('2개 파일')",timeout=30000)
    page.wait_for_timeout(300)
    assert [f.suggested_filename.split('.')[0] for f in downloads] == ['1','4']
    for file in downloads:
        with zipfile.ZipFile(file.path()) as archive:
            assert archive.testzip() is None
    assert not errors, errors
    print('PASS: save, reopen, modes, selection, calculation, draft isolation, selected HWPX/XLSX')

if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root))) as server, sync_playwright() as p:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser=p.chromium.launch(channel='chrome')
        try:
            run(browser, 'http://127.0.0.1:%s/' % server.server_port)
        finally:
            browser.close()
            server.shutdown()
