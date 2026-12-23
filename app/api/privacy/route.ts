import { spawn } from "node:child_process";
import { join } from "node:path";

export async function POST(req:Request) {
  if(req.headers.get("origin") !== (process.env.KAKAO_ORIGIN || "http://localhost:3000") ||
      req.headers.get("content-type") !== "image/jpeg") return new Response(null,{status:403});
  const bytes = Buffer.from(await req.arrayBuffer());
  if(bytes.length>700000 || bytes.readUInt16BE(0)!==0xffd8) return new Response(null,{status:400});
  if(process.platform!=="darwin") return new Response(null,{status:503});
  const result = await new Promise<string>(resolve=>{
    const command=spawn("/usr/bin/swift",[join(process.cwd(),"app/api/privacy/detect.swift")],
      {timeout:24000,stdio:["pipe","pipe","ignore"],env:{NODE_ENV:process.env.NODE_ENV,PATH:"/usr/bin:/bin",HOME:process.env.HOME}});
    let output="";
    command.on("error",()=>resolve(""));
    command.stdout.on("data",chunk=>output+=chunk);
    command.stdin.on("error",()=>resolve(""));
    command.on("close",code=>resolve(code===0?output:""));
    command.stdin.end(bytes);
  });
  return result ? new Response(result,{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})
    : new Response(null,{status:503});
}
