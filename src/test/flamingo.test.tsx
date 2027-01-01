import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Cast } from '@/games/flamingo/Dossier';
import { draftShelf, replyKey, savedReply, type Draft } from '@/games/flamingo/drafts';
import { latestBeat, spotlight } from '@/games/flamingo/spotlight';
import { chapterReady, highlights, milestone, type Reel } from '@/games/flamingo/reel';
import { addSpeech, requestEdit } from '@/games/flamingo/writing';
import { refineNarration } from '@/games/flamingo/narration';
import { requestLine } from '@/games/flamingo/npc';
import { Scene } from '@/games/flamingo/Scene';
import { availableShots, freshReveal, turnShot, visible } from '@/games/flamingo/shots';
import { cutsEnabled } from '@/games/flamingo/playback';
import { bookmark, remember } from '@/games/flamingo/bookmark';
import { seatAvailable, turnText, type Table } from '@/games/flamingo/table';

const invoke = vi.hoisted(()=>vi.fn());
const rpc = vi.hoisted(()=>vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: {rpc,functions:{invoke}} }));

const club: Table = {
  id: 'table', revision: 5, admin: false, mine: null, reserved: null, common: null, aside: null,
  parts: [
    { id: 'taco', name: 'Taco', about: '' },
    { id: 'boilon', name: 'Boilón', about: '' },
    { id: 'klassic', name: 'StayKlassic', about: '' },
  ], cards: [], reveals: [], chapters: [],
  seats: { klassic: 'Reed', taco: 'Morgan', boilon: 'Casey', gm: 'Sam' },
  scene: { place: 'Booth', opening: 'Take a seat.', question: 'What now?', focus: 'taco', cast: ['taco'] },
  through: 0, messages: [], earlier: false,
};

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it('requires a new saved reveal at the same table, scene and seat to cue playback',()=>{
  const note={seq:6,at:'',speaker:'Boilón',part:'boilon',kind:'character_action',card:'ring',body:'A cassette.'} as const;
  const after:Table={...club,revision:6,reveals:['ring'],messages:[note]};
  expect(freshReveal(club,after)).toBe('palm');
  expect(freshReveal(undefined,after)).toBeUndefined();
  expect(freshReveal(after,after)).toBeUndefined();
  for(const change of [{id:'other'},{revision:3},{reveals:['ring']},{mine:'gm' as const},{scene:{...club.scene,seq:1}}]){
    expect(freshReveal({...club,...change},after)).toBeUndefined();
  }
  for(const change of [{part:'taco' as const},{kind:'ooc' as const},{kind:'gm_narration' as const},{card:undefined},{seq:4}]){
    expect(freshReveal(club,{...after,messages:[{...note,...change}]})).toBeUndefined();
  }
  expect(cutsEnabled()).toBe(true);
  localStorage.setItem('dh:fp:cuts','off');
  expect(cutsEnabled()).toBe(false);
});

it('keeps unshown photographs out of narration and chapters even on the owner’s screen',()=>{
  const owner:Table={...club,mine:'boilon',scene:{...club.scene,cast:['boilon']}};
  expect(visible(owner,'polaroid')).toBe(true);
  expect(visible({...owner,scene:club.scene},'polaroid')).toBe(false);
  expect(visible({...owner,mine:'gm'},'tank')).toBe(false);
  for(const chapter of [true,false]){
    const available=availableShots(owner,chapter);
    for(const k of ['palm','polaroid','tank'])expect(available).not.toContain(k);
    expect(availableShots({...owner,reveals:['ring','tank']},chapter)).toEqual(expect.arrayContaining(['palm','tank']));
  }
  expect(availableShots(owner)).not.toContain('taco');
  expect(availableShots(owner,true)).toContain('taco');
});

it('distinguishes an approved shot, a voice on tape, a player line and a mention',()=>{
  const beat={seq:6,at:'',speaker:'Tony Madone',part:'gm',kind:'npc_dialogue',body:'Show me the ring.'} as const;
  expect(turnShot(beat,club)).toBe('tony');
  expect(turnShot({...beat,speakerId:'donnie'},club)).toBe('insurance');
  expect(turnShot({...beat,speakerId:'catalina'},club)).toBe('room');
  expect(turnShot({...beat,shot:'palm'},club)).toBe('room');
  expect(turnShot({...beat,shot:'palm'},{...club,reveals:['ring']})).toBe('palm');
  expect(turnShot({...beat,part:'taco',kind:'player',place:'The Gilded Horn'},club)).toBe('taco');
  expect(turnShot({...beat,kind:'ooc',shot:'ring'},club)).toBe('room');
});

