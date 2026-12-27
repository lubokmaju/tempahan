/* node bina.cjs : satukan sumber/ menjadi index.html yang dihidang oleh GitHub Pages */
const fs=require('fs'),D=__dirname+'/',b=f=>fs.readFileSync(D+f,'utf8'),g=n=>'data:image/webp;base64,'+fs.readFileSync(D+'sumber/gambar/'+n+'.webp').toString('base64');
const G=['rak','polo','polo-panjang','pendek','panjang','seluar','tali','tag','kosong','lencana',...['ruby','sapphire','emerald','zircon'].flatMap(r=>[r+'-pendek',r+'-panjang'])];
const bina=url=>b('sumber/index.html').replace('__LENCANA__',()=>g('lencana')).replace('__GAMBAR__',()=>G.map(n=>`'${n}':'${g(n)}'`).join(',')).replace('__IKON__',()=>b('sumber/ikon.txt').trim().replace(/,$/,'')).replace('__URL__',()=>url);
/* server dipaksa jalan di Singapura, sebelah pangkalan data, supaya cepat */
module.exports=bina;
if(require.main===module){fs.writeFileSync(D+'index.html',bina('https://tuejvxxkxubqhzszmhzb.supabase.co/functions/v1/panggil?forceFunctionRegion=ap-southeast-1'));console.log('index.html',fs.statSync(D+'index.html').size)}
