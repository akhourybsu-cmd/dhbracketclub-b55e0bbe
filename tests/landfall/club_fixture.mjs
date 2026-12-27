// Local-only test fixture. No DH or Supabase credentials or network calls.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { act, fresh, day, plot, settle } from '../../supabase/functions/landfall/engine.mjs';
import { rival } from './rival.mjs';
import { handle } from '../../supabase/functions/landfall/handler.mjs';
import { db, club, a, b, allowed, sync } from './fixture_db.mjs';
const repo = fileURLToPath(new URL('../../', import.meta.url));
const result = await esbuild.build({
  stdin: {
    contents: `
 import React from 'react'
 import {createRoot} from 'react-dom/client'
 import {MemoryRouter, Routes, Route} from 'react-router-dom'
 import Page from './src/pages/LandfallPage'
 createRoot(document.getElementById('app')).render(<MemoryRouter>
   <Routes>
     <Route path="/" element={<Page/>}/>
     <Route path="/dh-games" element={<h1>Games library</h1>}/>
   </Routes>
 </MemoryRouter>)
 `,
    loader: 'tsx',
    resolveDir: repo,
  },
  absWorkingDir: repo,
  loader: { '.html': 'text', '.svg': 'text' },
  bundle: true,
  write: false,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'fixtures',
      setup(build) {
        // Match the two raw imports used by the Vite page.
        build.onResolve({ filter: /landfall\/cover\.svg\?raw$/ }, () => ({
          path: fileURLToPath(new URL('../../public/landfall/cover.svg', import.meta.url)),
        }));
        build.onResolve({ filter: /landfall\/index\.html\?raw$/ }, () => ({
          path: fileURLToPath(new URL('../../src/games/landfall/index.html', import.meta.url)),
        }));
        build.onResolve({ filter: /^@\/(contexts|hooks|integrations)\// }, () => ({
          path: 'fixture',
          namespace: 'test',
        }));
        build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          contents: `
 const user={id:location.pathname==='/one'?'${a}':'${b}'}
 export const useAuth=()=>({user}),useClub=()=>({club:{id:'${club}',name:'DH staging'},isAppAdmin:true})
 export const useClubAssets=()=>({isVisible:slug=>slug==='landfall',isInstalled:slug=>slug==='landfall'})
 export const supabase={
 rpc: (name,args) => {
   if (name!=='landfall_access_v1'||args.p_club!==useClub().club.id) throw Error('bad access request')
   return Promise.resolve({data:true,error:null})
 },
 channel:()=>({on(_,opts,fn){
 if(opts.table!=='landfall_signals'||opts.filter!=='club_id=eq.'+useClub().club.id)throw Error('bad subscription')
 return {subscribe(status){
 const source=new EventSource('/signals')
 source.onopen=()=>status('SUBSCRIBED')
 source.onmessage=e=>fn({new:JSON.parse(e.data)})
 source.onerror=()=>status('CHANNEL_ERROR')
 window.drop=()=>{source.close();status('CHANNEL_ERROR')}
 return source
 }}
 }}),removeChannel:c=>c.close(),auth:{getSession:async()=>({data:{session:{user}}})},functions:{invoke:async(_,opts)=>({data:await (await fetch(location.pathname+'/order',{method:'POST',body:JSON.stringify(opts.body)})).json()})}}
 `,
        }));
      },
    },
  ],
});
let queue = Promise.resolve(),
  published = 0;
// Shifts advance the fixture's server clock. Never re-seed the market by
// shifting the saved start timestamp when resuming the same company.
const start = Date.UTC(2026, 0, 6);
let offset = start - Date.now();
const clock = () => Date.now() + offset;
const clients = new Set();
const server = createServer(async (request, response) => {
  try {
    const path = request.url;
    // Only this loopback test server can seed simulated seasons. The production
    // client has no mode switch, operator, local save or time controls.
    if (request.method === 'POST' && path === '/scene') {
      let body = '';
      for await (const chunk of request) body += chunk;
      const { days = 0, companies = 2, sold = false, resume = false, mandate = null } = JSON.parse(body);
      const state = resume
        ? (await db.query('select state from landfall_worlds')).rows[0].state
        : fresh(start, mandate === null ? 2 : 1);
      if (!resume) {
        act(state, a, { k: 'join' }, 'Amber');
        act(state, b, { k: 'join' }, 'Brook');
        // Simulate an already signed obligation in a pre-merge save. It
        // must survive the same conversion run by real server requests.
        if (mandate !== null) act(state, a, { k: 'mandate', i: state.p[a].home, n: mandate });
        if (sold) {
          const i = state.p[a].home;
          act(state, a, { k: 'buy', i: i + 1, price: plot(i + 1).price });
          act(state, a, { k: 'sell', i });
        }
      }
      for (let i = Object.keys(state.p).length; i < companies; i++) act(state, crypto.randomUUID(), { k: 'join' }, 'Builder ' + i);
      while (state.d < Math.min(days, 90)) {
        for (const id of resume ? [b] : [a, b]) rival(state, id, state.p[a].home);
        settle(state, state.start + (state.d + 1) * day);
      }
      offset = state.start + state.d * day - Date.now();
      const row = await db.query(
        'insert into landfall_worlds(club_id,rev,state) values ($1,1,$2::jsonb) on conflict (club_id) do update set rev=landfall_worlds.rev+1,state=excluded.state returning rev::int',
        [club, JSON.stringify(state)],
      );
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(row.rows[0]));
    } else if (path === '/signals') {
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      response.write(': ready\n\n');
      clients.add(response);
      response.on('close', () => clients.delete(response));
    } else if (path === '/landfall/cover.svg' || path === '/landfall/crest.svg') {
      response.setHeader('Content-Type', 'image/svg+xml');
      response.end(readFileSync(repo + 'public' + path));
    } else if (path === '/one' || path === '/two') {
      response.setHeader('Content-Type', 'text/html');
      response.end(
        '<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}main{display:flex;flex-direction:column;height:100dvh}iframe{flex:1;border:0;min-height:0;width:100%}</style><div id="app"></div><script src="/fixture.js"></script>',
      );
    } else if (path === '/fixture.js') {
      response.setHeader('Content-Type', 'text/javascript');
      response.end(result.outputFiles[0].contents);
    } else if (path === '/one/order' || path === '/two/order') {
      let body = '';
      for await (const part of request) body += part;
      const member = path === '/one/order' ? a : b;
      const call = async () => {
        const value = await handle(
          JSON.parse(body),
          { id: member },
          {
            allowed: (club) => allowed(club, member),
            sync,
            displayName: async () => (member === a ? 'Amber' : 'Brook'),
          },
          clock,
        );
        const signal = (await db.query('select * from landfall_signals')).rows[0];
        if (signal && signal.rev > published) {
          published = signal.rev;
          for (const client of clients) client.write('data: ' + JSON.stringify(signal) + '\n\n');
        }
        return value;
      };
      const reply = queue.then(call);
      queue = reply.catch(() => {});
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(await reply));
    } else {
      response.statusCode = 404;
      response.end();
    }
  } catch (e) {
    console.error(e);
    response.statusCode = 500;
    response.end();
  }
});
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
process.on('SIGTERM', async () => {
  server.close();
  await db.close();
  process.exit(0);
});
