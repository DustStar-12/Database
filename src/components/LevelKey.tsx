import {levelColor} from '../lib/levels';

export default function LevelKey({length,friends,maxLevel}:{length:number;friends:boolean;maxLevel?:number}){
  const depth=maxLevel??(length?Math.max(friends?1:0,Math.floor((length-1)/2)):1);
  const list=Array.from({length:Math.min(depth+1,6)},(_,i)=>i);
  if(depth>5)list.push(depth);
  return <div className="level-key" aria-label="Links from the closest selected profile">
    {list.map(i=><span key={i} style={{color:levelColor(i)}}>
      {i>6?'… ':''}<i/>{i===0?'Selected':'L'+i}
    </span>)}
  </div>;
}
