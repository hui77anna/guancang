"""把观仓导出成单个 HTML 快照：双击即可打开、可直接发给别人，不需要本地服务。

用法（先启动 serve.py）：
    python3 scripts/export_snapshot.py --base http://127.0.0.1:8765 --out 观仓-快照.html

做法：从正在运行的本地服务取一遍页面用到的所有接口数据，连同样式、脚本、图标
一起内嵌进一个文件；页面里的 fetch 改为读内嵌数据。行情停在导出那一刻，不会刷新。
"""
import argparse, base64, json, re, sys, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import industry, series  # noqa: E402

def get(base, path):
    try:
        with urllib.request.urlopen(base + path, timeout=60) as r:
            return json.loads(r.read().decode("utf-8")) if r.status == 200 else None
    except Exception as e:  # 单个接口失败不影响导出，页面会按“暂无数据/资料待核实”处理
        print("  跳过", path, type(e).__name__, file=sys.stderr)
        return None

def js_safe(text):
    return text.replace("</script", "<\\/script")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8765")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    now = datetime.now(timezone(timedelta(hours=8)))

    paths = [f"/api/series/{k}" for k in series.CATALOG] + [f"/api/industry/{k}" for k in industry.URLS] + \
            ["/api/quote/sp", "/api/quote/gold", "/api/btc/ticker", "/api/series-quote/csi500"]
    data = {}
    for p in paths:
        d = get(a.base, p)
        if d is not None:
            data[p] = d
    print(f"取到 {len(data)}/{len(paths)} 个接口")

    html = (ROOT / "guancang.html").read_text("utf-8")
    css = (ROOT / "gc/style.css").read_text("utf-8")
    html = re.sub(r'<link rel="stylesheet" href="gc/style\.css[^"]*">', lambda m: "<style>\n" + css + "\n</style>", html)
    logo = "data:image/svg+xml;base64," + base64.b64encode((ROOT / "gc/logo.svg").read_bytes()).decode()
    fav = "data:image/png;base64," + base64.b64encode((ROOT / "gc/favicon.png").read_bytes()).decode()
    html = html.replace('src="gc/logo.svg"', f'src="{logo}"').replace('href="gc/favicon.png"', f'href="{fav}"')

    snap = {"at": now.strftime("%Y-%m-%d %H:%M"), "data": data}
    shim = ("<script>\nwindow.GC_SNAP = " + js_safe(json.dumps(snap, ensure_ascii=False, separators=(",", ":"))) + ";\n"
            "(function () { var D = GC_SNAP.data; window.fetch = function (u) {"
            " var k = String(u).replace(/^https?:\\/\\/[^/]+/, '');"
            " return Promise.resolve(k in D ? new Response(JSON.stringify(D[k]), { status: 200, headers: { 'Content-Type': 'application/json' } }) : new Response('{}', { status: 404 })); }; })();\n</script>")
    def inline(src):
        return "<script>\n" + js_safe((ROOT / src).read_text("utf-8")) + "\n</script>"
    html = re.sub(r'<script src="data/research\.js"></script>', lambda m: shim + "\n" + inline("data/research.js"), html)
    html = re.sub(r'<script src="gc/frontier\.js"></script>', lambda m: inline("gc/frontier.js"), html)
    html = re.sub(r'<script src="gc/lwc\.js"></script>', lambda m: inline("gc/lwc.js"), html)
    html = re.sub(r'<script src="gc/app\.js[^"]*"></script>', lambda m: inline("gc/app.js"), html)
    assert 'src="gc/' not in html and 'href="gc/' not in html, "还有未内嵌的本地资源"

    out = Path(a.out) if a.out else ROOT / f"观仓-快照-{now:%Y-%m-%d}.html"
    out.write_text(html, "utf-8")
    print(f"已导出 {out}（{out.stat().st_size / 1e6:.1f} MB）")

if __name__ == "__main__":
    main()
