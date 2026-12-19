// Bilingual labels for the Pre-Submit Pitfall Check panel.
// Keys are namespaced (`cpLinter.*`) so they never collide with the
// Arabic-source dictionary used elsewhere in the app.
export default {
  'cpLinter.title': 'Pre-Submit Pitfall Check',
  'cpLinter.high': 'High',
  'cpLinter.medium': 'Medium',
  'cpLinter.info': 'Info',
  'cpLinter.line': 'Line {n}',
  'cpLinter.fix': 'Fix',
  'cpLinter.empty': 'No common pitfalls detected — you are good to submit.',
  'cpLinter.truncated': 'Code was too large — only the first 100KB was scanned.',
  'cpLinter.rule.cpp_unordered_hash_tle.message':
    'unordered_map/unordered_set without a custom hash (splitmix64/custom_hash) can collapse to worst-case O(N^2) on hacked hash-collision test data and TLE.',
  'cpLinter.rule.cpp_unordered_hash_tle.suggestion':
    'Use std::map/std::set (O(N log N)), or add a splitmix64 custom_hash to the unordered container.',
  'cpLinter.rule.cpp_endl_flush.message':
    'std::endl flushes the output buffer on every call — inside a loop this alone can TLE.',
  'cpLinter.rule.cpp_endl_flush.suggestion':
    "Replace endl with '\\n' (flush once at the end if you really need it).",
  'cpLinter.rule.cpp_slow_io.message':
    'cin/cout are being used without fast-I/O setup — with big input this is a classic TLE.',
  'cpLinter.rule.cpp_slow_io.suggestion':
    'Add ios::sync_with_stdio(false); cin.tie(nullptr); before reading any input.',
  'cpLinter.rule.cpp_int_overflow.message':
    'This looks like 32-bit int arithmetic with large values / multiplication — it can silently overflow before the result is even stored.',
  'cpLinter.rule.cpp_int_overflow.suggestion':
    'Use long long (or int64_t) and 1LL literals for values that can exceed ~2.1e9.',
  'cpLinter.rule.cpp_float_equality.message':
    'Comparing double/float values with == or != is unreliable — floating-point rounding makes exact equality almost never hold where maths says it should.',
  'cpLinter.rule.cpp_float_equality.suggestion':
    'Compare with an epsilon instead, e.g. fabs(a - b) < 1e-9.',
  'cpLinter.rule.cpp_pow_int.message':
    'pow() computes in floating point — using it for integer powers loses precision (and is slower) for large exponents.',
  'cpLinter.rule.cpp_pow_int.suggestion':
    'Use binary exponentiation with long long, or a fast powmod loop, for integer powers.',
  'cpLinter.rule.py_slow_input_loop.message':
    'input() inside a loop is slow — reading many lines this way regularly TLEs in Python.',
  'cpLinter.rule.py_slow_input_loop.suggestion':
    'Read all input at once with sys.stdin.buffer.read().split() (or sys.stdin.readline) before the loop.',
  'cpLinter.rule.py_recursion_limit.message':
    'This recursive function calls itself with no sys.setrecursionlimit(...) anywhere — deep recursion will die with RecursionError (WA) on large inputs.',
  'cpLinter.rule.py_recursion_limit.suggestion':
    'Add sys.setrecursionlimit(1000000), or rewrite the recursion iteratively.',
  'cpLinter.rule.py_list_pop_zero.message':
    'pop(0)/insert(0, ...) on a list shifts every remaining element — O(N) each, O(N^2) over a loop, and a common Python TLE.',
  'cpLinter.rule.py_list_pop_zero.suggestion':
    'Use collections.deque (popleft()/appendleft()) for queue-style access at the front.',
};

