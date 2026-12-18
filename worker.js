import {entries,Index} from './search.js';
let index;
onmessage=({data})=>{
 const {type,id,q,exact,ids}=data;
 try{
  if(type==='init'){
   index=new Index(entries(data.books,data.figs).list,data.texts);
   postMessage({type:'ready'});
  }else if(type==='search'){
   postMessage({type,id,items:index.search(q,exact)});
  }else{
   postMessage({type,id,items:ids.map(key=>[key,index.snippet(key,q,exact)])});
  }
 }catch(e){postMessage({type:'error',message:e.message});}
};