it('keeps reading positions separate and drops invalid chapter references', () => {
  remember('club-a:one', 8);
  remember('club-a:two', 4);
  expect(bookmark('club-a:one', 8)).toBe(8);
  expect(bookmark('club-a:two', 8)).toBe(4);
  expect(bookmark('club-b:one', 8)).toBe(0);
  expect(bookmark('club-a:one', 7)).toBe(0);
  remember('club-a:one', 1.5);
  expect(bookmark('club-a:one', 8)).toBe(0);
});

it('only offers a former player their own seat when it is open', () => {
  const former = { ...club, reserved: 'taco' as const };
  expect(seatAvailable({ ...former, seats: { taco: 'Morgan' } })).toBe(false);
  expect(seatAvailable({ ...former, seats: { klassic: 'Reed' } })).toBe(true);
  expect(seatAvailable({ ...club, mine: 'gm', seats: { gm: 'Sam' } })).toBe(false);
});

it('keeps a full table open to spectators without advertising a free seat', () => {
  const go = vi.fn();
  render(<Scene table={club} club="a" go={go} open={vi.fn()} read={vi.fn()} />);
  expect(screen.queryByText('Take a part')).toBeNull();
  fireEvent.click(screen.getByText('View cast'));
  expect(go).toHaveBeenCalledWith('cast');
});

it('offers only table talk offstage and shows the spotlight onstage', () => {
  const props = { club: 'a', go: vi.fn(), open: vi.fn(), read: vi.fn() };
  const ui = render(<Scene table={{ ...club, mine: 'boilon' }} {...props} />);
  expect(screen.getByText('Table talk')).toBeVisible();
  ui.rerender(<Scene table={{ ...club, mine: 'taco' }} {...props} />);
  expect(spotlight({ ...club, mine: 'taco' }).heading).toBe('Your turn');
  fireEvent.click(screen.getByText('Reply as Taco'));
  expect(props.open).toHaveBeenCalledWith({ kind: 'reply' });
});

it('offers the director a chapter only after a fresh story turn', () => {
  const props = { club: 'a', go: vi.fn(), open: vi.fn(), read: vi.fn() };
  const turn = { seq: 5, at: '2026-01-01T00:00:00Z', part: 'taco' as const, speaker: 'Taco', body: 'Coffee?' };
  const table: Table = { ...club, mine: 'gm', messages: [{ ...turn, kind: 'ooc' }] };
  const ui = render(<Scene table={table} {...props} />);
  expect(screen.queryByText(/Write chapter/)).toBeNull();
  const played: Table = { ...table, messages: [{ ...turn, kind: 'player' }] };
  ui.rerender(<Scene table={played} {...props} />);
  expect(screen.getByText(/Write chapter/)).toBeVisible();
  ui.rerender(<Scene table={{ ...played, through: 5 }} {...props} />);
  expect(screen.queryByText(/Write chapter/)).toBeNull();
});

it('shows a profile for an occupied part and offers a claim only for a free part', () => {
  const props = { open: vi.fn(), play: vi.fn() };
  const ui = render(<Cast table={club} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'About Taco' }));
  expect(props.open).toHaveBeenCalledWith({ kind: 'profile', id: 'taco' });
  ui.rerender(<Cast table={{ ...club, seats: {} }} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Choose Taco' }));
  expect(props.open).toHaveBeenLastCalledWith({ kind: 'claim', id: 'taco' });
});

it.each([
  ['The Gilded Horn', 'horn'],
  ['Sunrise Drive-In', 'drive'],
  ['A street outside the studio', 'city'],
])('uses the right backdrop for %s while preserving the place name', (place, art) => {
  const table = { ...club, scene: { ...club.scene, place } };
  render(<Scene table={table} club="a" go={vi.fn()} open={vi.fn()} read={vi.fn()} />);
  expect(screen.getByRole('heading', { name: place }).closest('[data-location]')).toHaveAttribute('data-location', art);
});

