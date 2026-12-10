# 用 moomoo 复核 13F 申报退出

在本机打开并登录 [可视化 OpenD](https://openapi.moomoo.com/moomoo-api-doc/quick/opend-base.html)，仅使用本机行情端口，无需解锁交易。首次运行在仓库根目录准备环境。

```sh
python3 -m venv ~/.venvs/guancang-moo
~/.venvs/guancang-moo/bin/python -m pip install moomoo-api==10.12.7208
```

每次更新在仓库根目录运行以下命令，自定义端口可在第一行追加 --port 端口号。

```sh
~/.venvs/guancang-moo/bin/python scripts/peer_study/moo_check.py &&
python3 scripts/peer_study/rebundle.py &&
node scripts/peer_study/check_events.cjs
```

脚本只查询有待核对记录的美国 13F 机构。ARKK 的基金持仓不能用 ARK 公司整体申报替代。机构名只接受规范化后精确匹配，重名时用 --id duq=机构编号 限定。若接口返回本地化名称，请先核实机构再扩充 NAMES。

[清仓接口](https://openapi.moomoo.com/moomoo-api-doc/quote/get-institution-holding-change.html)没有历史季度参数。仅当报告期末、股票、上期股数与退出数量吻合，首报及修订均未列且口径一致，才记录交叉核验结果。时间戳不明确时跳过。来源可能同为 13F，因此不自动升级为实际清仓。无法取得数据时保留上次结果，历史核验标记累积在 frozen/moo-check.json。若供应商更正，需复核并删除失效标记。

不存储登录凭据、账户信息或原始响应。静态网站不会直连 OpenD。更新后检查文件差异和数据展示授权，再按项目现有流程发布。离线测试用 python3 scripts/peer_study/test_moo_check.py。
