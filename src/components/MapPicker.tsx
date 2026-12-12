import { Input } from '@project/components/ui/input';
type Props={address:string;lat:number|null;lng:number|null;onChange:(v:{address?:string;lat:number|null;lng:number|null})=>void};
export default function MapPicker({address,lat,lng,onChange}:Props){
  return <div className="space-y-2"><Input aria-label="Address" placeholder="Address" value={address} onChange={e=>onChange({lat,lng,address:e.target.value})}/>
    <div className="flex gap-2">{(['Latitude','Longitude'] as const).map((label,i)=>
      <Input type="number" step="any" key={label} aria-label={label} placeholder={label} value={(i?lng:lat)??''} onChange={e=>{
        const v=e.target.value===''?null:Number(e.target.value);
        onChange(i?{lat,lng:v}:{lat:v,lng});
      }}/>)}</div></div>;
}
