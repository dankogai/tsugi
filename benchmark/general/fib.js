// fib: the 38th Fibonacci number, by two calls for each: function calls.
const fib = (n) => n < 2 ? n : fib(n - 1) + fib(n - 2);
console.log(fib(38));
