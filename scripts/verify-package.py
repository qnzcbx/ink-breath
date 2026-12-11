"""实际打包、检查清单、安装到独立消费方并构建；不使用源码 alias。"""
from pathlib import Path
import subprocess, os, json, tarfile, shutil

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/package-verification'
OUT.mkdir(parents=True, exist_ok=True)
PNPM='pnpm.cmd' if os.name=='nt' else 'pnpm'
def run(*args,cwd=ROOT):
    subprocess.run([PNPM,*args],cwd=cwd,check=True)

# 保留 artifacts 下的原版发布包，验收构建使用独立产物和消费者。
packages=OUT
run('pack','--pack-destination',str(packages))
version=json.loads((ROOT/'package.json').read_text(encoding='utf-8'))['version']
archive=packages/f'ink-breath-{version}.tgz'
with tarfile.open(archive) as package:
    names=package.getnames()
    assert all(n in ('package/package.json', 'package/README.md', 'package/LICENSE')
               or n.startswith(('package/dist/', 'package/src/fonts/')) for n in names), names
    fonts = ('ma-shan-zheng.woff2', 'allura.woff2')
    for font in fonts:
        assert package.extractfile(f'package/src/fonts/{font}').read(4) == b'wOF2'
    for license in ('OFL-MaShanZheng.txt', 'OFL-Allura.txt'):
        assert b'SIL OPEN FONT LICENSE' in package.extractfile(f'package/src/fonts/{license}').read()
    meta=json.load(package.extractfile('package/package.json'))
    for name,value in meta['exports'].items():
        for target in ([value] if isinstance(value,str) else value.values()):
            assert 'package/'+target.removeprefix('./') in names,(name,target)
    assert b'from "vue"' not in package.extractfile('package/dist/index.js').read()
    assert b'from "vue"' in package.extractfile('package/dist/vue.js').read()

# 普通本地 tgz 安装，明确禁用 workspace 链接。
consumer=OUT/'vue-consumer'
shutil.copytree(ROOT/'examples/vue-consumer', consumer, dirs_exist_ok=True,
                ignore=shutil.ignore_patterns('node_modules', 'dist', 'pnpm-lock.yaml'))
consumer_package=consumer/'package.json'
consumer_meta=json.loads(consumer_package.read_text(encoding='utf-8'))
consumer_meta['dependencies']['ink-breath']=f'file:../{archive.name}'
consumer_package.write_text(json.dumps(consumer_meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
run('install','--force',cwd=consumer)
run('build',cwd=consumer)
installed=consumer/'node_modules/ink-breath/package.json'
assert json.loads(installed.read_text())['version']==version
assert (consumer/'node_modules/ink-breath/dist/vue.css').is_file()
for font in fonts:
    assert list((consumer/'dist/assets').glob(f'{font[:-6]}-*.woff2')), font

# 单独的无 Vue 消费方，证明核心入口不要求解析 Vue。
core=OUT/'core-consumer';core.mkdir(exist_ok=True)
(core/'package.json').write_text(json.dumps({'name':'ink-core-consumer','private':True,'type':'module','packageManager':'pnpm@10.11.0','dependencies':{'ink-breath':'file:'+archive.as_posix()}}),encoding='utf-8')
run('install','--force',cwd=core)
assert not (core/'node_modules/vue').exists()
# 阻止 Node 沿父目录找到开发用 Vue，确保没有被祖先 node_modules 掩盖的隐式依赖。
(core/'forbid-vue.mjs').write_text("export async function resolve(name, context, next) { if(name==='vue'||name.startsWith('vue/')) throw Error('Core must not load Vue'); return next(name,context); }",encoding='utf-8')
subprocess.run(['node','--loader','./forbid-vue.mjs','--input-type=module','-e',"import {InkEngine} from 'ink-breath'; if(typeof InkEngine!=='function')throw Error('Missing Core export'); console.log('Core import with Vue forbidden: passed')"],cwd=core,check=True)
(OUT/f'package-{version}.json').write_text(json.dumps({'archive':str(archive.relative_to(ROOT)),'files':names,'consumerTypecheck':'passed','consumerBuild':'passed','coreWithoutVue':'passed','sourceAliases':False},ensure_ascii=False,indent=2),encoding='utf-8')
