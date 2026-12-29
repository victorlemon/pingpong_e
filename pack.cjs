// Create a portable file for solo practice or direct connections.
const fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/dist/'+f,'utf8');
const data=f=>'data:image/webp;base64,'+fs.readFileSync(__dirname+'/dist/'+f).toString('base64');
const content=read('index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css').replace(/cover\.webp/g,()=>data('cover.webp'))+'</style>')
 .replace('src="hall.webp"',()=>'src="'+data('hall.webp')+'"')
 .replace(/<script src="([a-z]+\.js)"><\/script>/g,(_,f)=>'<script>'+read(f)+'</script>');
fs.writeFileSync(process.argv[2]||'SPIN-Duo-3.2.1.html',content);

