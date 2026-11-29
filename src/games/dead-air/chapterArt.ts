import type { ChapterState } from './chapterOne';

type Picture = CanvasRenderingContext2D;
type Point = readonly [number, number];

const ink = '#192530';
const paper = '#efdec1';
const brass = '#deb080';
const cream = '#ffe2a6';
const rust = '#bd715c';

function box(g: Picture, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function shape(g: Picture, points: ReadonlyArray<Point>, color: string) {
  g.beginPath();
  points.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

// Pixel stair-steps stay sharp when the handheld scales the native picture.
function wire(g: Picture, x: number, y: number, endX: number, endY: number, color: string) {
  const dx = Math.abs(endX - x), dy = Math.abs(endY - y);
  const sx = x < endX ? 1 : -1, sy = y < endY ? 1 : -1;
  let error = dx - dy;
  g.fillStyle = color;
  for (;;) {
    g.fillRect(x, y, 1, 1);
    if (x === endX && y === endY) break;
    const twice = error * 2;
    if (twice > -dy) { error -= dy; x += sx; }
    if (twice < dx) { error += dx; y += sy; }
  }
}

function lettering(g: Picture, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left') {
  g.font = `bold ${size}px monospace`;
  g.textAlign = align;
  g.textBaseline = 'top';
  g.fillStyle = color;
  g.fillText(text, x, y);
}

function studio(g: Picture, tape: boolean) {
  const wall = tape ? '#57473f' : '#2b404a', seam = tape ? '#715a48' : '#3e5258';
  box(g, 0, 0, 320, 180, ink);
  box(g, 0, 18, 320, 118, wall);
  for (let x = 3; x < 320; x += 26) {
    box(g, x, 19, 2, 116, seam);
    box(g, x + 2, 19, 1, 116, ink);
    wire(g, x, 20, x + 11, 28, seam);
    wire(g, x + 11, 28, x + 24, 20, seam);
  }
  box(g, 0, 135, 320, 45, tape ? '#685448' : '#3d4e53');
  box(g, 0, 135, 320, 3, ink);
  for (let n = -2; n <= 8; n++) {
    const x = 25 + n * 45;
    wire(g, x, 138, x + n * 6 - 22, 179, tape ? '#50453d' : '#2d4049');
  }
  for (const y of [147, 161, 177]) box(g, 0, y, 320, 1, tape ? '#7d6751' : '#4a5c5e');
  box(g, 0, 17, 320, 2, seam);
  box(g, 0, 28, 320, 2, ink);
  // Stage lights hang from the same batten seen over Studio A.
  for (const x of [38, 153, 274]) {
    box(g, x - 1, 18, 2, 10, ink);
    box(g, x - 5, 25, 9, 6, ink);
    box(g, x - 3, 30, 7, 2, tape ? brass : '#809490');
  }
}

function setHarbor(g: Picture, x: number, y: number, tape: boolean) {
  box(g, x, y, 66, 62, tape ? '#8d9f98' : '#708688');
  box(g, x, y + 33, 66, 29, tape ? '#4f797c' : '#4b656e');
  shape(g, [[x,y+35],[x+12,y+29],[x+28,y+28],[x+46,y+21],[x+66,y+19],[x+66,y+37]], '#586971');
  // The skyline, white tower and stepped red roof read as a lighthouse at 1×.
  shape(g, [[x+49,y+36],[x+51,y+14],[x+56,y+14],[x+58,y+36]], paper);
  box(g, x+50,y+12,8,3,ink);
  box(g, x+51,y+8,6,4,brass);
  shape(g, [[x+48,y+8],[x+54,y+3],[x+60,y+8]],rust);
  box(g, x+53,y+23,2,3,ink);
  shape(g, [[x+10,y+38],[x+22,y+20],[x+22,y+38]],paper);
  wire(g,x+23,y+18,x+23,y+41,ink);
  shape(g, [[x+7,y+40],[x+31,y+40],[x+27,y+45],[x+12,y+44]],'#965f51');
  for (let row=0;row<3;row++) for (let j=0;j<4;j++) {
    box(g,x+3+j*15+(row%2)*4,y+47+row*5,6,1,tape?'#acb8a0':'#8da6a3');
  }
}

function setGarden(g: Picture, x: number, y: number, tape: boolean) {
  box(g,x,y,66,62,tape?'#beae85':'#929b8e');
  // Foliage wraps a brick arch, leaving a winding strip of path in the middle.
  shape(g,[[x,y+28],[x+15,y+19],[x+30,y+24],[x+49,y+17],[x+66,y+22],[x+66,y+62],[x,y+62]],tape?'#5b7460':'#5c746c');
  shape(g,[[x+37,y+32],[x+41,y+32],[x+39,y+41],[x+32,y+48],[x+49,y+62],[x+24,y+62],[x+23,y+48],[x+36,y+40]],tape?'#c3a17b':'#a89b86');
  const post=tape?'#b58472':'#a29182';
  box(g,x+18,y+17,5,33,post); box(g,x+46,y+17,5,32,post);
  box(g,x+21,y+12,27,6,post);box(g,x+26,y+9,17,4,post);
  for(const [dx,dy] of [[16,15],[22,11],[29,7],[37,8],[43,10],[48,14],[15,26],[47,23],[14,37],[50,32],[5,45],[55,47]]) {
    box(g,x+dx,y+dy,8,4,tape?'#45684e':'#50665c');
    box(g,x+dx+2,y+dy+1,3,2,tape?'#df997b':'#b1a297');
  }
  for (const dx of [2,8,14,53,59]) {
    box(g,x+dx,y+43,2,13,'#d8c6a5');
    box(g,x+dx-1,y+46,5,2,'#c9b596');
  }
}

function setKitchen(g: Picture, x: number, y: number, tape: boolean) {
  box(g,x,y,66,62,tape?'#aa8169':'#887d74');
  for(let j=0;j<8;j++)box(g,x+3+j*8,y+1,2,39,tape?'#bb9378':'#988a7e');
  box(g,x+8,y+5,24,27,'#524b4b');box(g,x+10,y+7,20,23,'#7f9e9d');
  box(g,x+20,y+7,2,23,paper);box(g,x+10,y+17,20,2,paper);
  shape(g,[[x+8,y+5],[x+18,y+5],[x+12,y+20],[x+8,y+22]],'#ded0ae');
  box(g,x+35,y+12,25,2,ink);
  for(const dx of [41,51]){box(g,x+dx,y+14,2,7,ink);box(g,x+dx-2,y+20,6,6,'#574e4a');}
  box(g,x,y+34,66,3,paper);box(g,x+3,y+37,60,23,tape?'#6e7c68':'#65746d');
  for(const dx of [5,23,42]){box(g,x+dx,y+40,16,15,'#52615a');box(g,x+dx+8,y+42,4,1,brass);}
  box(g,x+43,y+25,12,8,'#4c7487');box(g,x+45,y+22,8,3,'#a3bfc1');
  box(g,x+47,y+20,4,2,ink);box(g,x+40,y+24,4,3,'#577789');box(g,x+55,y+25,3,4,'#344d58');
}

const doors = [
  { name:'HARBOR', paint:setHarbor }, { name:'GARDEN', paint:setGarden }, { name:'KITCHEN', paint:setKitchen },
] as const;

function flat(g: Picture, x: number, index: number, selected: boolean, tape: boolean) {
  const y=46;
  // Cast shadows and the diagonal stage jacks separate painted scenery from the room.
  shape(g,[[x+5,139],[x+76,139],[x+85,144],[x-4,144]],'#314047');
  shape(g,[[x+70,y+3],[x+75,y+7],[x+75,129],[x+70,132]],'#554e46');
  wire(g,x+74,90,x+83,139,'#817866');
  box(g,x-1,y,71,87,ink);
  box(g,x,y+1,69,82,tape?'#bb9b79':'#8e9084');
  box(g,x+1,y+3,67,77,'#534f4c');
  doors[index].paint(g,x+2,y+4,tape);
  box(g,x+2,y+66,66,11,tape?'#6b5a4d':'#596360');
  box(g,x+3,y+67,64,1,'#ad9d83');
  if(index!==2) { box(g,x+61,y+51,4,3,ink); box(g,x+61,y+50,3,2,brass); }
  if(index===1 && !tape) box(g,x+68,y+20,1,50,cream);
  box(g,x+4,129,4,9,'#726d60');box(g,x+62,129,4,9,'#726d60');
  box(g,x+2,137,8,3,ink);box(g,x+60,137,8,3,ink);
  const plate = selected ? cream : '#b8b5a2';
  box(g,x+2,y-11,66,10,selected?'#504236':'#26353c');
  lettering(g,doors[index].name,x+35,y-11,8,plate,'center');
  if(selected) {
    for(const xx of [x-3,x+70])box(g,xx,y-1,2,11,plate);
    box(g,x-3,y-1,9,2,plate);box(g,x+63,y-1,9,2,plate);
    shape(g,[[x+30,153],[x+35,147],[x+40,153]],cream);
    box(g,x+31,154,8,1,'#715f51');
  }
}

function scuffs(g: Picture) {
  // Alternating heels and toes turn across the Garden sill into the scenery wing.
  for (const [x,y] of [[149,158],[158,153],[164,148],[172,144],[177,140],[182,136]]) {
    box(g,x-2,y-2,9,4,'#a69880');box(g,x,y,3,2,'#423b37');box(g,x+3,y-2,4,2,'#5e5145');
  }
}

function behindFlat(g: Picture, state: ChapterState) {
  const tape=state.feed==='tape';
  box(g,18,39,152,99,'#1c2b34');
  for(let k=0;k<5;k++) {
    box(g,20+k*30,42,28,90,tape?'#6b5549':'#4a514e');
    box(g,21+k*30,42,1,88,'#7f7764');
  }
  for (const [y1,y2] of [[43,128],[129,52]]) {
    shape(g,[[22,y1],[28,y1],[162,y2+4],[159,y2+6]],tape?'#ab8c64':'#8d8872');
  }
  box(g,76,63,54,21,'#c5af8c');lettering(g,'GARDEN',103,66,10,ink,'center');
  lettering(g,'RETURN SIDE',103,77,6,'#5d5a52','center');
  box(g,174,34,124,110,ink);box(g,177,37,117,104,tape?'#493f38':'#394b50');
  box(g,182,42,107,94,tape?'#79624f':'#657271');
  box(g,186,46,99,86,state.latchOpen?'#1c2b34':tape?'#574d43':'#485959');
  if (tape) {
    box(g,196,80,26,15,'#b18e64');
    wire(g,197,83,220,82,'#bc9b75');wire(g,197,90,219,89,'#aa855e');
  } else if (state.latchOpen) {
    shape(g,[[198,63],[228,59],[248,63],[271,59],[271,116],[248,120],[225,116],[198,120]],paper);
    for (const x of [225,248])wire(g,x,66,x,112,'#baa98a');
    lettering(g,'CREW MAP',235,68,10,ink,'center');
    wire(g,202,84,215,84,'#5b6d6b');wire(g,215,84,215,99,'#5b6d6b');
    wire(g,215,99,251,99,'#5b6d6b');wire(g,251,99,251,110,'#5b6d6b');
    box(g,248,105,9,6,rust);box(g,203,86,5,4,'#547178');
  } else {
    for(let y=57;y<=120;y+=10)box(g,191,y,87,1,tape?'#68584c':'#596c68');
    box(g,193,83,29,8,'#29373b');
    box(g,195,84,9,7,brass);box(g,214,84,8,7,brass);
    box(g,197,86,22,2,cream);box(g,207,82,4,9,brass);
    lettering(g,'LATCH',208,97,8,paper,'center');
  }
  if (tape)scuffs(g);
}

function continuity(g: Picture, state: ChapterState) {
  const tape=state.feed==='tape';
  studio(g,tape);
  if (state.behind) { behindFlat(g,state); return; }
  doors.forEach((_,i) => flat(g,23+99*i,i,state.door===i,tape));
  if(tape)scuffs(g);
}

function panel(g: Picture, state: ChapterState) {
  // Console face and lip together give keys a raised profile, even with the audio off.
  shape(g,[[22,126],[183,126],[199,158],[10,158]],'#a89982');
  shape(g,[[23,128],[181,128],[193,155],[14,155]],'#465459');
  box(g,10,158,189,9,ink);box(g,18,167,5,8,'#687675');box(g,185,167,5,8,'#687675');
  (['LAMP','HOLD','ROLL'] as const).forEach((label,i) => {
    const x=26+i*54, active=state.panelKey===i, latched=i>0 && state.panelStep>=i;
    box(g,x,131,43,15,active?cream:ink);
    box(g,x+2,133,39,10,latched?'#a7b9a0':'#7b8076');
    box(g,x+3,143,37,2,latched?'#59776c':'#545f5e');
    if(latched) { box(g,x+6,136,5,4,'#455c51');box(g,x+7,135,2,2,'#fff0c5'); }
    lettering(g,label,x+22,135,8,ink,'center');
    if(active)shape(g,[[x+17,152],[x+22,148],[x+27,152]],cream);
  });
}

function weatherShutter(g: Picture, opened: boolean) {
  box(g,24,38,177,84,ink);box(g,26,40,173,79,'#8c9383');
  if (opened) {
    box(g,29,43,167,72,'#4f5d59');box(g,37,49,152,60,'#c3b293');
    box(g,39,50,148,56,paper);box(g,43,53,140,2,'#a49b81');
    lettering(g,'WREN  /  NIGHT CREW',113,58,8,'#59605c','center');
    lettering(g,'RUTH BELL',113,72,17,'#343f42','center');
    lettering(g,'FLOOR DIRECTOR',113,93,9,'#855a4d','center');
  } else {
    box(g,29,43,167,72,'#45565a');
    for (let y=46;y<114;y+=8) {
      box(g,31,y,163,2,'#788781');
      box(g,31,y+2,163,4,'#596b69');box(g,31,y+6,163,1,'#31454a');
    }
    box(g,75,69,76,19,'#2c3e46');lettering(g,'WEATHER',113,73,11,paper,'center');
  }
}

function coatPeg(g: Picture, receipt: boolean) {
  box(g,218,45,79,5,'#6f7166');box(g,220,45,75,1,'#a59d85');
  for(const x of [230,256,283]){box(g,x,42,3,8,'#a99a7b');box(g,x-1,41,4,2,brass);}
  shape(g,[[226,55],[238,51],[246,59],[248,85],[242,89],[241,115],[220,115],[220,87],[214,88],[216,63]],'#26363c');
  shape(g,[[227,54],[237,53],[243,60],[244,86],[239,86],[238,112],[222,112],[224,62]],'#627370');
  wire(g,227,55,230,63,brass);wire(g,230,63,236,55,brass);wire(g,230,64,230,108,'#45575a');
  box(g,231,77,6,4,'#45575a');
  if (!receipt) {
    box(g,232,75,5,8,paper);box(g,232,78,6,1,'#958d79');box(g,231,81,8,5,'#45575a');
  }
  lettering(g,'WARDROBE',258,121,8,'#c7cdba','center');
}

function receiptCloseup(g: Picture) {
  box(g,76,37,171,115,'#26343b');
  shape(g,[[77,33],[239,33],[239,141],[235,144],[232,141],[228,144],[224,141],[221,144],[77,144]],paper);
  box(g,81,37,154,2,'#9b8871');
  lettering(g,'BELLWETHER',158,47,12,ink,'center');
  lettering(g,'SHOE REPAIR',158,63,10,ink,'center');
  box(g,88,79,139,1,'#968670');
  lettering(g,'R. BELL',90,87,10,ink);
  lettering(g,'Both heels, rubber',90,104,9,'#635b51');
  box(g,187,119,38,16,'#a76c59');box(g,189,121,34,12,paper);
  lettering(g,'PAID',206,122,9,'#975947','center');
}

function hand(g: Picture, cue: number) {
  if (cue===2) {
    // Five fingers at different heights with deep separations read as a flat palm.
    shape(g,[[140,124],[146,111],[145,86],[144,73],[147,71],[152,85],[152,63],[156,61],[159,82],[160,59],[164,58],[166,81],[170,63],[174,63],[173,86],[178,71],[182,73],[177,101],[170,113],[166,123]],'#443d3b');
    shape(g,[[144,120],[150,108],[148,89],[147,78],[150,83],[154,92],[155,66],[157,66],[160,88],[162,62],[164,62],[166,88],[172,67],[174,67],[171,92],[178,78],[179,79],[174,99],[166,110],[162,121]],'#e3b58a');
    wire(g,151,95,161,103,'#bd8b6b');wire(g,161,103,171,96,'#bd8b6b');
  } else if(cue===3) {
    // Curled knuckles under one extended finger. A registration arc traces its circle.
    shape(g,[[140,125],[144,114],[143,100],[147,91],[145,74],[146,63],[151,62],[155,82],[156,91],[162,86],[167,88],[171,89],[176,95],[172,105],[163,112],[160,124]],'#513f39');
    shape(g,[[144,121],[148,112],[146,101],[150,94],[148,71],[148,66],[151,65],[153,85],[153,97],[162,90],[170,92],[174,95],[170,103],[160,110],[157,121]],'#dbad82');
    wire(g,158,98,164,93,'#ab795d');wire(g,163,101,169,95,'#ab795d');
    for (const [x,y] of [[133,69],[135,65],[138,61],[143,58],[149,56],[155,57],[160,59],[164,63]])box(g,x,y,3,2,'#efcf9d');
    shape(g,[[160,65],[168,70],[167,61]],'#efcf9d');
  }
}

function ruth(g: Picture, frame: number) {
  // Ruth's end-of-shift headset, rust blouse and worn cuff echo the opening footage.
  shape(g,[[81,152],[80,128],[86,112],[102,103],[124,104],[136,112],[145,131],[138,152]],'#403a3c');
  shape(g,[[83,151],[84,128],[90,114],[103,108],[112,114],[125,107],[134,114],[144,134],[134,150]],'#aa6554');
  shape(g,[[92,84],[94,69],[104,63],[119,64],[125,72],[124,81],[128,87],[125,90],[124,101],[117,106],[104,104],[98,97]],'#443d3c');
  shape(g,[[98,83],[101,77],[116,75],[121,78],[121,84],[125,88],[121,90],[122,96],[116,103],[107,101],[101,95]],'#dfb48b');
  shape(g,[[92,78],[96,67],[102,63],[112,61],[121,66],[123,72],[116,72],[111,70],[105,73],[104,82],[100,86],[98,92],[92,90]],'#66594e');
  box(g,94,80,6,11,ink);box(g,95,81,3,8,'#b2ae92');wire(g,99,89,110,93,'#4c514b');box(g,110,92,4,2,'#423f3a');
  box(g,117,82,3,2,ink);box(g,119,91,4,1,'#946d5c');
  wire(g,108,114,108,149,'#815048');
  for (const y of [120,129,138])box(g,110,y,2,2,'#cda986');
  box(g,89,127,11,4,'#a88b70');
  if(frame < 2) {
    shape(g,[[129,116],[136,115],[139,131],[131,141],[126,140],[132,130]],'#c28269');
    wire(g,125,140,133,143,'#6c4842'); wire(g,87,138,94,139,'#6c4842');
  } else {
    shape(g,[[132,118],[141,112],[150,119],[146,131],[139,141],[133,141],[126,135]],'#995d50');
    shape(g,[[137,119],[145,110],[155,116],[148,128],[144,128]],'#c68266');
    hand(g,frame);
  }
}

function rehearsal(g: Picture, state: ChapterState) {
  const frame=state.frame;
  studio(g,true);
  box(g,13,30,294,134,ink);box(g,15,32,290,130,'#a89477');
  box(g,19,36,282,118,'#625143');
  for(let i=0;i<15;i++){box(g,21+i*19,38,10,109,'#715947');box(g,22+i*19,39,2,106,'#80654c');}
  shape(g,[[171,37],[188,37],[224,142],[190,150]],'#8c7051');
  box(g,20,145,280,7,'#594b42');
  // The rehearsal's tally lamp is in shot throughout. Only its test frame lights.
  box(g,212,57,67,41,ink);box(g,215,60,61,35,'#807561');
  box(g,219,64,53,20,frame===1?'#ca775d':'#504a44');
  box(g,223,67,45,13,frame===1?'#ffd59b':'#60574d');
  lettering(g,'TALLY',245,85,8,paper,'center');
  if(frame===1) {
    for(const x of [228,242,256]){wire(g,x,53,x-1,48,cream);wire(g,x,103,x+1,108,cream);}
  }
  ruth(g,frame);
  if (frame===0) {
    box(g,91,111,71,35,'#373d3c');box(g,94,114,65,6,paper);
    for(let i=0;i<5;i++)shape(g,[[96+i*13,114],[104+i*13,114],[100+i*13,120],[94+i*13,120]],ink);
    lettering(g,'STAND BY',126,125,9,paper,'center');
  }
  if(frame===3)shape(g,[[251,111],[272,111],[294,143],[215,143]],'#ac9269');
  const tx = 24, ty=41;
  for (const [x,y,dx,dy] of [[tx,ty,1,1],[295,ty,-1,1],[tx,148,1,-1],[295,148,-1,-1]]) {
    wire(g,x,y,x+8*dx,y,'#dac4a0');wire(g,x,y,x,y+8*dy,'#dac4a0');
  }
  lettering(g,'CAM 02',31,46,7,paper);
  lettering(g,`FRAME  0${frame+1} / 04`,160,166,9,paper,'center');
}

export function drawChapterArt(g: Picture, state: ChapterState) {
  g.save();
  g.imageSmoothingEnabled=false;
  if(state.section==='continuity') continuity(g,state);
  else if(state.feed==='tape') rehearsal(g,state);
  else {
    studio(g,false);
    weatherShutter(g,state.panelStep===2);
    panel(g,state);
    coatPeg(g,state.receipt);
    if(state.notice==='receipt') receiptCloseup(g);
  }
  g.restore();
}
