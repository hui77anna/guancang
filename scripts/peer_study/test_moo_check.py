import json
import unittest
from types import SimpleNamespace
from moo_check import BASE, collect, match, pages, dates

class Check(unittest.TestCase):
    def test_snapshot(self):
        audit=json.loads((BASE/'frozen/holding-audit.json').read_text())
        reports=json.loads((BASE/'frozen/study.json').read_text())['data']['reports']
        k=next(x for x in audit['reported'] if x.startswith('duq|'))
        sym,_,qty=audit['reported'][k]
        row=dict(security='US.'+sym, holding_date=int(k[-10:].replace('-','')),
                 portfolio_pct=0,change_shares=-qty)
        for changes in [dict(change_shares=qty+1),dict(holding_date=20200101),
                        dict(portfolio_pct=1),dict(security='US.BAD')]:
            self.assertFalse(match('duq',[dict(row,**changes)],audit,reports))
        self.assertIn('2024-01-01',dates(1704067200000))
        def frame(items):
            return SimpleNamespace(to_dict=lambda fmt:items)
        def listing(**kw):
            return 0,frame([dict(institution_name='Duquesne Family Office LLC',institution_id=9)]),None,1
        def changes(**kw):
            self.assertEqual(kw['change_type'],'SOLD_OUT')
            if kw['page'] is None:
                return 0,frame([dict(row,security='US.BAD')]),'more',2
            return 0,frame([row]),None,2
        ctx=SimpleNamespace(get_institution_list=listing,get_institution_holding_change=changes)
        api=SimpleNamespace(Market=SimpleNamespace(US='US'),InstitutionHoldingChangeType=SimpleNamespace(SOLD_OUT='SOLD_OUT'))
        self.assertEqual(collect(ctx,api,{'reported':{k:audit['reported'][k]}},reports,{}),{k:[sym,qty]})
        with self.assertRaises(RuntimeError):
            pages(lambda **kw:(0,frame([]),'same',1))

if __name__=='__main__':
    unittest.main()
