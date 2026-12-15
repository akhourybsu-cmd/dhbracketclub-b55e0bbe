import { randomUUID } from 'node:crypto';

export async function runNightBrowser({setup,go,found,tab,intro,rpc,command,reloadCompany,settle,checked,fit,shot,expect}) {
  const {context,page}=await setup(390,844,'dark','no-preference',{isMobile:true});
  const button = name => page.getByRole('button',{name,exact:typeof name==='string'}).first();
  const tap = async name => { await button(name).tap(); await settle(page); };
  const close = async () => {await page.keyboard.press('Escape'); await settle(page);};
  const read = () => rpc(page,'dc_get');
  const mark = async label => { await shot(page,'night-'+label); await fit(page,'night-'+label); };
  const write = async (action,args) => rpc(page,action,{...args,p_request_id:randomUUID()});
  const finish = async () => {
    const current = await read();
    for (const job of current.expeditions.filter(j=>j.status==='active')) {
      await command(page,'advance_job',{job_id:job.id,seconds:Math.ceil((Date.parse(job.completes_at)-Date.parse(job.started_at))/1000)+1});
    }
    return read();
  };
  const company = await found(page,{run:'night'});
  checked('night-board-after-induction-only',!!company.management && !company.management.unlocked);
  await intro(page);
  const opening = await finish();
  const stored = await write('dc_collect',{p_job_id:opening.expeditions.find(j=>j.status==='ready').id});
  checked('night-all-three-induction',stored.company.cash===173 && stored.company.warehouse_used===22);
  await reloadCompany(page);
  await tap('Open shift board'); await mark('investments'); await close();
  const office = await write('dc_upgrade',{p_building_key:'mine_office',p_expected_revision:stored.revision});
  checked('night-paid-office',office.company.crew_slots===2 && office.company.cash===83);
  await reloadCompany(page);
  await tap('Open shift board'); await tap('Split crew'); await mark('split');
  await tap('Review split'); await mark('estimate'); await tap('Send 2 crews');
  const dispatched = await read();
  checked('night-two-real-crews',dispatched.company.cash===78 && dispatched.expeditions.filter(j=>j.status==='active').length===2 &&
    dispatched.workers.find(w=>w.name.startsWith('Tessa')).assigned_job_id===null);
  await close(); await reloadCompany(page); await settle(page);
  for (const [width,height] of [[320,568],[390,844],[844,390],[1440,900]]) {
    await page.emulateMedia({reducedMotion:width===320?'reduce':'no-preference'});
    await page.setViewportSize({width,height});
    await settle(page); await mark('camp-'+width);
    await tap(/Follow crew 2 ·/);
    await expect(button(/Follow crew 2 ·/)).toHaveAttribute('aria-pressed','true');
    if (width===1440) await expect(page.locator('.dcn-desk .dcl-operation-card')).toHaveAttribute('data-dc-crew-number','2');
    await mark('mine-'+width);
    const mine=await page.locator('.dc-mine-renderer canvas').first().boundingBox();
    checked('night-mine-usable-'+width, !!mine && (width===320 ? mine.height>=260 : width===390 ? mine.height>=500 : mine.width>=width*.55),mine);
    await button(/Follow crew 1 ·/).focus(); await page.keyboard.press('Enter'); await settle(page);
    await expect(button(/Follow crew 1 ·/)).toHaveAttribute('aria-pressed','true');
    await tab(page,'Surface');
  }
  await page.setViewportSize({width:390,height:844});
  await finish(); await reloadCompany(page);
  await tap('Open shift board'); await tap(/Loading dock/); await tap('Review storage'); await mark('dock');
  await tap('Store 30 now');
  const moved = await read();
  checked('night-two-returns',moved.company.warehouse_used===52 && moved.company.cash===78);
  await close(); await close();
  let sold=moved;
  for (const key of ['copper_ore','tin_ore']) {
    sold=await write('dc_sell',{p_resource_key:key,p_quantity:sold.resources[key],p_expected_revision:sold.revision});
  }
  checked('night-fund-ruth-from-first-split',sold.company.cash===342 && sold.company.warehouse_used===22);
  const member=moved.workers.find(w=>w.name.startsWith('Mara'));
  await reloadCompany(page);
  await context.setOffline(true);
  await expect(page.getByText('Saved camp · read-only until reconnected')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('Saved camp · read-only until reconnected')).toHaveCount(0);
  checked('night-disconnection-recovers',(await read()).company.cash===342);
  await tap('Open shift board'); await tap(/^Teams/); await tap('New crew');
  await page.getByLabel('Crew name').fill('West Drift');
  await tap('lamp badge'); await tap(/^Mara/); await mark('crew'); await tap('Save crew');
  await expect(button('Plan shift for West Drift')).toBeVisible();
  const team=await read();
  checked('night-saved-team',team.management.teams[0].worker_ids[0]===member.id);
  checked('night-hire-gates',team.management.manager_requirements.length===0);
  await close(); await tap(/Ruth Calder/); await mark('ruth');
  await tap('Hire Ruth Calder'); await tap('Hire · 240 cr');
  checked('night-one-real-hire',(await read()).company.cash===102);
  await tap('New order'); await tap(/West Drift/); await tap('Choose seams'); await mark('seams');
  for (const name of [/^Iron ore ·/,/^Clay ·/,/^Quartz ·/]) await tap(name);
  await tap('Set limits'); await mark('limits');
  await tap('Review order'); await mark('review'); await tap('Sign and dispatch');
  await expect(button('Stop order')).toBeVisible();
  const signed=await read();
  checked('night-order-committed',signed.company.cash===99 && signed.management.order.status==='working');
  await mark('working');
  await tap('Stop order'); await mark('stop'); await tap('Cancel');
  checked('night-stop-review-keeps-paid-work',(await read()).management.order.status==='working');
  const url=new URL(page.url());
  await page.goto('about:blank');
  const advance=await context.request.post(url.origin+'/__deep_claim_qa',{
    headers:{'x-deep-claim-qa':url.searchParams.get('token')},
    data:{run:'night',user:url.searchParams.get('user'),operation:'command',command:'night_morning'},
  });
  checked('night-clock-while-closed',advance.ok() && (await advance.json()).data);
  let missingAtlas=false;
  await page.route('**/deep-claim/atlas-v3.png*', route=>{
    missingAtlas=true;
    return route.fulfill({contentType:'image/png',body:'broken image'});
  });
  await go(page,{run:'night',theme:'light'}); await settle(page);
  const next=await read();
  checked('night-managed-while-away',next.management.order.status==='complete' && next.management.order.spent===13 &&
    next.company.cash===89 && next.workers.find(w=>w.id===member.id).energy===1 && next.company.warehouse_used===61,
    {cash:next.company.cash,stored:next.company.warehouse_used,status:next.management.order.status});
  await expect(button('Close recap')).toBeVisible(); await mark('recap'); await tap('Close recap');
  const acknowledged=await read();
  checked('night-recap-acknowledged',acknowledged.management.cursor===next.management.events[0].seq);
  await reloadCompany(page); await tap('Open shift board'); await expect(button('Close recap')).toHaveCount(0);
  await tap(/Haul routes/); await mark('routes'); await close();
  await tap(/Journal/); await mark('journal'); await close();
  await tap(/The Yard/); await mark('yard');
  await close(); await close();
  await expect(button('Open shift board')).toBeVisible();
  checked('night-failed-atlas-still-playable',missingAtlas);
  await page.addStyleTag({content:'html{font-size:125% !important}'});
  await tap('Open shift board'); await mark('large-text');
  await context.close();
}
