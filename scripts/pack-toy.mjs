import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync, unzipSync } from 'fflate'
import { loadEnv } from 'vite'

const files = {}
const dir = 'dist-toy'
for(const name of readdirSync(dir,{recursive:true,withFileTypes:true})) {
  if (!name.isFile()) continue
  const path = join(name.parentPath, name.name).replaceAll('\\','/').slice(dir.length+1)
  if (!/^(index\.html|favicon\.svg|assets\/[\w-]+\.(css|js)|img\/chess\/[\w-]+\.svg)$/.test(path))
    throw Error('投稿包中有未识别的文件 '+path)
  files[path] = readFileSync(join(dir,path))
}
const zip = zipSync(files,{level:9})
const output = unzipSync(zip)
if (!output['index.html'] || Object.keys(output).length !== Object.keys(files).length)
  throw Error('ZIP 入口或文件数量校验失败')
for (const [key,buffer] of Object.entries(files)) {
  if (!buffer.equals(output[key])) throw Error('ZIP 校验失败 '+key)
}
const html = files['index.html'].toString()
for(const [,url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (!url.startsWith('./') || !output[url.slice(2)]) throw Error('不支持的静态资源路径 '+url)
}
mkdirSync('release',{recursive:true})
const online = !!loadEnv('toy',process.cwd()).VITE_ROOM_URL?.trim()
const target = 'release/qige-toy'+(online?'-online':'')+'.zip'
writeFileSync(target,zip)
console.log(target,Math.ceil(zip.length/1024)+' KiB',online?'已配置联机服务':'同屏 + AI 版')
