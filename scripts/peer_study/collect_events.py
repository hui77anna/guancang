"""Refresh the offline holdings context from official sources. Run before rebundle.py."""
import datetime as dt
import json
import re
import subprocess
from pathlib import Path

FED = 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm'
letters = [
    ('psh','2022-04-20','Pershing Square 致信投资者，披露已卖出 Netflix',
     'https://assets.pershingsquareholdings.com/2022/04/20183256/Final-Letter-4.20.2022.pdf',
     ['April 20, 2022','sold our investment in Netflix']),
    ('brk','2025-05-05','伯克希尔公告 Greg Abel 将于 2026 年 1 月接任 CEO',
     'https://www.berkshirehathaway.com/news/may0525.pdf',
     ['May 5, 2025','Greg Abel','January 1, 2026']),
]

def fetch(url):
    return subprocess.check_output(['curl','-fsSL','--max-time','30',url])

def collect():
    events=[]
    for firm,date,title,url,checks in letters:
        body=subprocess.check_output(['pdftotext','-','-'],input=fetch(url)).decode()
        assert all(x in ' '.join(body.split()) for x in checks)
        events.append([date,title,firm,url])
    html=fetch(FED).decode()
    for year,table in re.findall(r'<h4>(20\d\d)</h4>(.*?)</table>',html,re.S):
        if int(year)<2019: continue
        for row in re.findall(r'<tr[^>]*>(.*?)</tr>',table,re.S):
            cells=[re.sub('<.*?>','',s).strip().rstrip('*') for s in re.findall('<td[^>]*>(.*?)</td>',row,re.S)]
            if len(cells)!=4: continue
            day,up,down,target=cells
            move=int(up)-int(down)
            if abs(move)<50: continue
            date=dt.datetime.strptime(year+' '+day,'%Y %B %d').date().isoformat()
            events.append([date,f'美联储{"加" if move>0 else "降"}息 {abs(move)} 基点生效，目标区间 {target}%','market',FED+'#'+year])
    assert len(events)>=9
    return sorted(events)

if __name__=='__main__':
    result=collect()
    Path(__file__).with_name('frozen').joinpath('context.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(len(result))
