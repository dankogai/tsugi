// fib: the 38th Fibonacci number, by two calls for each: function calls.
func fib(_ n: Int) -> Int { n < 2 ? n : fib(n - 1) + fib(n - 2) }

print(fib(38))