export const arabic = {
  'cpLinter.title': 'فحص أخطاء ما قبل التسليم',
  'cpLinter.high': 'عالية الخطورة',
  'cpLinter.medium': 'متوسطة',
  'cpLinter.info': 'معلومة',
  'cpLinter.line': 'سطر {n}',
  'cpLinter.fix': 'الحل',
  'cpLinter.empty': 'مفيش أخطاء شائعة اتكشفت — تقدر تسلّم.',
  'cpLinter.truncated': 'الكود كبير — اتفحص أول 100KB بس.',
  'cpLinter.rule.cpp_unordered_hash_tle.message':
    'unordered_map/unordered_set من غير custom hash (splitmix64/custom_hash) ممكن ينهار لـ O(N^2) في أسوأ حالة على بيانات مصممة لهجمات تصادم الهاش (hack) وياخد TLE.',
  'cpLinter.rule.cpp_unordered_hash_tle.suggestion':
    'استخدم std::map/std::set (O(N log N))، أو ضيف splitmix64 custom_hash للـ unordered container.',
  'cpLinter.rule.cpp_endl_flush.message':
    'std::endl بيعمل flush للبفر في كل مرة — جوه لوب ده لوحده ممكن يعمل TLE.',
  'cpLinter.rule.cpp_endl_flush.suggestion':
    "بدّل endl بـ '\\n' (واعمل flush مرة واحدة في الآخر لو محتاج).",
  'cpLinter.rule.cpp_slow_io.message':
    'cin/cout من غير إعداد Fast I/O — مع إدخال كبير ده سبب كلاسيكي للـ TLE.',
  'cpLinter.rule.cpp_slow_io.suggestion':
    'ضيف ios::sync_with_stdio(false); cin.tie(nullptr); قبل ما تقرأ أي إدخال.',
  'cpLinter.rule.cpp_int_overflow.message':
    'ده شكله حساب int ‏32-bit بقيم كبيرة / ضرب — ممكن يعمل overflow صامت قبل ما النتيجة تتخزن حتى.',
  'cpLinter.rule.cpp_int_overflow.suggestion':
    'استخدم long long (أو int64_t) و 1LL للقيم اللي ممكن تعدي ~2.1e9.',
  'cpLinter.rule.cpp_float_equality.message':
    'مقارنة قيم double/float بـ == أو != مش مضمونة — تقريب الفاصلة العائمة بيخلي المساواة الدقيقة ما بتحصلش غالبًا حتى لو الرياضة بتقول إنها لازم تحصل.',
  'cpLinter.rule.cpp_float_equality.suggestion':
    'قارن بـ epsilon بدلها، مثال: fabs(a - b) < 1e-9.',
  'cpLinter.rule.cpp_pow_int.message':
    'pow() بيحسب بالفاصلة العائمة — استخدامه في قوى صحيحة بيضيّع دقة (وأبطأ) مع أسس كبيرة.',
  'cpLinter.rule.cpp_pow_int.suggestion':
    'استخدم binary exponentiation بـ long long، أو loop سريع للأسس الصحيحة.',
  'cpLinter.rule.py_slow_input_loop.message':
    'input() جوه لوب بطيء — قراءة سطور كتير بالطريقة دي بتعمل TLE في Python غالبًا.',
  'cpLinter.rule.py_slow_input_loop.suggestion':
    'اقرأ الإدخال كله مرة واحدة بـ sys.stdin.buffer.read().split() (أو sys.stdin.readline) قبل اللوب.',
  'cpLinter.rule.py_recursion_limit.message':
    'الدالة الـ recursive دي بتنادي نفسها من غير sys.setrecursionlimit(...) في أي مكان — العمق الكبير هيموت بـ RecursionError (WA) على إدخال كبير.',
  'cpLinter.rule.py_recursion_limit.suggestion':
    'ضيف sys.setrecursionlimit(1000000)، أو أعد كتابته بشكل تكراري (iterative).',
  'cpLinter.rule.py_list_pop_zero.message':
    'pop(0)/insert(0, ...) على list بيزحزح كل العناصر اللي بعدها — O(N) كل مرة و O(N^2) على لوب، وده سبب TLE شائع في Python.',
  'cpLinter.rule.py_list_pop_zero.suggestion':
    'استخدم collections.deque (popleft()/appendleft()) للتعامل مع أول الصف.',
};
