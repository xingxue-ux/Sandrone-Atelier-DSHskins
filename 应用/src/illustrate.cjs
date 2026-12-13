// 只使用 src 里的角色、字形与动效重建启动图和图标，不依赖字体文件或旧版预览稿。
const fs=require('node:fs'),path=require('node:path'),{Resvg}=require('@resvg/resvg-js');
const introOnly=process.argv.includes('--intro-only');
const source=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const output=(file,data)=>fs.writeFileSync(path.join(__dirname,'..',file),data);
for(const folder of introOnly?['art']:['art','icons']) {
  fs.mkdirSync(path.join(__dirname,'..',folder),{recursive:true});
}
let defs='',pi=Math.PI,round=x=>Math.round(x*100)/100;
const p=(d,f='none',s='',w=1,a='')=>'<path d="'+d+'" fill="'+f+'" '+(s?'stroke="'+s+'" stroke-width="'+w+'" ':'')+a+'/>',
l=(d,s,w=1,a='')=>p(d,'none',s,w,a),
el=(x,y,a,b,f='none',s='',w=1,t='')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+f+'" '+(s?'stroke="'+s+'" stroke-width="'+w+'" ':'')+t+'/>',
c=(x,y,r,...opt)=>el(x,y,r,r,...opt),rect=(x,y,w,h,r,f,s='',sw=1,t='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+f+'" '+(s?'stroke="'+s+'" stroke-width="'+sw+'" ':'')+t+'/>',
g=(a,body)=>'<g '+a+'>'+body+'</g>',id=(a,b)=>g('id="'+a+'"',b),tr=(v,b,a='')=>g('transform="'+v+'" '+a,b),
at=(x,y,b,s=1,r=0)=>tr('translate('+x+' '+y+') rotate('+r+') scale('+s+')',b),
rot=(a,b)=>tr('rotate('+round(a)+')',b),op=(v,b)=>g('opacity="'+v+'"',b),
mirror=b=>b+tr('scale(-1 1)',b),repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join(''),
use=(x,y,v,s=1,r=0)=>at(x,y,'<use xlink:href="#'+v+'"/>',s,r),
url=v=>'url(#'+v+')',
grad=(n,st,dir='x2="0%" y2="100%"',rad=false)=>{let k=rad?'radialGradient':'linearGradient';defs+='<'+k+' id="'+n+'" '+dir+'>'+st.map((v,i)=>{let [cl,a=1,t=i/(st.length-1)]=v.split(' ');return '<stop offset="'+round(100*t)+'%" stop-color="'+cl+'" stop-opacity="'+a+'"/>'}).join('')+'</'+k+'>';return url(n)},
rad=(n,st,dir='')=>grad(n,st,dir,true),
clip=(n,body)=>{defs+='<clipPath id="'+n+'">'+body+'</clipPath>';return 'clip-path="url(#'+n+')"'},
poly=(n,r,fn)=>'M'+repeat(n,i=>{let a=2*pi*i/n,t=fn?fn(i):r;return round(t*Math.sin(a))+' '+round(-t*Math.cos(a))+' '})+'Z',
svg=(w,h,b,title)=>'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" stroke-linecap="round" stroke-linejoin="round"><title>'+title+'</title><defs>'+defs+'</defs>'+b+'</svg>';
const wine='#882F3A',wood='#422A2C',dark='#302128',umber='#7A5451',pen='#965B44',tawny='#A6763D',saffron='#EAB34F',green='#557D65',bl='#4369AE';
const sans='Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif',ser='Garamond, Georgia, Times New Roman, serif',cn='STSong, SimSun, Songti SC, serif',mono='Consolas, monospace';
const txt=(x,y,msg,size,f=wood,face=sans,w=400,spacing=0,anchor='start',extra='')=>'<text x="'+x+'" y="'+y+'" fill="'+f+'" font-family="'+face+'" font-size="'+size+'" font-weight="'+w+'" letter-spacing="'+spacing+'" text-anchor="'+anchor+'" '+extra+'>'+msg+'</text>',
mid=(x,y,m,z,...args)=>txt(x,y,m,z,...args,'middle'),
spark=(x,y,r,col)=>at(x,y,p('M0 -12Q1 -1.4 8 0Q1 1.4 0 12Q-1 1.4 -8 0Q-1 -1.4 0 -12Z',col),r/12),
dia=(x,y,r,col)=>at(x,y,p('M0 -10L7 0L0 10L-7 0Z',col),r/10);
const original=source('portrait.svg');
const layers=original.match(/<defs>([\s\S]*?)<\/defs>([\s\S]+)<\/svg>\s*$/);
if(!layers || !layers[2].includes('<g id="sandrone"')) throw new Error('portrait.svg 缺少角色或渐变图层');
defs+=layers[1];
const portrait=layers[2];
const brass=grad('brass',['#966038','#F2B953','#FFE9A5','#B97436','#EBC379','#AC6F35'],'x1="0" y1="0" x2="0.4" y2="1"'),
gold='#BB8749',gold2='#DFB873',coal='#492A29',porc='#FFFBF2',haze=rad('halo',['#FFFDF3','#FFF3A0 .5','#FBAB67 0']),
silk=grad('silk',['#86182D','#C62C39','#FF674E','#891329'],'x2=".7" y2="1"'),
jewel=grad('ruby',['#5F0B1C','#C91D3A','#FF6248']),
sapphire=grad('blueJewel',['#1A2847','#456FAD','#7ACADB']);
const cl=(n,b)=>g('class="'+n+'"',b),ref=(n)=>'<use xlink:href="#'+n+'"/>',classp=(d,k,f,sw=1)=>l(d,f,sw,'pathLength="1" class="'+k+'"');
function gear(d,spokes=6,fill=brass,thin=false){
let outer=p(poly(d*4,0,i=>[91,100,100,91][i%4])+' M -83 0 A83 83 0 1 1 83 0 A83 83 0 1 1 -83 0Z',thin?'none':fill,fill,thin?1:.55,'fill-rule="evenodd"');
let spokeset=repeat(spokes,i=>rot(i*360/spokes,p('M-16 -84 C-3 -77 -4 -42 -8 -33 L-16 -22 L16 -22 L8 -33 C4 -42 3 -77 16 -84 L7 -84 L0 -69 L-7 -84Z',thin?'none':fill,fill,thin?1:.5)+c(0,-87,1.8,thin?fill:porc)));
return outer+c(0,0,79,'none',fill,1.2)+spokeset+c(0,0,24,'none',fill,thin?1:5)+c(0,0,17,'none',fill,1.5)+c(0,0,6,fill)}
function ruby(ds=false){return p('M0 -14L10 -2L7 7L0 13L-7 7L-10 -2Z',ds?sapphire:jewel,brass,2.5)+p('M-1 -10L-8 -2L-5 5L-4 -2Z','#FFEED8')+spark(4,4,4,'#FFF9C9')}
function wind(ds=false){return mirror(p('M0 -8C-18 -29 -47 -31 -47 -10C-47 4 -31 11 -17 3L-8 11H0ZM-11 -7C-45 14 -51 -28 -25 -17Q-18 -15 -11 -7Z',brass,'#9B6236',.8,'fill-rule="evenodd"')+l('M-6 -5Q-28 -31 -42 -16','#FFF2BA',1.4))+rect(-5,4,10,41,1,brass)+rect(-12,11,24,5,1,brass)+c(0,-4,11,coal,brass,2)+at(0,-4,ruby(ds),.64)}
function cup(ds,logo=true){
let a=ds?'#23537C':'#892B39';
return p('M30 -10C65 -33 65 11 30 14Q22 16 21 21L20 8Q48 3 48 -7Q48 -16 32 -2Z',brass,'#99582B',1.1)+
p('M-38 -16Q-36 25 -12 25L-12 30H13V25Q36 24 38 -16Z',porc,brass,2.4)+p('M-36 -10Q0 -4 36 -10Q34 25 0 24Q-34 25 -36 -10Z',a)+
l('M-27 -2Q-24 12 -16 16M-46 29Q-12 40 44 29M-36 33Q0 45 38 33',brass,2.4)+el(0,-16,38,5,porc,brass,1.6)+el(0,-15,32,2.8,'#E0A05E')+
(logo?(ds?p('M-14 0Q0 -1 0 8Q2 -4 15 -5Q11 1 11 4Q10 8 3 8L0 16Q-1 8 -6 8Q-11 8 -14 0Z',porc)+spark(0,-3,4,porc):l('M-10 -1L-2 6L-10 13M3 13H13',porc,3.2)):spark(0,7,10,porc))}
function sello(ds){
let a=ds?'#34587A':'#8F3440';
return at(0,-71,wind(ds),.83)+c(0,0,69,porc,brass,2)+c(0,0,65,'none',brass,1.3)+
cl('rim',repeat(56,i=>rot(i*360/56,l('M0 -61V'+(i%7?'-59':'-54'),i%7?gold:a,i%7?1.15:2))))+
at(-4,7,cup(ds),.9)+at(0,-31,gear(12,4,brass),.14)+
mirror(l('M-71 0H-135M-74 -6L-87 0L-74 6',brass,1.6)+dia(-108,0,5,a)+spark(-146,0,10,gold))+
at(0,72,ruby(ds),.8)}
function gauge(){
return c(0,0,176,'none',gold2,1)+c(0,0,181,'none',gold2,1.3)+c(0,0,156,'none',gold2,1)+
repeat(84,i=>rot(i*360/84,l('M0 -171V'+(i%7?-167:-157),gold,i%7?1:2)))+
repeat(12,i=>rot(i*30,mid(0,-132,['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][i],15,gold,ser,600,1)))}
defs+=id('large-cog',gear(28,8,'#C3904F',true))+id('small-cog',gear(16,5,brass))+id('dial',gauge());
const silhouette='M182 1050L228 994L213 953Q215 934 283 912L273 876Q275 859 375 853L394 853L369 796Q356 780 365 755Q351 738 372 719Q367 695 406 678L423 664L435 664Q446 631 460 651Q479 649 486 664L486 659Q548 644 673 659L681 666L660 742L653 759L672 726Q694 690 700 585Q673 608 661 582Q627 581 629 527Q661 551 677 523Q648 525 618 500Q587 498 582 467C568 438 602 407 617 377L624 362Q608 347 621 330L617 302L625 280Q603 237 611 221L653 197Q672 180 694 193C655 164 699 69 721 42Q759 47 834 76Q840 19 976 -9Q1043 69 1054 124Q1096 94 1126 103L1162 88Q1216 119 1205 184Q1231 208 1222 248Q1267 253 1270 309Q1297 346 1264 389Q1267 460 1183 507L1121 523Q1101 606 1072 611L1090 578Q1044 638 1008 639Q992 682 947 677L942 684Q999 669 990 705Q1022 696 1038 712L1018 747Q1094 753 1057 786Q1071 817 1061 866Q1097 837 1157 910L1115 962L1101 1040Z';
const cut='M731 607L752 623L802 625L767 651L782 701Q742 685 703 717Q721 663 731 607ZM475 799L493 782L544 827L519 835L517 879L472 859Z';
defs+='<clipPath id="cut"><path clip-rule="evenodd" d="'+silhouette+cut+'"/></clipPath>';
const facecol='#FCDED0';
function lids(){
return p('M675 405Q699 417 710 404L724 407L742 421L755 450L755 484L714 480L698 459L692 424Z M820 469Q859 440 897 455L928 472L942 493L921 512L902 526L850 521Z',facecol)+
p('M672 403L696 409L729 413Q710 404 692 404Z M673 404L688 430L699 453L696 425Z','#774233')+
p('M694 427Q727 438 747 470Q700 460 694 427 M840 478Q902 469 928 489Q900 519 843 496','#F6C7B9')+
p('M681 428L695 434Q719 464 750 467Q728 477 697 453L687 451L693 447ZM837 488Q906 503 927 482L945 487Q935 488 918 501L926 501Q895 516 837 488Z','#451D27')+
l('M706 435Q726 448 743 454M849 481Q889 490 910 481M714 462L711 466M895 504L896 509M905 504L910 508','#9F5B52',1.2)}
function halfway(){
return p('M679 408L714 407Q748 423 751 458Q727 443 700 437L690 419ZM826 472Q861 443 901 462L939 488L928 499Q884 480 838 481Z','#FAD2C1')+
p('M682 417L692 419Q724 425 751 457Q723 437 698 439Z M829 482Q862 458 921 483L948 491L926 504Q880 475 829 482','#421C24')}

const linepaths=[
'M228 993L213 955Q218 932 277 917L273 877Q313 847 394 858L365 760Q354 740 374 720Q371 696 392 688Q408 676 430 666C443 628 472 658 485 661Q589 640 673 660Q674 683 648 755L666 776L694 882L696 920Q753 893 748 928Q820 896 851 954',
'M697 193C659 152 701 66 721 42Q801 54 835 78C837 36 899 13 976 -8C1012 41 1053 74 1056 130Q1112 89 1127 104L1161 88Q1212 119 1204 184Q1235 207 1220 249Q1268 261 1266 310Q1298 332 1261 397Q1251 483 1174 505',
'M222 1040L225 991M663 310C708 192 792 134 850 170Q885 155 926 191M860 178C875 276 829 397 794 450M843 570Q954 643 1070 585Q1042 632 1013 633Q997 683 946 677Q1005 668 988 704Q1021 697 1039 712L1016 745Q1093 755 1058 788Q1074 807 1062 870Q1102 842 1157 910L1103 978',
'M845 173Q740 212 692 263Q658 311 628 385C585 449 592 512 697 516Q666 572 634 535Q627 598 700 568M693 519Q696 540 746 615Q751 632 818 618L873 605 M862 175Q864 283 744 331L690 339M695 431Q727 467 748 467 M840 492Q894 514 941 486M747 558L776 569',
'M485 661Q565 677 673 661 M450 676Q469 652 487 684L512 746M626 781L518 726Q499 699 595 729L661 765M487 759L611 811M485 741L427 704L390 720M529 1014L602 988M692 780Q714 742 783 700L769 654L810 625M757 921Q854 751 897 629'];
function outline(){
  const detailed=portrait.match(/<path[^>]+>/g).filter(t=>t.length>570 && t.length<6000 && /fill="#[23456789A][0-9A-F]{5}"/.test(t));
  return detailed.map(s=>classp(s.match(/ d="([^"]+)"/)[1],'etched','#99502C',1.2)).join('')+
   classp(silhouette,'etched','#CEA350',1.3);
}
function head(){
return g('clip-path="url(#cut)"',portrait)+
g('class="half" opacity="0"',halfway())+g('class="eyesClosed" opacity="0"',lids())+
cl('lightEyes',el(726,454,1.8,2,'white')+spark(732,456,4,'white')+spark(895,497,6,'white'))+
cl('saucer',el(580,660,93,7,'none','#FFEFAD',1.2)+spark(512,665,6,'white')+spark(658,661,7,porc))+
at(780,753,cl('pin',c(0,0,32,haze)+spark(0,0,12,'#FFF8B6')),1,-29)}
function steam(){
return at(571,649,repeat(3,i=>cl('steam s'+i,classp(['M-14 0C33 -59 -75 -74 -26 -132Q2 -163 -26 -181','M17 4C70 -53 -43 -87 14 -137C40 -161 77 -120 49 -108Q35 -100 32 -117','M-53 -4Q-24 -29 -51 -57C-120 -124 -23 -149 -61 -190'][i],'vapour',i===1?'#C18A4D':'#DBA86D',[2.2,2.7,1.4][i]))))}
function ribbon(){
return id('saint-ribbons',p('M1135 457C1324 726 1442 354 1660 496L1660 530C1468 363 1320 753 1130 474Z',silk,'#AD2636',1.35)+
p('M1079 547C1217 866 1540 604 1670 858L1679 884C1509 640 1217 905 1061 547Z',silk,'#A73235',1.5)+
p('M1112 470Q1250 760 1391 748L1382 762L1391 778C1264 757 1193 684 1112 470Z',silk,'#AD2636',1)+at(1385,762,p('M-5 -13L11 -12L21 0L11 13L-5 13L8 0Z',brass,'#A46843',1)+dia(13,0,6,wine),1,8))}
function frame(ds){
let keyC=ds?'#567BA1':'#B65847',met=ds?'#7194AB':'#BB8749';
let bg=grad(ds?'sMist':'cMist',ds?['#EEF6F9','#FFFCF6','#FFFDF7','#DEEFF7']:['#FFF5DB','#FFFDF7','#FFFCF6','#FBEAC9'],'x1="0" y1="1" x2="1" y2="0"');
let inner=at(1140,431,cl('slower',c(0,0,397,'none',gold2,1.2)+c(0,0,405,'none',gold2,4)+c(0,0,412,'none',met,1)+
repeat(120,i=>rot(i*3,l('M0 -420V'+(i%10?-427:-451),met,i%10?1:2.5)))+
repeat(12,i=>rot(i*30,spark(0,-442,14,met))))+c(0,0,453,'none',gold2,1)+c(0,0,482,'none',gold2,1.4));
let hanging=(x,y,s)=>at(x,y,l('M0 0V-600',gold,1.35)+dia(0,-37,6,met)+c(0,-19,4,porc,gold,2)+at(0,0,ruby(ds),1.3)+dia(0,24,5,met),s);
return id('porcelain',rect(0,0,1600,900,0,bg)+op(.1,at(1220,508,cl('slow',use(0,0,'large-cog',5.6))))+op(.5,inner)+
op(.12,at(36,887,cl('cw',use(0,0,'large-cog',2.5)))+at(278,722,cl('ccw',use(0,0,'small-cog',1.21)))+
at(1479,139,cl('ccw',use(0,0,'small-cog',1.85)))+at(1561,385,cl('cw',use(0,0,'large-cog',.82))))+
op(.56,l('M0 463 Q244 41 676 -58 M0 483Q248 52 717 -57 M617 -85C527 411 707 487 566 945 M632 -82C541 411 729 485 583 950',gold2,.92))+
op(.16,at(60,849,ref('dial'),1.69))+op(.86,hanging(75,151,1)+hanging(106,64,.68)+hanging(1540,233,.88))+
op(.66,spark(587,176,15,met)+spark(1447,335,9,met)+spark(537,661,11,met)+spark(208,146,7,met))+
op(.76,l('M133 34H604M34 100V359M1501 33H1338M1567 256V565M27 626V835H215',gold2,1))+dia(122,34,6,met)+dia(616,34,5,keyC)+dia(34,88,6,met)+dia(34,371,5,keyC)+dia(1509,33,5,met)+dia(1331,33,5,keyC)+
at(1265,169,op(.23,c(0,0,38,'none',gold,1)))+
(ds?op(.3,repeat(4,i=>l('M-34 '+(640+i*18)+' Q209 '+(467+i*15)+' 407 '+(672+i*6)+'T880 529','#8EBAD0',1.3))):''))}
function littleSun(){
return at(1540,888,op(.8,repeat(18,i=>rot(i*20,p('M0 -26Q-21 -71 1 -97Q21 -76 0 -26Z',i%2?'#FFDA6C':'#FFE597','#E5B753',1)))+c(0,0,30,'#C78E45')+repeat(80,i=>rot(i*137.5,c(Math.sqrt(i)*3,0,1.2,'#FFDA6C')))+cl('cw',use(0,0,'small-cog',.43))),1.32)}
function art(){
return id('model',at(380,41,cl('ribbons',ribbon())+cl('figure',head())+cl('vapours',steam())+at(581,663,cl('tealight',c(0,0,150,haze)+spark(0,0,24,porc)))+cl('traces',g('clip-path="url(#cut)"',cl('fineInk',outline()))+linepaths.map(s=>classp(s,'inkline','#AF7140',2.1)).join('')), .84))}
function lettering(name){
  const group=source('lettering/'+name+'.svg').match(/^<svg\b[^>]*>([\s\S]+)<\/svg>\s*$/);
  if(!group) throw new Error('字形文件格式有误：'+name+'.svg');
  return group[1].trim();
}
function words(ds){
const name=ds?'dsh':'codex';
return at(379,428,cl('inscription',lettering('sandrone'))+cl('wordmark',lettering(name))+
cl('signature',at(0,ds?122:80,mirror(l('M14 0H121',gold,1)+dia(131,0,4,gold)+dia(28,0,3,gold))+spark(0,0,10,ds?bl:wine))+at(0,ds?-3:0,lettering(name+'-tea'))))}
function centerpiece(ds){
return at(379,224,cl('flight',cl('arrive',cl('wake',c(0,0,176,haze))+cl('orbits',ref('dial')+at(0,0,cl('cw',ref('large-cog')),1.25))+
cl('enamel',sello(ds))+g('class="unwind"',at(0,-72,cl('winder',wind(ds)),.83)))))}
function lower(ds){
return at(1441,763,op(.89,c(0,0,76,porc,gold2,1.4)+at(0,0,cl('ccw',ref('small-cog')),.74)+c(0,0,48,porc,gold2,1.1)+at(0,0,cl('pendulum',wind(ds)),.69,-28)))+
at(1349,862,op(.7,at(0,0,cl('cw',ref('small-cog')),.65)))+littleSun()}
function motes(ds){
return cl('specks',repeat(26,i=>at((113+i*211)%1548,(9+i*353)%881,cl('speck sp'+i%5,spark(0,0,3+(i*23)%9,i%4?'#EABF71':ds?'#6693BB':'#C46754')))))}
function orbit(ds){let a=ds?'#4497C2':'#C89042';return at(1100,447,cl('springs',repeat(ds?3:2,i=>rot(i*133,l('M-413 0A413 413 0 0 1 -24 -412',a,1.8)+at(-24,-412,spark(0,0,18,porc)+c(0,0,20,haze))+c(-435,-10,4,a)+l('M-449 -11A449 449 0 0 1 -324 -310',gold,1.6)))))}
let base=defs;
function page(ds){
defs=base;let poster=frame(ds)+cl("hands",lower(ds))+motes(ds)+orbit(ds)+art()+words(ds)+centerpiece(ds);
return svg(1600,900,poster,ds?'DeepSeek Harness · 午后茶歇':'Codex · 午后茶歇')}
function iconFile(s,name){
let a=svg(200,200,at(100,100,s),'茶会工坊');
output('icons/'+name+'.svg',a);
let dims=[16,24,32,48,64,96,128,256],b=Buffer.alloc(6+dims.length*16),pos=b.length;b.writeUInt16LE(1,2);b.writeUInt16LE(dims.length,4);
let arr=dims.map((z,i)=>{let img=new Resvg(a,{fitTo:{mode:'width',value:z}}).render().asPng(),k=6+i*16;b[k]=b[k+1]=z%256;b.writeUInt16LE(1,k+4);b.writeUInt16LE(32,k+6);b.writeUInt32LE(img.length,k+8);b.writeUInt32LE(pos,k+12);pos+=img.length;return img});
output('icons/'+name+'.ico',Buffer.concat([b,...arr]))}
const timeline=source('motion.css');
for(let ds of [false,true]){
let s=page(ds),k=ds?'dsh':'codex';
let flat=s.replace(/<g class="(?:orbits|unwind|traces|wake|springs|tealight)">/g,m=>m.replace('>',' opacity="0">'));
if(!introOnly)output('art/'+k+'.svg',flat);
let moving=s.replace('<svg ','<svg class="'+k+'" ').replace('<defs>','<style>'+timeline+'</style><g id="preview"/><defs>');
output('art/'+k+'-intro.svg',moving);
if(!introOnly)iconFile(rect(-96,-96,192,192,49,ds?'#1F4267':wine)+at(0,0,gear(16,6,brass),.84)+c(0,0,62,porc,brass,2)+at(-5,5,cup(ds),1.09)+spark(0,-37,13,ds?bl:wine),k)}