it('identifies the member with the next turn and keeps other characters free to chime in', () => {
  const scene: Table['scene'] = { ...club.scene, cast:['taco','boilon'] };
  const waiting = spotlight({ ...club, mine:'boilon', scene });
  expect(waiting).toMatchObject({ heading:'Up next', who:'Taco · Morgan', invited:false, action:'Chime in as Boilón' });
  expect(spotlight({ ...club, mine:'gm', scene:{ ...scene, focus:'gm' } })).toMatchObject({
    heading:'Your turn', who:'Game master', action:'Answer the table', invited:true,
  });
  expect(spotlight({ ...club, mine:'taco', scene:{ ...scene, focus:'gm' } }).who).toBe('Game master · Sam');
});

it('opens the floor to players in the scene only and tells the director about empty seats', () => {
  const open: Table = { ...club, scene:{ ...club.scene, focus:'all' } };
  expect(spotlight({ ...open, mine:'taco' })).toMatchObject({ invited:true, heading:'Open floor' });
  for (const mine of ['boilon','gm',null] as const) expect(spotlight({ ...open, mine }).invited).toBe(false);
  expect(spotlight({ ...club, seats:{ gm:'Sam' }, mine:'gm' })).toMatchObject({
    heading:'Open seat', who:'Taco', hint:expect.stringMatching(/Pass the spotlight/),
  });
  const missingGM: Table = { ...club, seats:{ taco:'Morgan' }, scene:{ ...club.scene, focus:'gm' } };
  expect(spotlight(missingGM).action).toBe('Take a part');
  expect(spotlight({ ...missingGM, mine:'taco' }).hint).toMatch(/game master/i);
});

it('keeps the reference on the current scene and skips table talk and receipts', () => {
  const turn = { seq:4, at:'2026-01-01T00:00:00Z', part:'taco' as const, speaker:'Taco', body:'Coffee?' };
  const table: Table = { ...club, messages:[
    { ...turn, kind:'player' }, { ...turn, seq:5, kind:'ooc' }, { ...turn, seq:6, kind:'chapter_transition' },
  ] };
  expect(latestBeat(table)?.seq).toBe(4);
  expect(latestBeat({ ...table, scene:{ ...club.scene, seq:7 } })).toBeUndefined();
});

const draft: Draft = {
  revision:3, mode:'act', body:'Pour the coffee.', title:'', question:'', place:'',
  cast:['taco'], focus:'all', speaker:'tony', cursor:4,
};

it('recovers only the same member, club, table, seat and editor in the tab and clears after send', () => {
  const tab = () => draftShelf('a','me','trip','taco');
  tab().save('reply',draft);
  expect(tab().read('reply')).toEqual(draft);
  expect(tab().read('scene')).toBeUndefined();
  expect(localStorage.length).toBe(0);
  for (const other of [
    draftShelf('b','me','trip','taco'), draftShelf('a','other','trip','taco'),
    draftShelf('a','me','dinner','taco'), draftShelf('a','me','trip','gm'),
    draftShelf('a','me','trip',null),
  ]) expect(other.read('reply')).toBeUndefined();
  tab().save('reply');
  expect(tab().read('reply')).toBeUndefined();
});

it('ignores corrupt saved text and keeps drafts in memory when storage fails', () => {
  const tab = () => draftShelf('a','me','trip','gm');
  tab().save('reply',draft);
  sessionStorage.setItem(sessionStorage.key(0)!, '{"mode": "unknown"}');
  expect(tab().read('reply')).toBeUndefined();
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{ throw Error('unavailable'); });
  const current = tab();
  current.save('reply',draft);
  expect(current.read('reply')).toEqual(draft);
  current.clear();
  expect(current.read('reply')).toBeUndefined();
});

it('keeps other drafts and their cursors across reload and clears all modes on seat loss',()=>{
  const tab=()=>draftShelf('club','one','scene','gm');
  const privateText={...draft,mode:'narrate' as const,body:'Leave this for another scene.'};
  const tony={...draft,mode:'npc' as const,body:'How long?'};
  const talk={...draft,mode:'ooc' as const,body:'Back in five.'};
  expect(new Set([replyKey('narrate','tony'),replyKey('ooc','tony'),replyKey('npc','tony'),replyKey('npc','darla')]).size).toBe(4);
  expect(replyKey('say','')).toBe(replyKey('act',''));
  tab().save('reply',savedReply(talk,[tony,privateText]));
  const reloaded=tab().read('reply')!;
  expect(reloaded.body).toBe('Back in five.');
  tab().save('reply',savedReply(undefined,reloaded.other!));
  expect(tab().read('reply')).toEqual({...tony,other:[privateText]});
  expect(savedReply({...tony,body:''},[privateText])).toEqual(privateText);
  tab().clear();
  expect(tab().read('reply')).toBeUndefined();
  expect(sessionStorage.length).toBe(0);
});

