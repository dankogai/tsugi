# fib: the 38th Fibonacci number, by two calls for each: function calls.
def fib(n)
  n < 2 ? n : fib(n - 1) + fib(n - 2)
end

puts fib(38)
