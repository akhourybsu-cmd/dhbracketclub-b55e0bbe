// Lamp Row. Front elevations share a 188 baseline. Rooms use one vanishing
// point behind the mantel. Swatches reuse the objects, finishes and patterns
// displayed at the actual house. The simulation owns all purchase decisions.
(() => {
  'use strict';
  const siding={
    cedar:'#ba7546', sage:'#76a274', harbor:'#488ba0',
    clay:'#bd5741', cream:'#ebd7a4', plum:'#865c7b',
  };
  const seams={
    tin:['#a4bfb5','#446563'], slate:['#70879b','#24354b'],
    rust:['#f1874d','#8b301e'], moss:['#9aaa57','#354f39'],
  };
  const enamel={
    sun:'#f8ac33', teal:'#23948c', red:'#cc4428', ivory:'#eee1b9',
  };
  const plaster={pine:'#bc7746',botanical:'#507362',brick:'#b45836',blue:'#457593'};
  const pick=(map,key)=>Object.hasOwn(map,key)?map[key]:Object.values(map)[0];
  const times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const path=(d,fill,opacity=1)=>`<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
  const line=(d,stroke,width=1,opacity=1)=>`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}"/>`;
  const rect=(x,y,w,h,fill,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" rx="${r}"/>`;
  const oval=(x,y,w,h,fill,opacity=1)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${fill}" opacity="${opacity}"/>`;
  const at=(x,y,body,transform='')=>`<g transform="translate(${x} ${y}) ${transform}">${body}</g>`;
  const pattern=(name,w,h,body)=>`<pattern id="${name}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${body}</pattern>`;
  const linear=(id,start,end,x=0,y=1)=>`<linearGradient id="${id}" x2="${x}" y2="${y}"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient>`;
  const flare='url(#flare)',shade='url(#shade)',wood='url(#wood)',brass='url(#brass)',ink='#182327';
  const cast=(x,y,w,h)=>oval(x,y,w,h,'url(#cast)');
  const glow=(x,y,r,h=r,opacity=1)=>oval(x,y,r,h,flare,opacity);
  const pulse=body=>`<g class="lr-pulse">${body}</g>`;
  const lightDefs=`
    <radialGradient id="flare">
      <stop stop-color="#ffe489" stop-opacity=".92"/><stop offset=".4" stop-color="#ffb63b" stop-opacity=".48"/>
      <stop offset="1" stop-color="#ff933c" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="cast">
      <stop stop-color="#0e1217" stop-opacity=".88"/><stop offset=".69" stop-color="#15181a" stop-opacity=".63"/>
      <stop offset="1" stop-color="#1d1820" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="shade" x2="0" y2="1">
      <stop stop-color="#151827" stop-opacity=".8"/><stop offset=".62" stop-color="#17151a" stop-opacity=".26"/>
      <stop offset="1" stop-color="#251712" stop-opacity="0"/>
    </linearGradient>
    ${linear('wood','#aa5d34','#522d25',.15)}
    ${linear('brass','#ffe297','#b76a32',.25)}
  `;
  // One member's elevation can appear on the street, in the editor and in an
  // invitation simultaneously. Keep SVG paint server references instance-local.
  let instance=0;
  function print(kind,view,defs,body){
    const prefix='lamp-row-'+(++instance)+'-';
    const scene=`<svg xmlns="http://www.w3.org/2000/svg" class="lr-art lr-${kind}" viewBox="${view}" aria-hidden="true" focusable="false" stroke-linejoin="round">
      <defs>${lightDefs}${defs}</defs>${body}
    </svg>`;
    return scene.replace(/(id="|url\(#)/g,'$1'+prefix);
  }
  const plank=pattern('plank',56,18,`
    <path d="M0 0h56v9H0z" fill="#f3ae65" opacity=".12"/>
    <path d="M0 1h56M0 10h56" stroke="#ffdfa1" opacity=".46"/>
    <path d="M0 8.8h56M0 17.8h56M28 0v9M8 9v9" stroke="#321f1d" opacity=".47"/>
    <path d="M3 4l18-1-5 2zM46 4l10 1v-2zM10 13l24-1-6 2-12-1z" fill="#472319" opacity=".17"/>
  `);
  const tile=pattern('tile',48,30,`
    <path d="M0 0h48v30H0z" fill="#e5c58b"/>
    <path d="M0 0h24v15H0zm24 15h24v15H24z" fill="#396361"/>
    <path d="M0 1h48M0 16h48M1 0v30m24-30v30" stroke="#ffeaad" opacity=".5"/>
    <path d="M12 2l2 4 6 1-6 1-2 5-2-5-6-1 6-1zm24 15 2 4 6 1-6 1-2 5-2-5-6-1 6-1z" fill="#d0ac71"/>
    <path d="M0 15h48M0 30h48M24 0v30m24-30v30" stroke="#33231e" opacity=".67"/>
  `);
  const quilt=pattern('quilt',24,24,`
    <path d="M0 0h24v24H0z" fill="#92392c"/><path d="M12 0l12 12-12 12L0 12z" fill="#f0bd79"/>
    <path d="M6 6h12v12H6zM0 0h5v5H0zM19 19h5v5h-5z" fill="#417374"/>
    <path d="M12 6l6 6-6 6-6-6zM24 0v5l-5-5zM0 24v-5l5 5z" fill="#ffeed1"/>
    <path d="M12 9l3 3-3 3-3-3z" fill="#b04a2b"/>
  `);
  const pine=(x,y,s,colour)=>at(x,y,path('M0 -39l-6 13 3-1-7 13 5-2-8 13 12-2v5h3v-5l11 2-9-13 6 2-7-13 3 1z',colour),`scale(${s})`);
  function leaves(x,y,s){
    return at(x,y,`
      <path d="M0 0q-15-13-19-10Q-23-2 0 0m1 0Q28-4 20-13Q13-15 1 0" fill="#315545"/>
      <path d="M0 0Q-9-26-14-21Q-19-17 0 0M0 0Q13-28 16-21T0 0" fill="#72934e"/>
      <path d="M0 0Q-7-17-3-26Q4-23 0 0m1-3Q7-22 10-16T1-3" fill="#acc165"/>
      <path d="M0 0l-14-17 11 17m4-2 14-17L5-1" fill="#365c41"/>
    `,`scale(${s})`);
  }
  const blossom=(x,y,colour,s=1)=>at(x,y,`
    <path d="M0-3Q6-9 4-2Q11 1 4 3Q4 10 0 5Q-6 9-4 3Q-11 0-4-2Q-6-9 0-3" fill="${colour}"/>
    <circle r="2.2" fill="#ffbd3b"/>
  `,`scale(${s})`);
  function pot(x,y,s,flowers=false){
    return at(x,y,`
      ${cast(0,0,16,3)}${leaves(0,-11,1)}
      ${flowers?blossom(8,-31,'#f5edbc',.9)+blossom(-6,-35,'#fb9139',1.2)+blossom(-12,-25,'#e24528',.9)+blossom(1,-26,'#f6d260',.85):''}
      <path d="M-12-13H12L9 0H-8z" fill="url(#wood)" stroke="#332120"/>
      <path d="M-11-13H6L3-1h-11z" fill="#cf6334"/><path d="M-9-7H5M-6-4h6" stroke="#ffa752"/>
      <path d="M-13-16h26v5h-26z" fill="#873626"/><path d="M-13-16H7v4h-20z" fill="#ec8c46"/>
      <path d="M-13-16H8" stroke="#ffc478" stroke-width="1.5"/>
    `,`scale(${s})`);
  }

  // Outside
  const roofDefs=finish=>{
    const [light,dark]=pick(seams,finish);
    return linear('sheet',light,dark,.2)+linear('ridge',light,dark,.9,.7);
  };
  function roofing(){
    return `
      <path d="M10 80L36 34H224L251 80V85H10z" fill="#262325" stroke="#201c1b" stroke-width="3"/>
      <path d="M10 78L35 33H224L251 78Z" fill="url(#sheet)"/>
      <path d="M10 78L35 33H224L230 43 48 54 22 78z" fill="#f9d599" opacity=".21"/>
      <path d="M187 38h38l25 40h-41z" fill="#312026" opacity=".18"/>
      ${line(times(17,i=>`M${36+i*11.7} 33L${10+i*15} 78`),'#16272c',3,.56)}
      ${line(times(17,i=>`M${35+i*11.7} 33L${9+i*15} 78`),'#f6f6c9',1.2,.74)}
      <path d="M35 32h189v5H35zM9 78h242v5H9z" fill="url(#sheet)"/>
      <path d="M35 32h189M9 78h242" stroke="#ffd996" stroke-width="2"/>
      <path d="M194 75l-29-38h-33l29 38z" fill="#172531" opacity=".33"/>
      <path d="M45 29h22v22l-22-1z" fill="#573c31"/>
      <path d="M45 16h17v32H45z" fill="#bd6843"/>
      <path d="M62 16h6v33l-6-1z" fill="#68372b"/>
      <path d="M45 23h17m-17 6h17m-17 6h17m-17 6h17M52 17v6m5 0v6m-6 0v6m6 0v6m-5 0v5" stroke="#e4a26a"/>
      <path d="M42 12h29v7H42zM42 44l26 3 4 4-32-2z" fill="#343333"/>
      <path d="M42 12h24v3H42zM42 44l21 1-1 2-20-1z" fill="#c9a270"/>
    `;
  }
  function door(finish){
    return `
      ${rect(103,94,54,80,'#342820')}
      ${rect(105,95,50,78,'#ffe0a1')}
      ${rect(108,97,44,76,'#462e23')}
      ${rect(110,99,39,73,pick(enamel,finish))}
      ${rect(110,99,39,49,shade)}
      <path d="M112 171v-70h34m-32 62h29m-29-14h29" fill="none" stroke="#fce3a3" stroke-opacity=".6"/>
      <path d="M115 106h29v28h-29zM115 142h28v20h-28z" fill="#1a2126" opacity=".46"/>
      <path d="M117 108h25v23h-25z" fill="url(#pane)"/>
      <path d="M117 108h18l-18 18z" fill="#fff6cc" opacity=".35"/>
      <path d="M129 107v26m-13-14h27" stroke="#6a3c28" stroke-width="2"/>
      <path d="M116 143h26v18h-26z" fill="${pick(enamel,finish)}"/>
      <path d="M118 158v-13h20" stroke="#fff8c2" stroke-opacity=".55" stroke-width="1.5" fill="none"/>
      <path d="M142 134h5v10h-5z" fill="#352621"/>
      ${oval(144,138,3,3,brass)}${rect(119,136,16,3,brass,1)}
    `;
  }
  function windowPane(x,night,paint){
    return at(x,105,`
      <path d="M-9-3h62v50H-9z" fill="#201c25" opacity=".55"/>
      <path d="M-11-5h62v42h-62z" fill="${paint}" stroke="#262328" stroke-width="2"/>
      ${line(times(9,i=>`M-10 ${i*4}h8m44 0h7`),'#2a2725',2.2,.67)}
      ${rect(-3,-3,46,43,'#f2cc8d')}${rect(0,0,40,37,'#342823')}${rect(2,2,36,33,'url(#pane)')}
      <path d="M2 2h16L2 22zM23 2h8L3 32v-8z" fill="#fff4cd" opacity=".25"/>
      <path d="M2 2h10q0 14-6 20l4 13H2zm36 0h-9q0 14 5 20l-4 13h8z" fill="#9b482f" opacity=".83"/>
      <path d="M0 17h40M20 0v37" stroke="#523021" stroke-width="2"/>
      <path d="M-6 38h52v5H-6z" fill="#945338"/>
      <path d="M-6 38h52" stroke="#ffe4a3" stroke-width="2"/>
      ${night?glow(20,23,56,52,.5):''}
    `);
  }
  function yard(style){
    if(style==='bike')return `
      ${cast(201,185,47,6)}
      ${[175,228].map(x=>at(x,169,`
        <circle r="16" fill="none" stroke="#17232a" stroke-width="5"/><circle r="15" fill="none" stroke="#e3cb90" stroke-width="1.8"/>
        <path d="M-14 0h28M0-14v28M-10-10l20 20m-20 0 20-20" stroke="#acbdad"/>
        <circle r="3" fill="url(#brass)"/>
      `)).join('')}
      <path d="M175 169l17-21 10 21h-27l17-21 27-4-17 25-14-31m40 31-12-34 8-5" fill="none" stroke="#331f1d" stroke-width="5"/>
      <path d="M175 169l17-21 10 21h-27l17-21 27-4-17 25-14-31m40 31-12-34 8-5" fill="none" stroke="#f47039" stroke-width="3"/>
      <path d="M182 135h13l3 4h-16zm37-6h12v4h-12z" fill="#2f2321"/><circle cx="202" cy="169" r="5" fill="#533629" stroke="#d3a35a" stroke-width="2"/>
      <path d="M220 134h22l-3 13h-16z" fill="url(#brass)" stroke="#38312b"/>
      <path d="M223 138h17m-16 4h15" stroke="#a66438"/>
    `;
    if(style==='planters')return pot(180,180,.95,true)+pot(230,181,1.23,true)+pot(203,187,.82,true);
    if(style==='swing')return `
      ${cast(204,182,46,8)}
      <path d="M170 84v70m62-70v70" stroke="#322725" stroke-width="3"/>
      <path d="M170 84v70m62-70v70" stroke="#eab86c" stroke-dasharray="3 1" stroke-width="1.6"/>
      <path d="M174 137h54v21h-54zM168 155h67v9h-67z" fill="url(#wood)" stroke="#362421" stroke-width="2.5"/>
      <path d="M175 138h52m-52 5h52m-52 4h52m-52 4h52" stroke="#edac6a" stroke-width="2"/>
      <path d="M169 149h8l3 8h42l4-8h7v9h-65z" fill="#f4c580"/>
      ${rect(179,140,19,15,'#397872',3)}${rect(203,142,18,13,'#c94628',3)}
      <path d="M181 143l9 9 5-8m12 1 5 7 6-7" fill="none" stroke="#ffe2aa" stroke-width="1.5"/>
      <path d="M166 157h70" stroke="#fff0b6" stroke-width="2"/>
    `;
    return `
      <path d="M164 150h68v30h-68z" fill="#372020" opacity=".33"/>
      <path d="M168 152v25m10-25v25m10-25v25m10-25v25m10-25v25m10-25v25" stroke="#dc9a5c" stroke-width="4"/>
      <path d="M158 150h72v6h-72zm0 21h72v6h-72zm2-25h6v35h-6zm62 0h6v35h-6z" fill="url(#wood)"/>
      <path d="M158 149h72m-72 22h72" stroke="#ffe3a1" stroke-width="2"/>
      ${[163,225].map(x=>oval(x,145,4,5,brass)).join('')}
      ${leaves(238,186,.8)}
    `;
  }

  const starsOnBeam=stars=>{
    const count=Math.min(5,Math.max(0,Math.floor(stars)));
    if(!count)return '';
    return times(count,i=>at((i-(count-1)/2)*10,0,`
      <path d="M0-5L1.4-1.7 5-1.4 2.3 1l.9 4L0 3l-3.2 2 .9-4L-5-1.4l3.6-.3z" stroke="#633526" fill="#ffcf54"/>
      <path d="M0-4v6L-2 0z" fill="#fff2b2"/>
    `));
  };
  function cottage(design={},options={}){
    const {night,stars,hearth}=options;
    const paint=pick(siding,design.paint);
    const defs=plank+roofDefs(design.roof)+linear('pane',night?'#ff9935':'#6ca2a0',night?'#ffebab':'#f9e098',.35);
    const gable=`
      <path d="M80 81l50-46 50 46v7H80z" fill="${paint}" stroke="#3d2920" stroke-width="2"/>
      <path d="M80 81l50-46 50 46v7H80z" fill="url(#plank)"/>
      <path d="M78 82l52-49 54 49h-7l-47-32-31 32z" fill="url(#shade)"/>
      <path d="M73 83l57-54 58 54-6 5-52-46-52 46z" fill="#583327" stroke="#201c1d" stroke-width="2"/>
      <path d="M68 78l62-55 62 55-8 5-54-47-54 47z" fill="url(#ridge)" stroke="#2e2928" stroke-width="2"/>
      <path d="M69 78l61-55 61 55M79 85l51-46 51 46" fill="none" stroke="#ffe2a2" stroke-width="2"/>
      <circle cx="130" cy="64" r="11" fill="#61422e" stroke="#f8d49c" stroke-width="2"/>
      <circle cx="130" cy="64" r="8" fill="url(#pane)" stroke="#2b2927" stroke-width="2"/>
      <path d="M130 56v16m-8-8h16" stroke="#50392d" stroke-width="2"/>
      ${night?glow(130,64,21):''}
      <path d="M79 86h102l-10 5-14 13v-9h-54v9L89 91z" fill="#3a2925"/>
      <path d="M85 87h90l-12 13v-10H97v10z" fill="#d79955"/>
      <path d="M75 80h110v10H75z" fill="url(#wood)" stroke="#2c2623" stroke-width="2"/>
      <path d="M75 80h110M86 89h88" stroke="#ffdb91" stroke-width="1.4"/>
      ${stars?at(130,85,starsOnBeam(stars)):path('M115 84h11l4-3 5 3h10l-11 1-4 3-4-3z','#daa663')}
    `;
    const lantern=`
      <path d="M0-15v7m-7 1L0-11l7 4v2H-7zM-5-6H5L4 7H-4z" fill="#251f20" stroke="#372720" stroke-width="1.5"/>
      <path d="M-3-5H3L2 5H-2z" fill="#ffce5d"/>
      ${pulse(glow(0,1,night?31:16))}
      <path d="M-1-4h2v8h-2z" fill="#fff5bc"/>
    `;
    return print('cottage','0 0 260 200',defs,`
      ${cast(130,185,130,14)}
      ${leaves(19,178,1.07)}${leaves(236,174,1.27)}
      <path d="M20 79h220v108H20z" fill="${paint}" stroke="#1e2223" stroke-width="2"/>
      ${rect(20,79,220,103,'url(#plank)')}
      ${rect(20,79,220,44,shade)}
      <path d="M20 79h220v35L36 91l-16 42z" fill="#1b1a22" opacity=".35"/>
      ${windowPane(37,night,paint)}${windowPane(181,night,paint)}
      ${door(design.door)}
      <path d="M16 83h7v91h-7zm221 0h7v91h-7zm-151 0h7v91h-7zm80 0h7v91h-7z" fill="url(#wood)" stroke="#39241d" stroke-width="2"/>
      <path d="M17 85v82m70-82v82m80-82v82m71-82v82" stroke="#edb372" stroke-width="2"/>
      ${roofing()}
      ${hearth?`<path class="lr-smoke" d="M48 13Q46 9 53 6T58 0H76Q71 6 64 8T62 13z" fill="#fff6d8" opacity=".62"/>`:''}
      ${gable}
      ${[19,172].map((x,i)=>at(x,84,`
        <path d="M0 0Q34 19 68 0" stroke="#352b23" stroke-width="1.5" fill="none"/>
        ${times(5,k=>at(10+12*k,[5,8,10,8,5][k],`
          <path d="M0 0v4" stroke="#342822" stroke-width="2"/>
          ${night?glow(0,4,11):''}
          ${oval(0,4,2,2.7,k===i+1?'#ff9e43':'#fff1aa')}
        `))}
      `)).join('')}
      ${at(98,118,lantern)}
      <path d="M12 173h236v8H12zM20 181h220v5H20z" fill="#31221d"/>
      <path d="M17 168h226l6 6H11z" fill="#d09357"/><path d="M12 175h235" stroke="#f9c683" stroke-width="2"/>
      <path d="M89 188l14-18h54l14 18z" fill="#ac6237"/>
      <path d="M98 175h64v4H98zm-5 6h74v4H93zm-5 6h84v3H88z" fill="#5b3025"/>
      <path d="M99 174h62m-68 6h74m-78 6h82" stroke="#f6cc89" stroke-width="1.5"/>
      ${night?`<path fill="#0b203b" opacity=".28" fill-rule="evenodd" d="M10 80l25-47h84l11-10 11 10h84l26 47-8 3v103H16V83zM39 107h36v33H39zm144 0h36v33h-36zm-66 1h25v23h-25z"/>${glow(130,144,65,55,.42)}`:''}
      ${yard(design.yard)}
      ${pot(39,181,1.02)}${leaves(19,186,.8)}${pot(68,178,.72,true)}
      ${hearth?at(81,184,lantern,'scale(.82)'):''}
    `);
  }


  // Inside. The wall finish wraps around the two returns of the room. The
  // rugs share the floor's vanishing point but soften its late afternoon light.
  function wallDefs(id){
    if(id==='botanical')return pattern('walls',27,32,`
      ${rect(0,0,27,32,plaster.botanical)}
      <path d="M7 32Q7 24 12 17T14 0M25 32Q25 19 17 15" fill="none" stroke="#89aa77"/>
      <path d="M8 26Q-1 22 2 16Q8 18 8 26m2-5q7-8 12-2-3 4-12 2m3-6Q3 11 6 5q8 1 7 10m2-5q3-11 11-8-1 7-11 8m10 20q-7-8-10-1l10 2" fill="#a7bf79" opacity=".65"/>
      ${blossom(18,13,'#e4b47a',.44)}
    `);
    if(id==='brick')return pattern('walls',40,18,`
      ${rect(0,0,40,18,plaster.brick)}
      <path d="M0 0h20v9H0zM10 9h20v9H10z" fill="#562d23" opacity=".29"/>
      <path d="M0 1h40M0 10h40M1 1v9M21 1v9M11 10v9M31 10v9" stroke="#dfab78" stroke-width="1.6"/>
      <path d="M0 3h40M0 12h40" stroke="#482421" opacity=".6"/>
    `);
    if(id==='blue')return pattern('walls',26,100,`
      ${rect(0,0,26,100,plaster.blue)}
      <path d="M2 0v100m4 0V0m18 0v100" stroke="#162f41" stroke-width="2"/>
      <path d="M4 0v100m4 0V0m14 0v100" stroke="#93c2ba"/>
    `);
    return pattern('walls',80,48,`
      ${rect(0,0,80,48,plaster.pine)}
      <path d="M0 1h80M0 17h80M0 33h80m-15-16v16M30 0v17M40 33v15" stroke="#4e2d25" stroke-width="2"/>
      <path d="M0 3h80M0 19h80M0 35h80" stroke="#e9a362"/>
      <path d="M38 9H56l9-3 12 3-12 2-8-1zm-26 17 6-3 31 3-31 2zM4 42h25l-16 2z" fill="#81402a"/>
    `);
  }

  function floor(id){
    const tileFloor=id==='tiles';
    return `
      <path d="M40 172h320l45 58v70H-5v-70z" fill="${tileFloor?'url(#tile)':'url(#floor)'}"/>
      ${tileFloor?'':`
        ${line(times(15,i=>`M${46+22*i} 172L${46+22*i+18*(i-7)} 300`),'#43201e',1.8,.85)}
        ${line(times(15,i=>`M${48+22*i} 172L${48+22*i+18*(i-7)} 300`),'#f2ac63',1.3,.63)}
        <path d="M171 198h29m35 32h30m-120 24h-34m99 37h32m-73-70-7 49-2-9zM348 289l-17-25 11 24zM49 270l-18 16 20-27z" stroke="#4d291d" fill="#633323" opacity=".74"/>`}
      ${rect(40,172,320,46,shade)}
      ${id==='runner'?`
        <path d="M178 190h47l24 110h-96z" fill="#a64228" stroke="#46272a" stroke-width="3"/>
        <path d="M182 190l-20 110m59-110 18 110" stroke="#ffca71" stroke-width="4"/>
        ${times(4,i=>at(201,200+i*29,path('M-18 0L0-13 18 0 0 13z','#e5bb73')+path('M-10 0L0-7 10 0 0 7z','#345b55'),`scale(${.8+i*.25})`))}`:''}
      ${id==='quilt'?`
        <path d="M94 204h222l61 79H32z" stroke="#572a24" stroke-width="5" fill="url(#quilt)"/>
        <path d="M42 277l54-69h218l52 69z" fill="none" stroke="#f0a959" stroke-width="3"/>
        <path d="M32 287h345" stroke="#edcb9a" stroke-width="7" stroke-dasharray="3 3"/>`:''}
    `;
  }
  function windowView(night){
    return `
      ${rect(53,41,97,86,'#3d2923',2)}
      ${rect(58,47,86,72,'url(#sky)')}
      ${glow(113,80,36)}
      ${oval(113,78,13,13,night?'#fbedd5':'#fffabb')}
      ${night?path('M59 59h2v2h-2zm29 13h2v2h-2zm42-14h2v2h-2zm-44-4h2v2h-2z','#fffbd1'):''}
      <path d="M58 102l22-21 14 14 12-8 9 6 17-18 12 11v33H58z" fill="${night?'#203b50':'#99694c'}"/>
      <path d="M58 106l37-9 15 3 34-9v28H58z" fill="#527161"/>
      ${[1.25,.83,.59,.46,.69,1.12].map((s,i)=>pine(69+i*13,119,s,'#183e37')).join('')}
      <path d="M60 47h35L60 96zM69 119l52-72h14l-52 72z" fill="#fde6aa" opacity=".19"/>
      <path d="M100 45v75M57 81h88" stroke="#482522" stroke-width="5"/>
      <path d="M102 48v70M59 83h83" stroke="#febd7c"/>
      <path d="M51 119h101l4 5H47z" fill="#efac62"/>
      <path d="M47 124h109v5H47z" fill="url(#wood)"/>
      ${[0,1].map(i=>at(i?148:53,44,`
        <path d="M0 0h24Q21 32 9 45l10 25-21 5z" fill="#aa4125" stroke="#603024" stroke-width="2"/>
        <path d="M2 0h9L4 45 8 72 0 74zm15 0h6Q20 31 7 45l11 24-6 1-8-25z" fill="#e58040"/>
        <path d="M0 45l10-2" stroke="#ffd06b" stroke-width="4"/>
      `,i?'scale(-1 1)':'')).join('')}
      <path d="M47 43h110" stroke="#352420" stroke-width="6"/>
      ${[47,157].map(x=>oval(x,43,4,4,brass)).join('')}
      ${night?'':path('M72 116l52-26 182 149-42 19zM90 114l38-4 80 148-56-28z','#ffcc76',.11)}
    `;
  }

  // Objects sit on a shared datum (0,0) so each can also be lifted out
  // for a close-up. Match motifs on the lamp, the radio and the doorway.
  const blankets={wool:'#aa3e28',patchwork:'url(#quilt)',coast:'#255169',rose:'#a03f55'};
  function bed(id){
    const throwColor=pick(blankets,id);
    return `
      ${cast(85,222,112,34)}
      <path d="M41 161V130Q91 113 140 130V169H41zM19 229H151v15H19z" fill="url(#wood)" stroke="#392322" stroke-width="4"/>
      <path d="M46 133q43-12 89 0" fill="none" stroke="#fbb164" stroke-width="3"/>
      <path d="M45 144h94l13 68v20H20v-19z" fill="#a76541" stroke="#341f1e" stroke-width="3"/>
      <path d="M45 142h95l12 70H20z" fill="#ffe0a0"/>
      ${[47,92].map((x,i)=>at(x,132,`
        <path d="M0 3Q19-4 43 2L41 24 0 22Z" fill="#b5815d" stroke="#442425" stroke-width="2"/>
        <path d="M0 2Q13-2 43 2L39 18 0 17Z" fill="#fff0c9"/>
        <path d="M6 5l7 4-4-5m24 10-3-5 7 6" fill="#e3b977"/>
      `,i?'rotate(4)':'rotate(-3)')).join('')}
      <path d="M34 157h111l10 51v23H14v-21z" fill="${throwColor}" stroke="#4a2920" stroke-width="2"/>
      ${id==='coast'?path('M30 166h117l2 9H27zm-7 17h126l2 10H19zm-7 20h138l1 11H14z','#cbe2d9'):''}
      ${id==='rose'?times(3,i=>times(5,j=>at(44-i*6+j*(22+3*i),169+17*i,`
        <path d="M0 0Q-12-13-10-3L0 1Q10-11 8-3Z" fill="#a9bf73"/>
        ${blossom(0,0,'#f7a582',.95)}${oval(0,0,2.8,2.8,'#dc4944')}
      `))):''}
      ${id!=='rose'&&id!=='coast'&&id!=='patchwork'?`
        <path d="M30 167h115M24 185h125M17 202h134" stroke="#f0ad59" stroke-width="2"/>
        <path d="M28 174h118M21 192h134" stroke="#f8d597" stroke-width="6" stroke-dasharray="4 3"/>
      `:''}
      <path d="M17 206l22-43-9 32 19-3-14 8 84-1 21-35 15 48H14z" fill="#fce3a3" opacity=".16"/>
      <path d="M36 156h106l4 8H31z" fill="#ffdaa0"/>
      <path d="M14 211h141v20H14z" fill="url(#shade)"/>
      <path d="M12 222h147v19H12zM12 213h9v39h-9zm138 0h9v39h-9z" fill="url(#wood)" stroke="#3c2420" stroke-width="2.5"/>
      <path d="M16 224h139M25 236h119" stroke="#edab5d" stroke-width="2"/>
      ${[16,154].map(x=>oval(x,213,6,6,brass)).join('')}
    `;
  }
  function shelf(id){
    let items;
    if(id==='tools')items=`
      ${rect(-36,-34,72,33,'#653726')}
      ${rect(-34,-32,68,30,'#96542d')}
      <path d="M-31-28h63m-63 8h63m-63 8h63" stroke="#ffd181" stroke-width="2" stroke-dasharray="2 6"/>
      <path d="M-23-26v21m20-13v13m20-7v7" stroke="#291f23" stroke-width="7"/>
      <path d="M-23-26v21m20-13v13m20-7v7" stroke="#f1b754" stroke-width="4"/>
      <path d="M-33-29h13l7 6h-16zm23 5 3-7 1 8h5v-8l5 7-4 7h-6zM14-14v-14l3-4 3 4v14z" fill="#bcc6b5" stroke="#362821" stroke-width="1.6"/>
    `;
    else if(id==='postcards')items=[-31,-6,17].map((x,i)=>at(x,-22+i*2,`
      ${rect(-5,-4,30,24,'#fce6b9')}
      ${rect(-3,-2,26,16,['#75a7a4','#d67e4b','#5998ab'][i])}${oval(14,4,3,3,'#f9d87f')}
      ${path('M-3 10l8-6 5 5 5-2 8 4v3H-3z',i?'#376049':'#664231')}
      ${line('M0 16h17','#8a472c',1)}
    `,`rotate(${i===1?-9:5})`)).join('');
    else if(id==='telescope')items=`
      <path d="M3-19L-10 0m13-19L16 0M3-19V0" stroke="#38271f" stroke-width="5"/>
      <path d="M3-19L-10 0m13-19L16 0M3-19V0" stroke="#cb7544" stroke-width="2"/>
      ${at(0,-21,`
        <path d="M-30-3h15v-3L26-9V9L-15 6V3h-15z" fill="url(#brass)" stroke="#3c2823" stroke-width="2"/>
        <path d="M-31 4v-8m17 10V-6M4 7V-7m19 16V-9" stroke="#254040" stroke-width="4"/>
        <ellipse cx="27" cy="0" rx="4" ry="9" fill="#81b7b6" stroke="#482526" stroke-width="2"/>
      `,'rotate(-19)')}
    `;
    else items=['#83ad97','#d6693b','#ecac40','#74aba3'].map((c,i)=>at(-26+i*17,0,`
      <path d="M-5-21H5L8-17V0H-8v-17z" fill="#b6d6bd" stroke="#362325" stroke-width="2"/>
      ${rect(-7,-14,14,13,c,1)}${rect(-4,-12,8,6,'#fff0c5',1)}
      ${rect(-7,-24,14,5,brass,1)}
      ${line('M-5-16v11','#ffefc8',1.4)}
    `,`scale(.88 ${.85+i%2*.38})`)).join('');
    return `
      ${path('M-40 2h84l-2 11h-7v14h-9V12h-46v12h-8V12h-9z','#231925',.5)}
      <path d="M-42 0h84v7h-84zm8 7h13l-13 13zm68 0H21l13 13z" fill="url(#wood)" stroke="#44241e" stroke-width="2"/>
      <path d="M-42 0h84" stroke="#ffc67c" stroke-width="3"/>
      ${items}
    `;
  }
  function tabletop(id){
    if(id==='books')return ['#417570','#a44026','#e1a745'].map((c,i)=>at(-27+i*3,-i*10,`
      ${rect(0,-10,47,11,c,2)}${rect(6,-8,39,7,'#ffdfa3')}
      ${line('M6-7h38','#b97f57',1)}
    `,`rotate(${i===1?-3:1})`)).join('');
    if(id==='radio')return `
      <path d="M22-26l10-19" stroke="#ebddb7" stroke-width="2"/>
      <path d="M-16-21v-12h27v12" stroke="#2b2525" stroke-width="4" fill="none"/>
      ${rect(-31,-27,60,29,'#31221e',4)}${rect(-29,-26,55,25,'#bd552e',3)}
      ${rect(-26,-22,27,18,'#452723',2)}${line(times(4,i=>`M-25 ${4*i-20}h24`),'#e99852',1.8)}
      ${rect(4,-22,19,7,'#ffd985',1)}${line('M17-21v5','#a13225',2)}
      ${[9,18].map(x=>oval(x,-8,4,4,'#482622')+oval(x,-9,3,3,brass)).join('')}
    `;
    if(id==='flowers')return `
      ${leaves(0,-16,1.17)}
      ${line('M0-11l-19-32M0-12L18-41M0-8v-42','#78914e',2)}
      ${blossom(-19,-42,'#f9cf86',1.3)}${blossom(0,-51,'#fa754a',1.4)}
      ${blossom(16,-43,'#ffe1a2',1.1)}${blossom(1,-34,'#e5a630',1.45)}
      <path d="M-8-25H8C4-17 21-8 8 0H-8C-21-8-4-17-8-25" fill="#4c9592" stroke="#292427" stroke-width="2"/>
      <path d="M-10-8H9m-17-15H6m-12 4-4 6" stroke="#a2c9ad" stroke-width="2.5"/>
    `;
    return `
      <path d="M-20-12q-2-24 16-24t16 24" fill="none" stroke="#342427" stroke-width="5"/>
      <path d="M-17-19l-12-8-6 1 15 21C-15 3 7 2 12-4Q18-15 6-21h-17z" fill="#397d72" stroke="#3e241f" stroke-width="2"/>
      <path d="M-19-17l-8-6 9 12m5-5q10-5 20 0" fill="none" stroke="#98c7a7" stroke-width="3"/>
      <path d="M-15-22H7m-13 0v-4" stroke="#ffc270" stroke-width="4"/>
      <path d="M25-10q15-3 0 7" fill="none" stroke="#f0ce93" stroke-width="3"/>
      ${rect(13,-13,15,14,'#fbe2b4',3)}
      ${oval(20,-12,7,2,'#693925')}
      <path class="lr-smoke" d="M21-15q-5-5 0-10t-1-10q10 6 4 11t-3 9" fill="#fff1c4" opacity=".65"/>
    `;
  }


  function fireplace(){
    return `
      ${cast(302,180,67,17)}
      <path d="M272 128V21h54v107z" fill="#723d2b" stroke="#4a251d" stroke-width="3"/>
      <path d="M273 40h52m-52 12h52m-52 12h52m-52 12h52m-52 12h52m-52 12h52m-26-60v12m-15 0v12m27 0v12m-18 0v12" stroke="#b0623e" stroke-width="2"/>
      <path d="M255 166h90l10 18H245z" fill="#a66548" stroke="#492927" stroke-width="4"/>
      <path d="M252 181h100M254 176h96M268 178l2-6m60 6-2-6" stroke="#d9925b" stroke-width="2"/>
      <path d="M255 107h88v66h-88z" fill="#925e4b" stroke="#442728" stroke-width="3"/>
      <path d="M255 125h88m-88 12h88m-88 12h88m-88 12h88m-46-35v-12m-32 23v12m69 0v12" stroke="#dca578" stroke-width="2"/>
      <path d="M248 101h102v12H248z" fill="url(#wood)" stroke="#392626" stroke-width="3"/>
      <path d="M247 101h104" stroke="#ffc077" stroke-width="3"/>
      <path d="M270 174v-28a29 23 0 0 1 58 0v28z" fill="#271921" stroke="#54312c" stroke-width="6"/>
      <path d="M273 174v-28a26 20 0 0 1 52 0v28z" fill="#67231c"/>
      ${pulse(glow(298,163,81,70,.86))}
      <g class="lr-fire">
        <path d="M278 164q-5-6 5-18l5 9q10-14 7-26 12 6 12 26l8-11q10 14 3 22z" fill="#ff8125"/>
        <path d="M286 166q-6-7 0-11l7 3 7-17q10 11 6 19l9-5-2 11z" fill="#ffec7d"/>
      </g>
      <path d="M275 164l41 7m6-7-27 6" stroke="#411e1b" stroke-width="7"/>
      <path d="M275 162l41 7m6-7-27 6" stroke="#e96a2a" stroke-width="2"/>
      ${glow(300,180,67,14,.45)}
      ${[267,333].map(x=>rect(x-3,85,7,15,'#ffe3a0')+pulse(glow(x,83,19))+oval(x,81,2,4,'#fffcc8')).join('')}
      ${oval(299,83,18,18,'#2d2725')+oval(299,83,15,15,brass)+oval(299,83,12,12,'#f7e4b2')}
      ${line('M292 79l7 4 6-7','#4f3024',2)}
    `;
  }
  function table(id){
    return `
      ${cast(290,264,84,24)}
      <path d="M245 221l-6 44h11l9-44zm77 0 10 44h12l-7-44z" fill="url(#wood)" stroke="#3e2421" stroke-width="3"/>
      <path d="M247 236l-4 25m85-25 6 25" stroke="#cf8147" stroke-width="3"/>
      <path d="M230 212h120v11a60 14 0 0 1-120 0z" fill="url(#wood)" stroke="#46291f" stroke-width="3"/>
      ${oval(290,212,60,15,'#eba55e')}
      ${oval(290,212,56,13,'#bb713b')}
      ${line('M252 203h76m-87 5h98m-98 7h98m-88 5h76','#874726',1.4)}
      ${cast(292,210,43,9)}
      ${at(290,210,tabletop(id),'scale(1.13)')}
    `;
  }
  function interior(design={},options={}){
    const {night,stars,hearth}=options;
    const defs=wallDefs(design.wall)+tile+quilt+linear('floor','#75432e','#c87940',.7)
      +linear('sky',night?'#1a2848':'#90ac9f',night?'#4c7891':'#ffb45e')
      +`<radialGradient id="vignette" r=".68"><stop offset=".5" stop-color="#17151e" stop-opacity="0"/><stop offset="1" stop-color="#14151e" stop-opacity=".7"/></radialGradient>`;
    return print('interior','0 0 400 300',defs,`
      ${rect(0,0,400,300,ink)}
      ${rect(0,6,400,240,'url(#walls)')}
      <path d="M0 0l40 28v145L0 230zM400 0l-40 28v145l40 57z" fill="#221826" opacity=".54"/>
      ${floor(design.floor)}
      <path d="M0 0h400l-41 30H41z" fill="#51332b"/>
      <path d="M0 6h400M19 18h362M40 29h320" stroke="#8c5736" stroke-width="4"/>
      <path d="M40 177h320l40 53M40 177L0 230M41 176V27L0 0m360 177V27l40-27M40 30h320" fill="none" stroke="#46261e" stroke-width="14"/>
      <path d="M36 31v139L0 218M364 31v139l36 48M46 171h309M40 31h320" fill="none" stroke="#c27c43" stroke-width="3"/>
      ${rect(0,32,400,51,shade)}
      ${windowView(night)}
      ${hearth?fireplace():`
        ${cast(304,182,57,10)}
        <path d="M273 120h60v54h-60z" fill="#815439" stroke="#2c1f1c" stroke-width="3"/>
        <path d="M278 125l50 45m-50 0 50-45" stroke="#e79d55" stroke-width="6"/>
        <path d="M267 115h71v10h-71z" fill="url(#wood)" stroke="#37231c" stroke-width="2"/>
        ${pot(302,114,1.66)}${pot(262,186,1.17)}
        ${pot(336,179,.84,true)}
      `}
      ${at(204,105,shelf(design.shelf))}
      ${night?path('M0 0h400v300H0z','#152643',.34):''}
      ${at(13,0,bed(design.bed),'scale(.925 1)')}
      ${cast(175,190,31,10)}
      ${rect(151,153,46,36,wood,2)}${rect(148,148,52,7,'#593224')}
      ${rect(155,158,38,13,'#bb6939',2)}${oval(174,164,4,3,brass)}
      ${oval(174,148,13,3,'#5a3020')}
      ${rect(172,128,5,20,brass)}
      <path d="M164 111h20l9 22h-39z" fill="#ffb73c" stroke="#843326" stroke-width="2"/>
      <path d="M164 112l-5 18h21l-2-18z" fill="#ffe5a0"/>
      ${pulse(glow(174,127,night?82:55))}
      ${table(design.table)}
      ${pot(369,280,1.38)}
      <path d="M0 0h400v16H0zM0 0h16v299H0zM385 0h15v299h-15zM0 0h10l33 31-4 6zm400 0h-10l-33 31 4 6z" fill="url(#wood)" stroke="#362422" stroke-width="3"/>
      <path d="M11 11h378m-378 0v289m378-289v289" stroke="#cf7f49" stroke-width="3"/>
      ${rect(0,0,400,300,'url(#vignette)')}
      ${stars?at(201,28,starsOnBeam(stars),'scale(1.5)'):''}
    `);
  }

  function sample(slot,id){
    const swatch=(view,defs,body)=>print('sample',view,defs,body);
    switch(slot){
      case 'paint':return swatch('0 0 50 50',plank,rect(2,2,46,46,pick(siding,id),6)+rect(2,2,46,46,'url(#plank)',6));
      case 'roof':return swatch('0 0 100 100',roofDefs(id),at(0,-5,roofing(),'scale(.38 1.12)'));
      case 'door':return swatch('87 91 86 86',linear('pane','#6ca2a0','#f9e098'),door(id));
      case 'yard':return swatch('155 115 90 90','',yard(id));
      case 'wall':return swatch('0 0 55 55',wallDefs(id),rect(2,2,51,51,'url(#walls)',6));
      case 'floor':return swatch('158 204 84 84',tile+quilt+linear('floor','#75432e','#c87940',.7),floor(id));
      case 'bed':return swatch('14 113 148 148',quilt,bed(id));
      case 'table':return swatch('-37 -60 74 74','',cast(0,1,28,5)+tabletop(id));
      case 'shelf':return swatch('-46 -58 92 92','',shelf(id));
      default:return '';
    }
  }
  window.VacancyHomeArt={cottage,interior,sample};
})();