it('formats dialogue once and leaves stage directions and internal quotes alone',()=>{
  for (const kind of ['npc_dialogue','player'] as const) {
    for (const body of ['“Stop.”','"Stop."','«Stop.»','‘Stop.’']) expect(turnText({body,kind})).toBe(body);
    expect(turnText({kind,body:'He said “stop.”'})).toBe('“He said “stop.””');
    expect(turnText({kind,body:'Stop.'})).toBe('“Stop.”');
  }
  expect(turnText({kind:'gm_narration',body:'The lights dim.'})).toBe('The lights dim.');
});

const page:Reel = {
  earlier:false, later:false, seen:1, unread:5, talk:4,
  turns:Array.from({length:6},(_,idx)=>({seq:idx+1,at:'2026-01-01',kind:'player',part:'taco',
    speaker:'Taco',body:'Line '+idx,...(idx===1?{card:'ring'}:{})})),
};

it('builds a short recap with the reveal and the exchange leading to the next turn',()=>{
  expect(highlights(page).map(x=>x.seq)).toEqual([2,5,6]);
  expect(highlights({...page,seen:5,unread:1}).map(x=>x.seq)).toEqual([6]);
  expect(highlights({...page,seen:null,unread:0})).toHaveLength(3);
  expect(highlights({...page,turns:[],unread:0})).toEqual([]);
  expect(page.turns).toHaveLength(6);
  expect(milestone({...club,chapters:[{number:9,title:'Missed calls'}]})).toBe('After chapter 9 · Missed calls');
});

const person={id:'host',name:'The Host',kind:'Person',text:'A host',stage:'seen',note:'GM secret'} as const;
const director:Table={...club, mine:'gm',common:'Private notes',cards:[person]};
it('checks earlier pages for actual story contributions after a run of chat, scenes and cues',async()=>{
  const table={...director,earlier:true,revision:88,through:40};
  const frame={p_club:'club',p_campaign:'table',p_revision:88};
  const scene={...page.turns[0],seq:60,kind:'scene_card' as const};
  const head={...page,earlier:true,turns:[scene]};
  rpc.mockClear();
  expect(await chapterReady(table,{...head,earlier:false},frame)).toBe(false);
  expect(await chapterReady({...table,mine:'taco'},head,frame)).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({data:{...page,turns:[{...page.turns[0],seq:45}]}});
  expect(await chapterReady(table,head,frame)).toBe(true);
  expect(rpc).toHaveBeenCalledWith('fp_reel',{...frame,p_before:60});
  rpc.mockResolvedValueOnce({data:{...page,turns:[{...page.turns[0],seq:39}]}});
  expect(await chapterReady(table,head,frame)).toBe(false);
  const beat={...page.turns[0],seq:49};
  expect(latestBeat({...table,story:{recent:[beat],canPublish:true}})).toBe(beat);
  expect(latestBeat({...table,scene:{...club.scene,seq:50},story:{recent:[beat],canPublish:true}})).toBeUndefined();
});
it('keeps AI optional and denies non-directors, unpublished cards and non-person cards before invoking',async()=>{
  const signal=new AbortController().signal;
  invoke.mockClear();
  for(const t of [club,{...director,mine:'taco' as const},{...director,id:null}])
    await expect(requestLine(t,person,signal)).rejects.toThrow();
  await expect(requestLine(director,{...person,stage:'hold'},signal)).rejects.toThrow();
  await expect(requestLine(director,{...person,kind:'Item'},signal)).rejects.toThrow();
  expect(invoke).not.toHaveBeenCalled();
});

