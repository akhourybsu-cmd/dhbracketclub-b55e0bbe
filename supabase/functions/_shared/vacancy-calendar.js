// Expedition minutes measure elapsed time. Refills and daily limits follow the club's wall clock.
(() => {
  const zones = new Map();
  function offset(zone, unixMinute) {
    if (!zones.has(zone)) zones.set(zone,new Intl.DateTimeFormat('en-CA',{
      timeZone:zone,year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hourCycle:'h23'
    }));
    const d = {};
    for(const part of zones.get(zone).formatToParts(unixMinute*60000)) {
      if (part.type !== 'literal') d[part.type]=Number(part.value);
    }
    return Date.UTC(d.year,d.month-1,d.day,d.hour,d.minute)/60000-unixMinute;
  }
  function attach(s,zone,now,legacy=false) {
    const utc=Math.floor(now/60000), delta=offset(zone,utc);
    if (legacy) s.syncedAt-=delta*60000;
    else s.minute=((utc+delta)%1440+1440)%1440;
    s.calendar={zone, origin:Math.floor(s.syncedAt/60000)-s.minute, delta};
  }
  function civil(t,s) {
    const c=s?.calendar;
    return c?t+offset(c.zone,c.origin+Math.floor(t))-c.delta:t;
  }
  function next(t,s,interval=720,phase=0) {
    const v=civil(t,s);
    const goal=(Math.floor((v-phase)/interval)+1)*interval+phase;
    let result=t+goal-v;
    if(s?.calendar) {
      for(let i=0;i<3;i++){
        const gap=goal-civil(result,s);
        if (!gap) break;
        result+=gap;
      }
    }
    return Math.max(t+1,result);
  }
  globalThis.ColonyCalendar={attach,civil,next};
})();
