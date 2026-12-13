// Renders the first painted frame from the local vector file. No network, no apps.
const {chromium}=require('playwright-core');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({channel:"msedge",headless:true,args:["--disable-background-networking"]});
 try{
   for(const app of ['codex','dsh']){
     const p=await b.newPage({viewport:{width:1440,height:810}});
     await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
     await p.goto(pathToFileURL(path.resolve('art/'+app+'-intro.svg')).href);
     await p.evaluate(async()=>{
        const svg=document.documentElement;
        svg.setAttribute("width","100%");svg.setAttribute("height","100%");
        svg.pauseAnimations();svg.setCurrentTime(0);
        for(const a of document.getAnimations()){a.pause();a.currentTime=0}
     });
     await p.screenshot({path:'art/'+app+'-first.png'});
     await p.close();
   }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
