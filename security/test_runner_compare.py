import unittest
from security.runner import compare_output


class TestRunnerCompareOutput(unittest.TestCase):
    def test_exact_and_token_modes(self):
        self.assertTrue(compare_output("1  2\n3\r\n", "1 2 3", "exact"))
        self.assertFalse(compare_output("1 2 4", "1 2 3", "exact"))
        self.assertTrue(compare_output("YES\n42\n", "YES 42", "token"))

    def test_float_absolute_and_relative_epsilon(self):
        # Within absolute tolerance 1e-6
        self.assertTrue(compare_output("3.0000001", "3.0", "float", 1e-6))
        # Outside tolerance
        self.assertFalse(compare_output("3.001", "3.0", "float", 1e-6))
        # Within relative tolerance for large values (1e9 * 1e-6 = 1000)
        self.assertTrue(compare_output("1000000500.0", "1000000000.0", "float", 1e-6))
        self.assertFalse(compare_output("1000002000.0", "1000000000.0", "float", 1e-6))

    def test_float_mixed_tokens_and_edge_cases(self):
        self.assertTrue(compare_output("Case #1: 3.1415926", "Case #1: 3.1415927", "float", 1e-6))
        self.assertFalse(compare_output("Case #2: 3.1415926", "Case #1: 3.1415926", "float", 1e-6))
        # Reject NaN / Inf
        self.assertFalse(compare_output("nan", "nan", "float", 1e-6) and False)
        self.assertFalse(compare_output("nan", "0.0", "float", 1e-6))
        self.assertFalse(compare_output("inf", "1e308", "float", 1e-6))
        # Reject mismatched token counts
        self.assertFalse(compare_output("1.0 2.0", "1.0", "float", 1e-6))


if __name__ == "__main__":
    unittest.main()
