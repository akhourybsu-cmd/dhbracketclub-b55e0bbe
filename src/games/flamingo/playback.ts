export const preference='dh:fp:cuts';
export function cutsEnabled(){
  try{return localStorage.getItem(preference)!=='off';}catch{return true;}
}
export function canScreen(){
  return !document.hidden && cutsEnabled() && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches &&
    !(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData;
}