it('only requests a public speaker ID, then accepts one matching line without any model actions',async()=>{
  const signal=new AbortController().signal;
  const reply={revision:5,speaker:'host',draft:'Hello.',anchor:'Take a seat.',stateUpdates:[{kind:'publish'}]};
  invoke.mockClear().mockResolvedValueOnce({data:reply});
  expect(await requestLine(director,person,signal)).toEqual({line:'Hello.',anchor:'Take a seat.'});
  expect(invoke).toHaveBeenCalledExactlyOnceWith('narrative-ai',{
    body:{campaign_id:'table',tool:'npc_response',flamingo:{revision:5,speaker:'host'}},signal,
  });
  for(const invalid of [{speaker:'other'},{revision:6},{draft:null},{draft:' '},{draft:'a'.repeat(801)}]){
    invoke.mockResolvedValueOnce({data:{...reply,...invalid}});
    await expect(requestLine(director,person,signal)).rejects.toThrow();
  }
});

it('inserts final phrases at the caret without swallowing punctuation or clipping at the limit',()=>{
  const one=addSpeech('Wait, here.',6,6,'over',40)!;
  expect(one).toEqual({body:'Wait, over here.',cursor:10});
  expect(addSpeech(one.body,one.cursor,one.cursor,'there',40)?.body).toBe('Wait, over there here.');
  expect(addSpeech('Take it!',5,7,'that',40)?.body).toBe('Take that!');
  expect(addSpeech('A',1,1,'whole phrase',4)).toBeNull();
});

it('checks only the active draft and falls back safely for stale, missing and mismatched responses',async()=>{
  const signal=new AbortController().signal;
  const edit=()=>requestEdit('campaign',5,'act','i wait',signal);
  invoke.mockClear().mockResolvedValueOnce({data:{draft:'I wait.',mode:'act',revision:5,actions:['move']}});
  expect(await edit()).toEqual({cleaned:'I wait.'});
  expect(invoke).toHaveBeenCalledExactlyOnceWith('narrative-ai',{
    body:{campaign_id:'campaign',tool:'fp_polish',flamingo:{revision:5,mode:'act'},draft:'i wait'},signal,
  });
  invoke.mockResolvedValueOnce({error:{context:{status:409}}});
  expect(await edit()).toEqual({changed:true});
  for(const invalid of [{mode:'say'},{revision:6},{draft:' '},{draft:'x'.repeat(2501)}]) {
    invoke.mockResolvedValueOnce({data:{draft:'I wait.',mode:'act',revision:5,...invalid}});
    expect(await edit()).toHaveProperty('failure');
  }
  invoke.mockRejectedValueOnce(new Error('network'));
  expect(await edit()).toHaveProperty('failure');
});

it('sends only the GM direction, handoff and revision, and always returns a preview', async () => {
  const signal = new AbortController().signal;
  const director: Table = {...club, mine:'gm', aside:'Private brief', common:'Held direction'};
  const draft = 'The phone rings.';
  const check = () => refineNarration(director,'taco',draft,signal);
  invoke.mockClear();
  expect(await refineNarration({...club,mine:'taco'},'all',draft,signal)).toHaveProperty('failure');
  expect(await refineNarration(director,'boilon',draft,signal)).toHaveProperty('failure');
  expect(invoke).not.toHaveBeenCalled();
  const review = {intent:'Leave the phone unanswered.',draft,clarify:'',corrections:[],issues:[],
    evidence:[{label:'Booth',text:'Take a seat.'}],limited:false};
  const response = {review,revision:5,mode:'narrate',focus:'taco'};
  invoke.mockResolvedValueOnce({data:response});
  expect(await check()).toEqual({review});
  expect(invoke).toHaveBeenCalledExactlyOnceWith('narrative-ai',{
    body:{campaign_id:'table',tool:'fp_narrate',draft,flamingo:{revision:5,mode:'narrate',focus:'taco'}},signal,
  });
  const clarification = {...review,clarify:'Which phone rings?',draft:''};
  invoke.mockResolvedValueOnce({data:{...response,review:clarification}});
  expect(await check()).toEqual({review:clarification});
  for(const difference of [{revision:6},{focus:'all'},{mode:'say'},{review:{...review,evidence:[]}},
    {review:{...review,clarify:'Which phone rings?'}},{review:{...review,draft:''}}]){
    invoke.mockResolvedValueOnce({data:{...response,...difference}});
    expect(await check()).toHaveProperty('failure');
  }
  invoke.mockResolvedValueOnce({error:{context:{status:409}}});
  expect(await check()).toEqual({changed:true});
  invoke.mockRejectedValueOnce(new Error('network'));
  expect(await check()).toHaveProperty('failure');
});
