import http from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ip = "192.168.1.64";
const root = fileURLToPath(new URL("./dist/", import.meta.url));
const types = {js:"application/javascript", html:"text/html", jpg:"image/jpeg", png:"image/png",
  mp3:"audio/mpeg", wav:"audio/wav", glb:"model/gltf-binary", css:"text/css"};
async function manifest() {
  const files = new Map();
  for (const path of await readdir(root,{recursive:true})) {
    const type = types[path.split(".").pop()];
    if (type) files.set("/"+path.split(sep).join("/"), {path:join(root,path),type});
  }
  return files;
}
let files = await manifest();
http.createServer(async (req,res)=>{
  if(!req.socket.remoteAddress.startsWith("192.168.1.") || req.headers.host!==ip+":4173"){
    res.writeHead(403).end(); return;
  }
  if(!["GET","HEAD"].includes(req.method)){res.writeHead(405).end();return}
  const url=req.url.split("?")[0];
  try{
    // A rebuild changes Vite's hashed filenames while this server is live.
    if(req.method==="GET" && (url==="/" || url==="/index.html")) files=await manifest();
    const file=files.get(url==="/"?"/index.html":url);
    if(!file){res.writeHead(404).end();return}
    const data=await readFile(file.path);
    res.writeHead(200,{"Content-Type":file.type,"Content-Length":data.length,"Cache-Control":"no-cache"});
    res.end(data);
  }catch{res.writeHead(404).end()}
}).listen(4173,ip);

