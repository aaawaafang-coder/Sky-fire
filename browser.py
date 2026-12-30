# اختبار المتصفح: نافذتان حقيقيتان على نفس السيرفر (كمبيوتر + موبايل باللمس)
import asyncio, json, os, subprocess, sys, tempfile, time
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'
os.makedirs(OUT, exist_ok=True)
PORT = '3998'
async def main():
    env = dict(os.environ, PORT=PORT, DATA_DIR=tempfile.mkdtemp())
    srv = subprocess.Popen(['node', 'server.js'], env=env, stdout=subprocess.DEVNULL); time.sleep(1)
    errors = []
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
            async def page(tag, **kw):
                ctx = await br.new_context(**kw); pg = await ctx.new_page()
                pg.on('console', lambda m: m.type in ('error','warning') and errors.append(f'{tag} {m.type}: {m.text[:600]}'))
                pg.on('pageerror', lambda e: errors.append(f'{tag} pageerror: {e}'))
                await pg.goto(f'http://localhost:{PORT}/'); return pg
            a = await page('PC', viewport={'width':1280,'height':720})
            await a.wait_for_function('window.__sf && window.__sf.profile', timeout=90000)
            await a.wait_for_timeout(4000); await a.screenshot(path=f'{OUT}/1-store.png', timeout=90000)
            b = await page('MOBILE', viewport={'width':844,'height':390}, has_touch=True, is_mobile=True)
            await b.wait_for_function('window.__sf && window.__sf.profile', timeout=90000)
            await b.wait_for_timeout(2000); await b.screenshot(path=f'{OUT}/2-store-mobile.png', timeout=90000)
            await b.set_viewport_size({'width':390,'height':760}); await b.wait_for_timeout(2500); await b.screenshot(path=f'{OUT}/3-store-portrait.png', timeout=90000)
            await b.set_viewport_size({'width':844,'height':390})
            await a.fill('#name', 'صقر'); await a.click('#play', timeout=60000)
            await b.fill('#name', 'نسر'); await b.tap('#play', timeout=60000)
            await a.wait_for_function('window.__sf.mode==="fly" && window.__sf.remotes===1', timeout=90000)
            await a.wait_for_timeout(3000)
            y0 = await a.evaluate('window.__sf.pos'); ammo0 = await a.evaluate('window.__sf.me.ammo')
            await a.keyboard.down('Space'); await a.wait_for_timeout(2500)
            await a.screenshot(path=f'{OUT}/4-fight.png', timeout=90000)
            await a.keyboard.up('Space')
            await a.keyboard.down('KeyD'); await a.wait_for_timeout(1500); await a.keyboard.up('KeyD')
            await a.keyboard.press('KeyG')
            await a.wait_for_timeout(1500)
            y1 = await a.evaluate('window.__sf.pos'); ammo1 = await a.evaluate('window.__sf.me && window.__sf.me.ammo')
            print('PC moved', y0, '->', y1, 'ammo', ammo0, ammo1, 'flares', await a.evaluate('window.__sf.me.flares'), 'frames', await a.evaluate('window.__sf.frames'))
            await b.screenshot(path=f'{OUT}/5-fight-mobile.png', timeout=90000)
            box = await b.locator('#bFire').bounding_box()
            cdp = await b.context.new_cdp_session(b)
            pt = {'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}
            m0 = await b.evaluate('window.__sf.me.ammo')
            await cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[pt]}); await b.wait_for_timeout(2000)
            await cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
            await b.wait_for_timeout(800)
            print('MOBILE ammo', m0, await b.evaluate('window.__sf.me && window.__sf.me.ammo'), 'mode', await b.evaluate('window.__sf.mode'))
            await a.click('#bMenu', timeout=60000); await a.click('#leave', timeout=60000); await a.wait_for_timeout(1500)
            print('PC back to store:', await a.evaluate('window.__sf.mode'))
            await br.close()
    finally:
        srv.kill()
        print('ERRORS:', len(errors)); print('\n'.join(errors[:20]))
asyncio.run(main())
