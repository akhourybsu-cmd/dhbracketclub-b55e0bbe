// Embed the saved gate choreography only for outcomes that actually occurred.
(() => {
  let frame=0, current='', seconds=0, playing=false, token=0;
  const sources={gate:'gate.jpg',water:'water.png',assisted:'assisted.png'};
  const assets={};
  const images={};
  function image(key){
    if(!images[key]){
      const item=new Image();
      images[key]=new Promise((resolve,reject)=>{
        item.onload=()=>{assets[key]=item;resolve();};
        item.onerror=()=>{delete images[key];reject(new Error('Artwork unavailable'));};
        item.src='assets/'+sources[key];
      });
    }
    return images[key];
  }
  function markup(r){
    if(!['water','assisted'].includes(r.returnScene))return '';
    const label=r.returnScene==='water'?'A pair carries water through the motel gate.':'One survivor supports another on the walk home.';
    return '<figure class="gate"><canvas width="960" height="540" role="img" aria-label="'+label+'" data-scene="'+r.returnScene+'" data-report="'+r.id+'"></canvas><button type="button" class="btn secondary">Play return</button></figure>';
  }
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  let stop=()=>{};
  function attach(root){
    cancelAnimationFrame(frame);
    const canvas=root.querySelector('.gate canvas'),visit=++token;
    if(!canvas){current='';playing=false;stop=()=>{};return;}
    const kind=canvas.dataset.scene,btn=canvas.nextElementSibling;
    if(current!==canvas.dataset.report){
      current=canvas.dataset.report;playing=!preference.matches;seconds=playing?0:8;
    }
    Promise.all([image('gate'),image(kind)]).then(()=>{
      if(visit!==token)return;
      const ctx=canvas.getContext('2d');
      let start;
      function draw(){
        window.ScoutRenderer.draw(ctx,seconds,kind,assets);
        btn.textContent=playing?'Pause return':seconds>=8?'Replay return':'Play return';
      }
      function tick(t){
        if(!playing||visit!==token||!canvas.isConnected)return;
        if(start===undefined)start=t-seconds*1000;
        seconds=Math.min(8,(t-start)/1000);
        if(seconds>=8)playing=false;
        draw();
        if(playing)frame=requestAnimationFrame(tick);
      }
      stop=()=>{playing=false;cancelAnimationFrame(frame);draw();};
      btn.onclick=()=>{
        if(playing){stop();return;}
        if(seconds>=8)seconds=0;
        start=undefined;playing=true;frame=requestAnimationFrame(tick);
      };
      draw();
      if(playing)frame=requestAnimationFrame(tick);
    }).catch(()=>canvas.parentElement?.remove());
  }
  preference.addEventListener?.('change',e=>{if(e.matches){seconds=8;stop();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.MotelReturns={markup,attach};
})();
