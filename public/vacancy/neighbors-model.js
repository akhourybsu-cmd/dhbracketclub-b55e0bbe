// The five optional courtyard walkers share the district mesh. Keep their
// clothes and loads local to the actor so walking only changes uniforms.
(() => {
  'use strict';

  const shader=`
    // Constant subscripts also work on older WebGL 1 drivers.
    float slot=floor((joint-20.)*.05);
    float bone=joint-slot*20.;
    vec4 pose=neighbor[0];
    vec2 motion=activity[0];
    if(slot>3.5){pose=neighbor[4];motion=activity[4];}
    else if(slot>2.5){pose=neighbor[3];motion=activity[3];}
    else if(slot>1.5){pose=neighbor[2];motion=activity[2];}
    else if(slot>.5){pose=neighbor[1];motion=activity[1];}

    float pace=clamp(motion.x,0.,1.);
    float hello=clamp(motion.y,0.,1.);
    float clockBeat=time*1.86+slot*2.47;
    float swing=cos(pose.w);
    float settle=.082*pace*swing*swing;
    float sway=.013*pace*sin(pose.w);
    float side=pivot.x<0.?-1.:1.;
    if(bone<21.5){
      p.x+=sway;
    }else if(bone<24.5){
      // Each boot spends 46% of the 1.02m cycle planted. Solve the
      // two equal links from the moving hip to the grounded ankle.
      float cycle=fract(pose.w*.159154943+step(side,0.)*.5);
      float air=max(0.,(cycle-.46)/.54);
      float lift=pace*sin(air*3.14159265);
      float reach=cycle<.46?cycle/.46:1.-smoothstep(0.,1.,air);
      vec2 ankle=vec2(.12+.084*lift,(reach-.5)*.4692*pace);
      vec2 hip=vec2(.518-settle,0.);
      vec2 halfLeg=.5*(ankle-hip);
      vec2 bend=vec2(-halfLeg.y,halfLeg.x)*sqrt(max(0.,.04/dot(halfLeg,halfLeg)-1.));
      vec2 knee=hip+halfLeg+bend;
      bool thigh=bone<22.5;
      vec2 dir=(thigh?knee-hip:ankle-knee)*5.;
      mat2 turn=mat2(-dir.x,-dir.y,dir.y,-dir.x);
      vec2 origin=thigh?hip:knee;
      if(bone>23.5){
        origin=ankle;
        turn=rotate(-.24*lift*cos(air*3.14159265));
      }
      p.yz=origin+turn*(p.yz-pivot.yz);
      n.yz=turn*n.yz;
      p.x+=sway*clamp((p.y-.12)*2.5,0.,1.);
    }else{
      float twist=.084*pace*swing;
      if(bone>25.5&&bone<26.5){
        // A small nod still acknowledges a passer-by with both hands full.
        mat2 nod=rotate(-.16*hello+.023*sin(clockBeat));
        p.yz=pivot.yz+nod*(p.yz-pivot.yz);
        n.yz=nod*n.yz;
        twist=.17*(1.-pace)*(1.-hello)*sin(.52*clockBeat);
      }else if(bone>26.5&&bone<28.5){
        if(bone>27.5){
          vec2 elbow=vec2(.594,0.);
          mat2 lift=rotate(.08+hello*1.86);
          p.yz=elbow+lift*(p.yz-elbow);
          n.yz=lift*n.yz;
          mat2 wave=rotate(hello*(.29+.32*sin(time*6.+slot)));
          p.xy=pivot.xy+vec2(0.,-.16)+wave*(p.xy-pivot.xy+vec2(0.,.16));
          n.xy=wave*n.xy;
        }
        mat2 shoulder=rotate(mix(-side*.51*pace*swing+.03*sin(clockBeat),.76,hello));
        p.yz=pivot.yz+shoulder*(p.yz-pivot.yz);
        n.yz=shoulder*n.yz;
      }else if((bone>28.5&&bone<29.5)||bone>30.5){
        // Suspended loads counter-rotate at the handle. A crate and both
        // supporting arms (bone 30) instead stay rigid relative to the chest.
        float angle=-.19*pace*swing+.026*sin(clockBeat);
        if(bone>30.5){
          mat2 hang=rotate(-angle+.08*pace*sin(pose.w-.5));
          p.yz=pivot.yz+hang*(p.yz-pivot.yz);
          n.yz=hang*n.yz;
        }
        vec2 shoulder=vec2(.754,0.);
        mat2 carry=rotate(angle);
        p.yz=shoulder+carry*(p.yz-shoulder);
        n.yz=carry*n.yz;
      }
      mat2 chest=rotate(twist);
      p.xz=chest*p.xz;
      n.xz=chest*n.xz;
      p.x+=sway;
      p.y+=.005*(1.-pace)*sin(clockBeat)-settle;
    }
    mat2 heading=rotate(pose.z);
    p.xz=heading*p.xz+pose.xy;
    n.xz=heading*n.xz;`;

  const boot=0x1f2c32,hide=0x6c3b26,amber=0xf4ae3c,linen=0xffe6ab,iron=0x334849;
  const skins=[0x995737,0xd59862,0xa96641,0x854b36,0xe0a172,0xc68657];
  const scarves=[0x8f402e,0xb75538,0x24706d,0xd4882e,0x6c3140,0x22565d];
  const sides=[-1,1];

  function build(kit,people=[]){
    for(const [i,person] of people.slice(0,5).entries())figure(kit,i,person);
  }

  function figure({box,beam,tube,quad,glow},index,{coat=0xe8a039,tool='bag'}){
    const joint=(bone,x=0,y=0,z=0)=>[index*20+bone,x,y,z];
    const torso=joint(25),head=joint(26,0,.824,0),shadow=joint(21);
    const style=(coat>>>16)%skins.length,skin=skins[style],scarf=scarves[style];
    const hair=[0x35251f,0x5c3726,0x7a6352][style%3];
    const packing=tool==='crate'||tool==='cloth'||tool==='battery';
    const raised=tool==='notes'||tool==='tool';
    // Small markings are single faces, keeping even the fully equipped
    // figures inexpensive enough to share one mesh with the buildings.
    function patch(x,y,z,w,h,color,bone){
      const a=x-w/2,b=x+w/2,t=y+h/2,u=y-h/2;
      quad([a,u,z],[a,t,z],[b,t,z],[b,u,z],color,0,bone);
    }
    // Vertical seams hidden by the next garment need no end caps.
    function band(x,low,high,r,s,color,count,bone){
      function edge(i,y,d){
        const a=i*Math.PI*2/count;
        return [x-d*Math.sin(a),y,-d*Math.cos(a)];
      }
      for(let i=0;i<count;i++){
        quad(edge(i,low,r),edge(i+1,low,r),edge(i+1,high,s),edge(i,high,s),color,0,bone);
      }
    }
    const rim=i=>[.22*Math.sin(i*Math.PI/4),.071,.192*Math.cos(i*Math.PI/4)];
    for(let i=0;i<8;i+=2)quad([0,.071,0],rim(i),rim(i+1),rim(i+2),0x233437,1,shadow);
    for(const side of sides){
      const x=.078*side;
      const thigh=joint(22,x,.518),shin=joint(23,x,.318),foot=joint(24,x,.12);
      band(x,.303,.533,.061,.078,0x385566,6,thigh);
      band(x,.119,.333,.053,.063,0x304a52,6,shin);
      box(x,.181,0,.112,.121,.112,hide,0,shin);
      box(x,.092,-.037,.124,.036,.197,boot,0,foot);
      box(x,.137,-.031,.121,.071,.175,hide,0,foot);
      patch(x,.145,-.12,.068,.016,amber,foot);

      const carrying=packing||side===1;
      const shoulder=.176*side,elbow=[side*(carrying?.221:.197),.594,0];
      const arm=joint(packing?30:carrying?29:27,shoulder,.754);
      const sleeve=carrying?arm:joint(28,shoulder,.754);
      const hand=packing?[side*.167,.57,-.205]:!carrying?[-.20,.43,-.04]:
        raised?[.223,.628,-.182]:[.269,.444,-.064];
      tube(elbow,[shoulder,.772,0],.057,.074,coat,6,0,arm);
      tube(hand,elbow,.046,.058,coat,6,0,sleeve);
      box(...hand,.088,.094,.091,hide,0,sleeve);
      const cuff=hand.map((v,i)=>v+.31*(elbow[i]-v));
      tube(cuff,hand.map((v,i)=>v+.47*(elbow[i]-v)),.056,.058,linen,6,0,sleeve);
      if(side>0)load({box,tube,beam,glow,patch,quad},tool,hand,packing||raised?arm:joint(31,...hand));
    }

    // Flared oilskin, cinch, neckerchief and a buttoned canvas pouch.
    band(0,.416,.568,.178,.139,coat,8,torso);
    band(0,.55,.776,.139,.164,coat,8,torso);
    band(0,.534,.573,.158,.154,hide,8,torso);
    tube([0,.767,0],[0,.845,0],.166,.107,scarf,8,0,torso);
    box(0,.554,-.155,.052,.045,.022,amber,0,torso);
    for(const y of [.611,.674,.728])patch(0,y,-.166,.019,.019,linen,torso);
    box(-.032,.623,.158,.202,.185,.089,hide,0,torso);
    box(-.032,.673,.197,.208,.092,.032,0xbb7542,0,torso);
    box(-.032,.644,.214,.032,.039,.016,amber,0,torso);
    beam([-.079,.68,.182],[.12,.758,.138],.024,hide,torso);
    beam([.112,.77,.151],[.112,.778,-.116],.023,hide,torso);
    beam([.112,.778,-.116],[.027,.563,-.144],.019,hide,torso);

    // Faces, hair and headwear are stable for each raincoat, even when
    // another resident leaves and the remaining uniform slots shuffle.
    tube([0,.822,-.019],[0,1.01,-.01],.099,.128,skin,8,0,head);
    const lock=(i,top)=>[
      -.128*Math.sin(i*Math.PI/4),top?.972:.85+(i%2)*.013,
      -.01-.128*Math.cos(i*Math.PI/4)
    ];
    for(let i=2;i<6;i++)quad(lock(i,false),lock(i+1,false),lock(i+1,true),lock(i,true),hair,0,head);
    for(const side of sides){
      box(side*.113,.911,-.021,.039,.062,.041,skin,0,head);
      patch(side*.044,.928,-.118,.023,.031,boot,head);
      patch(side*.044,.953,-.124,.044,.01,hair,head);
    }
    box(0,.901,-.126,.035,.035,.036,skin,0,head);
    patch(0,.862,-.121,.048,.009,hide,head);
    const brim=style%3===0;
    band(0,.966,1.021,brim?.188:.144,.14,coat,8,head);
    band(0,1.021,1.117,.14,.094,coat,8,head);
    if(style%3===1)box(0,.982,-.122,.217,.023,.137,scarf,0,head);
    tube([0,1.117,0],[0,1.154,0],.094,.04,style%3===2?scarf:coat,8,0,head);
    patch(0,1.033,-.15,.055,.033,linen,head);
  }

  function load({box,tube,beam,glow,patch,quad},tool,[x,y,z],bone){
    if(tool==='rest')return;
    if(tool==='battery'){
      // Both hands carry the same dark case and coloured terminals as the
      // county workbench. Flat lettering keeps this inside the crate budget.
      box(0,y,-.267,.31,.203,.181,iron,0,bone);
      box(0,y+.093,-.267,.32,.037,.19,boot,0,bone);
      box(-.103,y+.122,-.267,.038,.043,.052,0x51798c,0,bone);
      box(.103,y+.122,-.267,.038,.043,.052,0xc74425,0,bone);
      patch(0,y,-.36,.174,.09,amber,bone);
      patch(-.044,y,-.362,.046,.012,iron,bone);
      patch(.044,y,-.362,.046,.012,iron,bone);
      patch(.044,y,-.363,.012,.046,iron,bone);
    }else if(tool==='crate'){
      box(0,y,-.267,.31,.219,.18,0xc78343,0,bone);
      for(const side of sides){
        box(.106*side,y,-.267,.033,.23,.19,hide,0,bone);
        box(0,y+.08*side,-.359,.326,.03,.012,0xe3af62,0,bone);
      }
      beam([-.11,y-.08,-.368],[.11,y+.08,-.368],.014,hide,bone);
    }else if(tool==='cloth'){
      for(let i=0;i<3;i++){
        box(0,y-.028+i*.059,-.262,.32-i*.009,.057,.18,i===1?0x82bdb0:linen,0,bone);
        patch(.083,y-.028+i*.059,-.354,.022,.055,0xb15d47,bone);
      }
    }else if(tool==='notes'){
      box(x-.067,y+.047,z-.03,.185,.248,.026,hide,0,bone);
      box(x-.067,y+.047,z-.046,.147,.21,.011,linen,0,bone);
      box(x-.067,y+.146,z-.052,.086,.032,.013,amber,0,bone);
      for(let i=0;i<4;i++)patch(x-.071,y+.098-i*.035,z-.053,i%2?.068:.111,.009,iron,bone);
    }else if(tool==='tool'){
      beam([x,y-.085,z+.031],[x,y+.219,z-.081],.022,0xb66d3a,bone);
      box(x,y+.212,z-.081,.071,.061,.167,0x92a5a2,0,bone);
      box(x,y+.212,z-.159,.085,.076,.031,iron,0,bone);
    }else{
      for(const side of sides)beam([x,y,z],[x,y-.088,z+side*.067],.01,iron,bone);
      if(tool==='lamp'){
        box(x,y-.156,z,.117,.172,.121,iron,0,bone);
        box(x,y-.153,z,.13,.105,.133,0xffdb78,1,bone);
        box(x,y-.081,z,.142,.033,.142,amber,0,bone);
        glow?.(x,y-.15,z-.063,.312,0xff9d35,bone);
      }else if(tool==='pail'){
        tube([x,y-.245,z],[x,y-.087,z],.067,.092,0x4b898f,7,0,bone);
        tube([x,y-.104,z],[x,y-.084,z],.093,.096,linen,7,0,bone);
        const rim=i=>[x+.08*Math.sin(i*Math.PI/4),y-.081,z+.08*Math.cos(i*Math.PI/4)];
        for(let i=0;i<8;i+=2)quad([x,y-.081,z],rim(i),rim(i+1),rim(i+2),0x48818e,0,bone);
      }else{
        box(x,y-.165,z,.134,.16,.216,0xac653c,0,bone);
        box(x,y-.118,z,.153,.074,.228,0xe2a863,0,bone);
        box(x,y-.162,z,.16,.126,.04,hide,0,bone);
        box(x,y-.17,z,.168,.034,.046,amber,0,bone);
      }
    }
  }

  window.VacancyNeighborsModel={build,shader};
})();
