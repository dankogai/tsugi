# fib: the 38th Fibonacci number, by two calls for each: function calls.
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)


print(fib(38))
