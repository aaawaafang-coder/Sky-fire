# لقطات أثناء تلقّي ضربات: انفجارات ودخان وأضرار وشاشة السقوط
import asyncio, os, subprocess, sys, tempfile, time
from playwright.async_api import async_playwright
OUT = sys.argv[1]; PORT = '3997'
async def main():
    srv = subprocess.Popen(['node','server.js'], env=dict(os.environ, PORT=PORT, DATA_DIR=tempfile.mkdtemp()), stdout=subprocess.DEVNULL); time.sleep(1)
    atk = None; errors = []
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
            pg = await br.new_page(viewport={'width':960,'height':540})
            pg.on('console', lambda m: m.type=='error' and errors.append(m.text[:500])); pg.on('pageerror', lambda e: errors.append(str(e)))
            await pg.add_init_script("localStorage.setItem('sf_q','low')")
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function('window.__sf && window.__sf.profile', timeout=90000)
            await pg.click('#play', timeout=60000)
            atk = subprocess.Popen(['node','test/attack.js',PORT])
            n = 0; hit = False; t0 = time.time()
            while time.time() - t0 < 120:
                st = await pg.evaluate('({m:__sf.mode, hp:__sf.me&&__sf.me.hp, c:__sf.pos})')
                if st['m'] == 'dead': break
                if st['hp'] is not None and st['hp'] < 75 and n < 2:
                    await pg.screenshot(path=f'{OUT}/6-damage{n}.png', timeout=60000); n += 1; await pg.wait_for_timeout(1500)
                await pg.wait_for_timeout(300)
            await pg.wait_for_timeout(500); await pg.screenshot(path=f'{OUT}/7-dead.png', timeout=60000)
            print('end mode', await pg.evaluate('__sf.mode'), 'shots', n)
            await pg.wait_for_timeout(5000); await pg.click('#again', timeout=60000); await pg.wait_for_timeout(2000)
            print('after respawn', await pg.evaluate('__sf.mode'), await pg.evaluate('__sf.me && __sf.me.hp'))
            await br.close()
    finally:
        atk and atk.kill(); srv.kill(); print('ERRORS', errors)
asyncio.run(main())
