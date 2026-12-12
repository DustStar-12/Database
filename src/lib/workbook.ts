import ExcelJS from 'exceljs';
import { fields } from './profileImport.ts';
import type { Snapshot } from './offline';

export async function makeWorkbook(db:Pick<Snapshot,'profiles'|'friends'>) {
  const book=new ExcelJS.Workbook();
  book.creator='Citizen Profile Database';
  const names=new Map(db.profiles.map(p=>[p.id,p.fullName]));
  const extraCount=db.profiles.reduce((n,p)=>Math.max(n,JSON.parse(p.additionalSocials||'[]').length),2);
  const extra=Array.from({length:extraCount},(_,i)=>['Extra Platform '+(i+1),'Extra Account '+(i+1)]).flat();
  const headers=['Full Name','Profile ID',...fields.slice(1).map(f=>f.label),...extra,'Version'];
  const sheets=(name:string,columns:string[])=>{
    const sheet=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1,xSplit:2}],properties:{defaultRowHeight:20}});
    sheet.columns=columns.map(h=>({header:h,width:/^Version/.test(h)?19:/ID$/.test(h)?40:/URL|Address|Account|Name|Marks|Profile/.test(h)?34:Math.max(h.length+5,19),
      style:{numFmt:/^(Height|Weight|Model Year|Latitude|Longitude)/.test(h)?'General':'@',font:{name:'Calibri',size:11,color:{argb:'FF133853'}},alignment:{vertical:'middle'}}}));
    sheet.getRow(1).height=29;
    sheet.getRow(1).eachCell((c,i)=>{
      const key=columns[i-1];
      c.fill={type:'pattern',pattern:'solid',fgColor:{argb:/^(Profile ID|Link ID|Version)$/.test(key)?'FF43566A':'FF085969'}};
      c.font={name:'Calibri',bold:true,size:11,color:{argb:'FFFFFFFF'}};
      c.alignment={vertical:'middle',horizontal:'left',indent:1};
      if(key==='Version')sheet.getColumn(i).hidden=true;
    });
    return sheet;
  };
  const profiles=sheets('Profiles',headers);
  for(const p of db.profiles){
    const extras=JSON.parse(p.additionalSocials||'[]');
    profiles.addRow([p.fullName,p.id,...fields.slice(1).map(f=>p[f.key as keyof typeof p]??null),
      ...Array.from({length:extraCount},(_,i)=>[extras[i]?.platform??null,extras[i]?.value??null]).flat(),p.version]);
  }
  const friends=sheets('Friends',['Profile Name','Profile ID','Platform','Friend Name','Account URL','Link ID','Version']);
  for(const f of db.friends) friends.addRow([names.get(f.profileId),f.profileId,f.platform,f.name,f.url,f.id,f.version]);
  for(const ws of [profiles,friends]){
    ws.autoFilter={from:{row:1,column:1},to:{row:Math.max(2,ws.rowCount),column:ws.columnCount}};
    for(let i=2;i<=ws.rowCount;i+=2)ws.getRow(i).eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEAF5F6'}};});
  }
  const notes=sheets('Guide',['Task','How to edit the workbook']);
  notes.getColumn(1).width=27;notes.getColumn(2).width=95;
  for(const line of [
    ['Edit a profile','Keep Profile ID and the hidden Version column with the row. Edit the other cells and import the workbook again.'],
    ['Create a profile','Enter Full Name. Leave Profile ID blank for an automatic ID, or choose a unique ID such as P001 to use on Friends.'],
    ['Add a connection','On Friends, enter the owner’s Profile ID, Platform, Friend Name and Account URL. Leave Link ID blank. Profile Name is for reference.'],
    ['Connect platforms','List each account on its owner’s profile. Use Extra Platform and Extra Account for other networks. Names alone never link profiles.'],
    ['Edit a connection','Keep Link ID and Profile ID. Edit the friend name or account URL and update the platform to match.'],
    ['Keep existing values','Blank cells keep existing values. Removing a row does not remove a record. Clear fields or delete records in the app.'],
    ['Avoid conflicts','Keep all columns together when sorting. Start with a fresh export before each editing round. Review skipped rows after import.'],
    ['Data formats','Enter dates as YYYY-MM-DD. Keep phone numbers, FBIDs and IDs as text. Paste values instead of formulas.'],
    ['Photos and backup','Images stay in the local database. Use Create backup in the app for a full copy including photos.'],
    ['Privacy','This workbook contains unencrypted personal data. Share it only with authorized recipients.']
  ]){
    const r=notes.addRow(line);r.height=40;r.getCell(1).font={name:'Calibri',size:11,bold:true,color:{argb:'FF085969'}};
    r.getCell(2).alignment={vertical:'middle',wrapText:true};
  }
  return book.xlsx.writeBuffer();
}
