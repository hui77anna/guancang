"""只重打包竞品页前端（不重新抓数据）：用 frozen/study.json 里的数据 + 当前的 report.js / report.html / gc/peers.js。
用法：python3 scripts/peer_study/rebundle.py"""
import json, subprocess
from pathlib import Path
base = Path(__file__).parent
project = base.resolve().parents[1]
S = json.loads((base/'frozen/study.json').read_text())
S['data']['context']=json.loads((base/'frozen/context.json').read_text())
S['data']['issuerEvents']=json.loads((base/'frozen/issuer-events.json').read_text())
S['data']['holdingAudit']=json.loads((base/'frozen/holding-audit.json').read_text())
moo_file = Path(__file__).resolve().parent / 'frozen/moo-check.json'
S['data']['mooChecks'] = json.loads(moo_file.read_text()) if moo_file.exists() else {}
raw = json.dumps(S['data'], ensure_ascii=False, separators=(',',':'), allow_nan=False).replace('</','<\\/')
script = ((base/'lieflat/mono-tokens.js').read_text()+'\n'+(base/'lieflat/history.js').read_text()).replace('</script',r'<\/script')
script = script.replace('/*__CASES__*/', json.dumps(S['evidence'], separators=(',',':')))
report = (base/'report.html').read_text()
panels = report[report.index('<section id="perf"'):report.index('<section id="atlas"')]
entry = ('import {mountPeers as render} from "./gc/peers.js";\nimport * as PEER_LW from "./gc/peer-lw.js";\n' + script + '\n' + (base/'report.js').read_text()
         + '\nconst study={mountPeerReport,data:' + raw + ',bars:' + json.dumps(S['bars'], separators=(',',':'))
         + ',panels:' + json.dumps(panels, ensure_ascii=False)
         + ',cases:' + json.dumps(S['cases'], ensure_ascii=False, separators=(',',':'), allow_nan=False) + '};\n'
         + 'export function mountPeers(host){return render(host,study)}')
out = subprocess.run([project/'node_modules/.bin/esbuild','--bundle','--format=iife','--global-name=GuancangPeers','--target=es2022',
                      '--charset=utf8','--loader:.css=text','--loader:.webp=dataurl','--minify-whitespace','--log-level=warning'],
                     cwd=project, input=entry, text=True, stdout=subprocess.PIPE, check=True).stdout
(project/'竞品研究/观仓研究模块.js').write_text(out)
print('ok', len(out))
