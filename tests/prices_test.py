"""python3 -m unittest tests/prices_test.py : reading the two price reports, from a few lines of each."""
import pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'tools'))
import prices

NAMC = '''between September 2026 (R/unit) and October 2026
Table 2: Retail prices and percentage changes
October
2025
(R/unit)
September
2026
(R/unit)
October
2026
(R/unit)
Beef mince per kg 129.11 123.86 124.23 -3.78 0.30
Something else 1.00 2.00 3.00 1.00 1.00
'''
PMBEJD = '''11. DECEMBER 2026 Household Food Index: Cape Town ...... 24
DECEMBER 2026 Household Food Index: Cape Town
Onions              10kg      R82,98     R202,99    R155,34    -R47,65   R72,36   -23%   87%
Rice                10kg      R149,00    R149,57    R1 151,66   R2,09
Total household food basket   R1,00 R1,00 R1,00
Onions              10kg      R1,00     R1,00    R1,00
'''


class Reading(unittest.TestCase):
    def test_namc(self):
        month, rows, _ = prices.read_namc(NAMC)
        self.assertEqual((month, rows), (('October', '2026'), {('beef mince', 1000): 124.23}))

    def test_pmbejd(self):
        month, rows, _ = prices.read_pmbejd(PMBEJD)
        self.assertEqual((month, rows), (('DECEMBER', '2026'), {('onion', 10000): 155.34, ('white rice', 10000): 1151.66}))

    def test_a_report_that_changed_is_refused(self):
        self.assertIn('only 1 of 25', prices.believable({('onion', 1000): 20}, 25, {}))
        self.assertIn('onion', prices.believable({('onion', 1000): 200}, 1, {'onion': .02}))
        self.assertEqual(prices.believable({('onion', 1000): 25}, 1, {'onion': .02}), '')


if __name__ == '__main__':
    unittest.main()
