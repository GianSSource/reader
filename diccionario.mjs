import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {writeFileSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
const url='https://kaikki.org/eswiktionary/Espa%C3%B1ol/kaikki.org-dictionary-Espa%C3%B1ol.jsonl'
const child=spawn('curl.exe',['-fsSL','--compressed',url],{windowsHide:true,stdio:['ignore','pipe','inherit']})
const exit=new Promise(r=>child.on('exit',r))
const words=new Map()
let n=0
for await(const line of createInterface({input:child.stdout,crlfDelay:Infinity})){
 if(!line)continue
 const row=JSON.parse(line)
 if(!n++)console.log(line.slice(0,480))
 if(n%50000===0)console.log(n,words.size)
 if(!row.word||row.lang_code!=='es')continue
 const senses=(row.senses||[]).flatMap(s=>s.glosses||[]).filter(s=>s&&s.length<850)
 if(!senses.length)continue
 const key=row.word.normalize('NFC').toLowerCase()
 const previous=words.get(key)||[]
 if(previous.length<5)words.set(key,[...new Set([...previous,...senses])].slice(0,5))
}
if(await exit||words.size<25000)throw Error('Descarga incompleta')
mkdirSync('public',{recursive:true})
const shards=Array.from({length:64},()=>Object.create(null))
for(const [key,values] of words){
 const id=[...key].reduce((n,c)=>(n*31+c.charCodeAt(0))%64,0)
 shards[id][key]=values
}
mkdirSync('public/lexico',{recursive:true})
shards.forEach((s,i)=>writeFileSync('public/lexico/'+i+'.bin',gzipSync(JSON.stringify(s))))
console.log('Entradas:',words.size)
