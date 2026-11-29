const W = 320, H = 180;
const glyphs = {
  D: ['11110','11011','11001','11001','11001','11011','11110'],
  E: ['11111','11000','11000','11110','11000','11000','11111'],
  A: ['01110','11011','11011','11111','11011','11011','11011'],
  I: ['11111','00100','00100','00100','00100','00100','11111'],
  R: ['11110','11011','11011','11110','11100','11010','11011'],
};
function rect(g,x,y,w,h,c) { g.fillStyle=c; g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h)); }
function line(g,x,y,ex,ey,c) {
  x=Math.round(x); y=Math.round(y); ex=Math.round(ex); ey=Math.round(ey);
  const dx=Math.abs(ex-x), sx=x<ex?1:-1, dy=-Math.abs(ey-y), sy=y<ey?1:-1;
  let err=dx+dy;
  for (;;) {
    rect(g,x,y,1,1,c);
    if(x===ex && y===ey) break;
    const e=2*err;
    if(e>=dy){err+=dy;x+=sx;}
    if(e<=dx){err+=dx;y+=sy;}
  }
}
function poly(g,points,color) {
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=color;g.fill();
}
function label(g,str,x,y,color='#f4e4c9',size=7) {
  g.fillStyle=color;g.font='bold '+size+'px monospace';g.textBaseline='top';g.fillText(str,x,y);
}
function pixels(g,str,x,y,c,sx,sy) {
  for(const letter of str) {
    glyphs[letter]?.forEach((row,j)=>[...row].forEach((bit,i)=>{if(bit==='1')rect(g,x+i*sx,y+j*sy,sx,sy,c);}));
    x+=6*sx;
  }
}
function noise(i) { const n=Math.sin(i*127.1+311.7)*43758.5453;return n-Math.floor(n); }
function mast(g,x,base,height) {
  const top=base-height;
  line(g,x,top-11,x,top+5,'#bba6a0');
  for(const side of [-1,1]) {
    line(g,x,top,x+side*15,base,'#828298');
    line(g,x+side*2,top+24,x+side*51,base,'#50566d');
    line(g,x+side*4,top+44,x+side*69,base,'#414b61');
  }
  for(let j=0;j<8;j++) {
    const y=top+j*height/8, next=top+(j+1)*height/8;
    const a=1+j*1.7,b=a+1.7;
    line(g,x-a,y,x+b,next,'#727788');line(g,x+a,y,x-b,next,'#555d71');
    line(g,x-a,y,x+a,y,'#a19192');
  }
  rect(g,x-3,top-2,7,3,'#875263');rect(g,x-1,top-2,3,2,'#ffc09c');
  rect(g,x-4,top+38,9,2,'#a05e65');rect(g,x-1,top+38,3,1,'#ffbc92');
}
function exterior(g,withTitle) {
  const tones=['#111828','#182036','#202a42','#293047','#393749','#504151','#654654','#72505a'];
  tones.forEach((c,i)=>rect(g,0,i*16,W,17,c));
  for(let i=0;i<95;i++){const x=noise(i+30)*W,y=noise(i+110)*88;rect(g,x,y,1,1,i%6?'#55536a':'#8b8590');}
  for(let i=0;i<28;i++){const x=noise(180+i)*340-12,y=38+noise(230+i)*55;rect(g,x,y,8+noise(i+290)*23,1,'#474050');}
  rect(g,282,28,6,8,'#e3ba99');rect(g,282,28,3,6,'#353348');
  for(let i=0;i<34;i++){const x=i*10,y=107+noise(i+300)*9;rect(g,x,y,11,20,'#202939');}
  mast(g,238,125,105);
  rect(g,0,126,W,54,'#121d28');
  rect(g,69,120,104,17,'#212b36');rect(g,72,118,46,3,'#4b4c52');
  for(let i=0;i<8;i++)rect(g,73+11*i,124,4,3,i%3===0?'#bd8b6c':'#43505a');
  poly(g,[[155,118],[172,104],[282,104],[307,115],[307,142],[155,142]],'#28323d');
  rect(g,172,106,109,34,'#343a40');rect(g,172,107,109,2,'#5e5350');
  for(let i=0;i<6;i++) rect(g,173,112+4*i,106,1,'#30353c');
  rect(g,154,116,154,3,'#75625c');rect(g,155,119,152,2,'#171f29');
  for(let i=0;i<6;i++) { const x=182+i*14;rect(g,x,122,11,8,'#19232e');rect(g,x+1,123,9,4,i%3?'#7d766a':'#d3a46f');rect(g,x+5,122,1,7,'#2b3540'); }
  rect(g,273,121,12,20,'#161d29');rect(g,275,123,8,9,'#7f6459');rect(g,276,125,6,4,'#daa978');
  rect(g,180,95,42,11,'#262d38');rect(g,181,95,40,1,'#99827a');label(g,'WREN / 6',184,97,'#f1bb91',7);
  for(let i=0;i<85;i++){const x=noise(i+401)*W,y=144+noise(i+511)*36;rect(g,x,y,2+noise(i+630)*14,1,x>168&&x<285&&i%4===0?'#69514c':'#28323c');}
  for(let i=0;i<4;i++)line(g,268-i*36,151,238-i*40,160,'#505050');
  rect(g,0,138,W,2,'#0f1924');rect(g,177,138,111,1,'#65544d');
  if(withTitle) {
    rect(g,13,15,3,8,'#ee805e');label(g,'BELLWETHER TELEVISION',20,15,'#ccc6bb',7);
    pixels(g,'DEAD',16,35,'#a15051',5,5);pixels(g,'DEAD',14,33,'#f2e4ca',5,5);
    pixels(g,'AIR',16,77,'#a15051',5,5);pixels(g,'AIR',14,75,'#f2e4ca',5,5);
    label(g,'CHANNEL 06',15,124,'#f6c29d',8);
    rect(g,15,136,17,2,'#cf7769');rect(g,35,136,10,2,'#ae9377');rect(g,48,136,6,2,'#758f97');
    label(g,'17  OCT  1986',15,155,'#abaeb0',7);
  }
}
function slab(g,x,end,y,warm,fixed) {
  const width=end-x,top=warm?'#efd19b':'#a4b9b5', trim=warm?'#997950':'#63797c';
  rect(g,x,y,width,2,top);rect(g,x,y+2,width,4,trim);rect(g,x,y+6,width,2,'#212b30');
  if(fixed){rect(g,x,y+8,width,52,warm?'#463633':'#263640');for(let i=0;i<width;i+=15){line(g,x+i,y+10,x+i,y+50,warm?'#503c35':'#2d4149');rect(g,x+i+3,y+12,2,1,trim);}}
  else {for(let i=0;i<width-6;i+=9){line(g,x+i,y+6,x+i+5,y+12,trim);line(g,x+i+5,y+12,x+i+9,y+6,trim);}rect(g,x,y+13,width,1,trim);}
}
function crt(g,x,y,w,h,tape) {
  rect(g,x,y,w,h,'#14232d');rect(g,x+1,y+1,w-2,h-2,tape?'#ac9273':'#66888a');
  rect(g,x+2,y+2,w-4,h-5,tape?'#555043':'#284650');
  for(let j=3;j<h-3;j+=3)rect(g,x+3,y+j,w-6,1,tape?'#77694f':'#3c666b');
  rect(g,x+w-5,y+h-3,2,1,'#f79370');
}
function camera(g,x,y,warm) {
  const mid=warm?'#9b886d':'#677c80',hi=warm?'#dcc39b':'#9caca9';
  for(let d=-1;d<=1;d++)line(g,x,y-9,x+d*7,y-1,mid);
  rect(g,x-6,y-20,12,8,'#242e33');rect(g,x-5,y-19,10,4,mid);
  rect(g,x-8,y-18,3,4,hi);rect(g,x-1,y-22,4,2,'#ec8861');rect(g,x+6,y-20,4,3,mid);
  rect(g,x-2,y-13,3,4,mid);rect(g,x-8,y-1,3,1,hi);rect(g,x+5,y-1,3,1,hi);
}
function room(g,s,time,reduced) {
  const tape=s.feed==='tape', bg=tape?'#453732':'#233641',deep=tape?'#302d2c':'#1a2935';
  rect(g,0,0,W,H,deep);rect(g,4,10,312,102,bg);
  for(let k=0;k<12;k++){const x=6+28*k;rect(g,x,12,2,93,deep);for(let j=0;j<3;j++){rect(g,x+4,20+j*26,19,1,tape?'#5a4437':'#30444d');}}
  rect(g,0,10,320,2,tape?'#967654':'#617475');
  for(let x=0;x<320;x+=18){line(g,x,12,x+9,18,tape?'#72573f':'#42545a');line(g,x+9,18,x+18,12,tape?'#72573f':'#42545a');}
  for(const x of [42,130,218]){line(g,x,13,x,24,'#101e29');rect(g,x-5,24,10,4,'#17252e');rect(g,x-3,28,6,2,tape?'#ebc78c':'#7c9492');}
  if(tape){
    for(const x of [42,130,218])poly(g,[[x-2,30],[x+3,30],[x+25,108],[x-25,108]],'#544136');
    for(let x=70;x<226;x+=7){rect(g,x,36,4,65,'#593f38');rect(g,x+2,36,1,65,'#6e5140');}
    rect(g,104,42,83,42,'#413a34');rect(g,107,45,77,36,'#79684e');
    label(g,'BELLWETHER',112,50,'#e3c898',10);label(g,'TELEVISION',119,63,'#e3c898',8);
    rect(g,107,74,77,2,'#ba9769');
  }else{
    rect(g,90,36,76,47,'#1c2d39');rect(g,92,38,72,43,'#35454d');
    for(let i=0;i<4;i++){rect(g,94+i*18,39,15,39,'#263945');line(g,96+i*18,53,105+i*18,43,'#344a54');}
    line(g,176,20,178,61,'#586565');line(g,178,61,189,63,'#586565');rect(g,187,63,4,4,'#687674');
    rect(g,190,40,28,17,'#38454a');label(g,'A',200,43,'#84918a',9);
    for(let i=0;i<26;i++)rect(g,8+noise(i+710)*300,60+noise(i+770)*49,1+noise(i+850)*4,1,'#3b4b51');
  }
  rect(g,0,111,320,69,tape?'#282b2c':'#162531');
  for(let i=0;i<13;i++){const x=10+i*28;line(g,x,143,x-15,177,tape?'#45403a':'#273a45');}
  for(let i=0;i<3;i++)rect(g,0,144+9*i,320,1,tape?'#343532':'#20333e');
  slab(g,0,64,126,tape,true);slab(g,224,320,126,tape,true);
  if(tape){
    slab(g,162,208,114,true,false);camera(g,195,114,true);
    line(g,173,112,179,109,'#f4c970');line(g,173,109,179,112,'#f4c970');
  }else{
    slab(g,64,122,126,false,false);rect(g,72,140,3,9,'#738181');rect(g,114,140,3,9,'#738181');
    rect(g,69,149,7,4,'#43565d');rect(g,113,149,7,4,'#43565d');
    rect(g,105,124,14,2,'#dfae71');rect(g,110,124,2,2,'#253741');rect(g,116,124,2,2,'#253741');
    for(let x=162;x<208;x+=7)rect(g,x,114,3,1,'#6e7270');
    line(g,173,112,179,109,'#947a65');line(g,173,109,179,112,'#947a65');
  }
  crt(g,13,91,20,17,tape);rect(g,17,108,11,2,'#6b7573');rect(g,21,109,2,16,'#4c5a5b');
  rect(g,264,110,35,3,tape?'#b59d76':'#8d9f9c');rect(g,266,113,3,13,'#586566');rect(g,293,113,3,13,'#586566');
  crt(g,280,95,15,15,tape);
  if(!tape){rect(g,263,105,16,5,'#d5bc95');rect(g,265,106,4,2,'#253641');rect(g,272,106,4,2,'#253641');}
  rect(g,253,72,45,12,tape?'#77604b':'#45575b');label(g,'EDIT BOOTH',256,75,tape?'#f2d5a8':'#bac4b8',6);
  if(s.onCamera&&tape)rect(g,194,91,3,2,'#ffd8a1');
}
function person(g,x,feet,dir,stride,air) {
  g.save();g.translate(x,feet);g.scale(dir,1);
  rect(g,-3,-18,5,4,'#273341');rect(g,-2,-17,5,2,'#bbae9a');rect(g,1,-15,3,3,'#edc49d');
  rect(g,-3,-13,6,8,'#c26e57');rect(g,-4,-12,2,7,'#885552');rect(g,-3,-6,6,2,'#e0976a');
  rect(g,2,-12,2,5,'#edab7f');rect(g,3,-8,2,2,'#f3d9a9');rect(g,-4,-10,2,3,'#bdad86');
  rect(g,-2,-4,2,stride||air?2:4,'#bdc6af');rect(g,1,-4,2,stride||air?4:3,'#879c9b');
  rect(g,stride||air?-4:-3,stride||air?-2:-1,3,1,'#e5dbbc');rect(g,1,stride||air?-1:-2,4,1,'#e5dbbc');
  g.restore();
}

