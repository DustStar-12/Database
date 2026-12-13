// Step numbers follow the route. Color measures distance from the nearer endpoint.
const palette=['#ffa638','#20e1fa','#62e9a8','#ba9bff','#ff88b6','#f3e46d','#7faaff'];
export function levelColor(level:number){
  return palette[level]??('hsl('+Math.round((level*137.508+18)%360)+', 90%, 72%)');
}
export function routeLevels(selected:string[],path:string[]){
  if(path.length)return new Map(path.map((id,i)=>[id,i]));
  return selected.length===1?new Map([[selected[0],0]]):new Map<string,number>();
}

export function inwardLevel(index:number,length:number){
  return Math.min(index,length-1-index);
}
export function nodeColor(index:number,length:number){
  return levelColor(inwardLevel(index,length));
}
export function linkColor(step:number,length:number){
  return levelColor(Math.max(inwardLevel(step-1,length),inwardLevel(step,length)));
}
