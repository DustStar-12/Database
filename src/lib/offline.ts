import { useState } from 'react';
import type { FriendRow } from './friends';

type TextKey = 'fullName'|'motherSName'|'dateOfBirth'|'gender'|'nationality'|'eyeColor'|'hairColor'|'distinguishingMarks'|'phoneNumber'|'emailAddress'|'address'|'facebookProfileUrl'|'fbid'|'instagramHandle'|'xHandle'|'linkedInProfileUrl'|'tikTokUsername'|'youTubeChannel'|'vehicleMake'|'vehicleModel'|'vehicleColor'|'licensePlateNumber'|'registeredOwnerName'|'photoUrl'|'additionalSocials'|'footprintImages';
export type Profile = {id:string;version:string} & Partial<Record<TextKey,string|null>> & Partial<Record<'heightCm'|'weightKg'|'latitude'|'longitude'|'modelYear',number|null>>;
export type Friend = FriendRow & {id:string;profileId:string;version:string};
export type Snapshot = {profiles:Profile[]; friends:Friend[]; revision:number;file:string};
export async function request<T>(action:string, payload:unknown={}):Promise<T> {
  const response=await fetch('/db/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const value=await response.json();
  if(!response.ok) throw Error(value.error || 'Database action failed.');
  return value;
}
export const snapshot=()=>request<Snapshot>('snapshot');
export const saveProfile=(payload:unknown)=>request<{id:string;added:number;skipped:number}>('save',payload);
export const deleteProfile=(payload:{id:string})=>request('remove',payload);
export function useUpload(){
  const [isUploading,set]=useState(false);
  async function upload(file:File){
    if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)||file.size>8*1024*1024)throw Error('Use a local JPEG, PNG, GIF or WebP up to 8 MB.');
    set(true);
    try{
      return await new Promise<{url:string}>((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve({url:String(reader.result)});
        reader.onerror=reject;
        reader.readAsDataURL(file);
      });
    }finally{set(false);}
  }
  return {isUploading,upload};
}