// After a fall, pick out the two pieces of floor tape on Nell's receiver.
// The X is a broken registration mark in HOUSE and solid gaffer tape in TAPE.
function crossingMarks(g, feed) {
  const tape = feed === 'tape';
  if (!tape) {
    rect(g, 104, 124, 18, 5, '#20303a');
    for (const x of [105, 111, 117]) {
      rect(g, x + 1, 124, 4, 2, '#fff0bc');
      rect(g, x, 126, 4, 2, '#f3bc72');
    }
  }
  const rows = tape ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 3, 5, 6];
  for (const border of [1, 0]) {
    const color = border ? '#233039' : tape ? '#ffe9b0' : '#acc1b9';
    for (const row of rows) {
      for (const x of [169 + 2 * row, 181 - 2 * row]) {
        rect(g, x - border, 107 + row - border, 3 + 2 * border, 1 + 2 * border, color);
      }
    }
  }
}
function boots(g,x,y,scale=1) {
  g.save();g.translate(x,y);g.scale(scale,scale);
  rect(g,-11,-21,7,15,'#665548');rect(g,4,-21,7,15,'#665548');
  rect(g,-12,-10,7,4,'#d8bc94');rect(g,5,-10,7,4,'#d8bc94');
  rect(g,-15,-6,11,5,'#f0d9b4');rect(g,4,-6,12,5,'#f0d9b4');
  rect(g,-15,-2,11,2,'#aa8663');rect(g,4,-2,13,2,'#aa8663');
  line(g,-9,5,9,0,'#e5ac6c');line(g,-9,0,9,5,'#e5ac6c');g.restore();
}
function film(g,kind) {
  if(kind==='arrival'){exterior(g,false);rect(g,10,14,133,16,'#1b2635');label(g,'BELLWETHER / 17 OCT 2026',15,18,'#d3d5c7',8);return;}
  if(kind==='receiver'){
    rect(g,0,0,W,H,'#232e37');rect(g,26,25,246,127,'#17232d');rect(g,32,29,236,118,'#596461');
    rect(g,36,34,228,108,'#394750');label(g,'FIELD MONITOR  /  RETURN',49,44,'#d5c8ab',9);
    crt(g,48,61,83,54,false);crt(g,153,61,83,54,true);
    label(g,'HOUSE',71,83,'#b8d2c6',10);label(g,'TAPE',178,83,'#f2d5a1',10);
    label(g,'2026',76,119,'#bed3c8',8);label(g,'1986',181,119,'#edce9a',8);
    rect(g,268,88,10,7,'#c6a681');rect(g,276,87,8,9,'#8d7160');line(g,283,91,299,111,'#b69877');line(g,299,111,319,113,'#b69877');return;
  }
  if(kind==='list') {
    rect(g,0,0,W,H,'#263640');rect(g,30,14,255,153,'#131f29');
    rect(g,39,20,238,137,'#e2cba4');rect(g,47,28,222,122,'#cdba97');
    label(g,'BELLWETHER PUBLIC TELEVISION',58,40,'#364649',10);
    rect(g,57,56,200,2,'#856b56');label(g,'ARCHIVE PICKUP',57,67,'#39434a',12);
    label(g,'STUDIO A / EDIT BOOTH',57,88,'#495354',9);label(g,'ONE SIGN-OFF MASTER',57,104,'#495354',9);
    label(g,'Assigned to N. Ward',57,129,'#765a4e',8);
    rect(g,215,126,35,3,'#ae765f');return;
  }
  const hand=kind==='reply'||kind==='two'||kind==='credits';
  rect(g,0,0,W,H,'#29272a');rect(g,12,11,296,157,'#5d4b3e');
  for(let i=0;i<14;i++){rect(g,14+i*21,14,14,112,i%3?'#674f3e':'#58483d');rect(g,16+i*21,14,2,110,'#7b5e46');}
  poly(g,[[37,16],[65,16],[164,129],[126,137]],'#826748');
  rect(g,17,114,286,43,'#6c5a49');for(let i=0;i<7;i++)line(g,28+i*40,115,5+i*48,157,'#51473e');
  for(let i=0;i<2;i++)rect(g,16,131+i*10,288,1,'#8e7357');
  if(kind==='wide'){camera(g,83,133,true);rect(g,173,52,17,59,'#4b443e');rect(g,169,48,22,9,'#957b5c');boots(g,181,143,1.5);}
  else if(kind==='mark'||kind==='off'||kind==='monitor'){boots(g,151,139,3);if(kind==='monitor')camera(g,245,137,true);}
  else if(hand){
    crt(g,81,30,160,108,true);rect(g,89,37,144,83,'#384a4a');
    for(let i=0;i<19;i++)rect(g,91,41+i*4,141,1,'#445753');
    label(g,'CAM 02',96,43,'#b8c4a4',8);rect(g,216,45,6,3,'#d7856a');
    if(kind==='two'||kind==='credits'){
      poly(g,[[135,118],[139,100],[141,83],[138,62],[142,60],[149,84],[153,83],[162,57],[166,59],[162,90],[170,86],[175,89],[170,105],[159,118]],'#d1b89a');
      rect(g,136,113,24,6,'#b76d59');
    }else{rect(g,146,82,19,30,'#87695b');rect(g,150,73,11,11,'#ae9e83');}
    if(kind==='credits'){rect(g,94,100,135,14,'#343e3d');label(g,'NIGHT CREW / ROLL 01',98,103,'#e1c397',8);}
  }
  label(g,'WREN   06',21,20,'#e5cba7',9);label(g,kind==='wide'||kind==='monitor'?'CAM 01':'CAM 02',253,20,'#e5cba7',8);
  for(const [x,y,dx,dy] of [[19,38,1,1],[299,38,-1,1],[19,153,1,-1],[299,153,-1,-1]]){line(g,x,y,x+7*dx,y,'#c3b193');line(g,x,y,x,y+7*dy,'#c3b193');}
}
const backdrops = new Map();
const lastFrame = new WeakMap();
export function invalidateFrame(g) { lastFrame.delete(g); }
export function draw(g,model,time) {
  const s=model.room, playing=model.mode==='room';
  const scene=model.mode==='title'?'title':playing?'room-'+s.feed+'-'+s.onCamera:'film-'+(model.shot||'credits');
  const stride=playing && s.grounded && s.walking && !model.reduced ? Math.floor(time*8)%2 : 0;
  const showCrossingMarks = playing && s.misses > 0 && s.checkpoint !== 'booth';
  const key=playing?[scene,Math.round(s.x),Math.round(s.y),s.facing,stride,s.grounded,showCrossingMarks].join('/') : scene;
  if(key===lastFrame.get(g))return;
  lastFrame.set(g,key);
  if(!backdrops.has(scene)){
    const layer=document.createElement('canvas');layer.width=W;layer.height=H;
    const ctx=layer.getContext('2d');ctx.imageSmoothingEnabled=false;
    if(model.mode==='title')exterior(ctx,true);
    else if(playing)room(ctx,s,time,model.reduced);
    else film(ctx,model.shot||'credits');
    backdrops.set(scene,layer);
  }
  g.imageSmoothingEnabled=false;g.drawImage(backdrops.get(scene),0,0);
  if (showCrossingMarks) crossingMarks(g, s.feed);
  if(playing)person(g,Math.round(s.x),Math.round(s.y),s.facing,stride,!s.grounded);
}
