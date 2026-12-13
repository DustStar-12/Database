import type {Network} from './network';

export type GeoPoint={id:string;x:number;y:number};
export function locations(net:Network){
  const points=new Map<string,GeoPoint>();
  for(const [id,{profile:p}] of net.people){
    if(p?.latitude==null||p.longitude==null||!Number.isFinite(p.latitude)||!Number.isFinite(p.longitude)||
      Math.abs(p.latitude)>90||Math.abs(p.longitude)>180)continue;
    points.set(id,{id,x:p.longitude,y:p.latitude});
  }
  return points;
}

export function frame(points:GeoPoint[],width:number,height:number){
  let left=180,right=-180,bottom=90,top=-90;
  for(const {x,y} of points){
    left=Math.min(left,x);right=Math.max(right,x);
    bottom=Math.min(bottom,y);top=Math.max(top,y);
  }
  const x=(left+right)/2,y=(top+bottom)/2,aspect=Math.max(.1,Math.cos(y*Math.PI/180));
  return {x,y,aspect,scale:Math.min(Math.max(1,width-90)/(Math.max(.005,right-left)*aspect),Math.max(1,height-100)/Math.max(.005,top-bottom))};
}
export function distanceToLine(x:number,y:number,a:GeoPoint,b:GeoPoint){
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.min(1,Math.max(0,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
}
