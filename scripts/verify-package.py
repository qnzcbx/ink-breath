"""实际打包、检查清单、安装到独立消费方并构建；不使用源码 alias。"""
from pathlib import Path
import subprocess, os, json, tarfile

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/package-verification'
OUT.mkdir(parents=True, exist_ok=True)
PNPM='pnpm.cmd' if os.name=='nt' else 'pnpm'
def run(*args,cwd=ROOT):
    subprocess.run([PNPM,*args],cwd=cwd,check=True)

packages=ROOT/'artifacts';packages.mkdir(exist_ok=True)
run('pack','--pack-destination',str(packages))
version=json.loads((ROOT/'package.json').read_text(encoding='utf-8'))['version']
archive=packages/f'ink-breath-{version}.tgz'
with tarfile.open(archive) as package:
    names=package.getnames()
    assert all(n in ('package/package.json', 'package/README.md') or n.startswith('package/dist/') for n in names),names
    meta=json.load(package.extractfile('package/package.json'))
    for name,value in meta['exports'].items():
        for target in ([value] if isinstance(value,str) else value.values()):
            assert 'package/'+target.removeprefix('./') in names,(name,target)
    assert b'from "vue"' not in package.extractfile('package/dist/index.js').read()
    assert b'from "vue"' in package.extractfile('package/dist/vue.js').read()

# 普通本地 tgz 安装，明确禁用 workspace 链接。
consumer=ROOT/'examples/vue-consumer'
consumer_package=consumer/'package.json'
consumer_meta=json.loads(consumer_package.read_text(encoding='utf-8'))
consumer_meta['dependencies']['ink-breath']=f'file:../../artifacts/{archive.name}'
consumer_package.write_text(json.dumps(consumer_meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
run('install',cwd=consumer)
run('build',cwd=consumer)
installed=consumer/'node_modules/ink-breath/package.json'
assert json.loads(installed.read_text())['version']==version
assert (consumer/'node_modules/ink-breath/dist/vue.css').is_file()

# 单独的无 Vue 消费方，证明核心入口不要求解析 Vue。
core=OUT/'core-consumer';core.mkdir(exist_ok=True)
(core/'package.json').write_text(json.dumps({'name':'ink-core-consumer','private':True,'type':'module','packageManager':'pnpm@10.11.0','dependencies':{'ink-breath':'file:'+archive.as_posix()}}),encoding='utf-8')
run('install','--force',cwd=core)
assert not (core/'node_modules/vue').exists()
# 阻止 Node 沿父目录找到开发用 Vue，确保没有被祖先 node_modules 掩盖的隐式依赖。
(core/'forbid-vue.mjs').write_text("export async function resolve(name, context, next) { if(name==='vue'||name.startsWith('vue/')) throw Error('Core must not load Vue'); return next(name,context); }",encoding='utf-8')
subprocess.run(['node','--loader','./forbid-vue.mjs','--input-type=module','-e',"import {InkEngine} from 'ink-breath'; if(typeof InkEngine!=='function')throw Error('Missing Core export'); console.log('Core import with Vue forbidden: passed')"],cwd=core,check=True)
(OUT/f'package-{version}.json').write_text(json.dumps({'archive':str(archive.relative_to(ROOT)),'files':names,'consumerTypecheck':'passed','consumerBuild':'passed','coreWithoutVue':'passed','sourceAliases':False},ensure_ascii=False,indent=2),encoding='utf-8')
