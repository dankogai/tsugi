// binary-trees: complete binary trees made and walked and thrown away, to
// a depth of 16: allocation, and here malloc and free in place of a
// garbage collector.
#include <stdio.h>
#include <stdlib.h>

#define DEPTH 16

typedef struct Node {
  struct Node *left, *right;
} Node;

static Node *make(int depth) {
  Node *n = malloc(sizeof(Node));
  if (depth > 0) {
    n->left = make(depth - 1);
    n->right = make(depth - 1);
  } else {
    n->left = n->right = NULL;
  }
  return n;
}

static long check(const Node *n) {
  return n->left ? 1 + check(n->left) + check(n->right) : 1;
}

static void release(Node *n) {
  if (n->left) {
    release(n->left);
    release(n->right);
  }
  free(n);
}

int main(void) {
  int maxDepth = DEPTH;
  Node *stretch = make(maxDepth + 1);
  printf("stretch tree of depth %d\t check: %ld\n", maxDepth + 1,
         check(stretch));
  release(stretch);
  Node *longLived = make(maxDepth);
  for (int depth = 4; depth <= maxDepth; depth += 2) {
    int iterations = 1 << (maxDepth - depth + 4);
    long sum = 0;
    for (int i = 0; i < iterations; i++) {
      Node *t = make(depth);
      sum += check(t);
      release(t);
    }
    printf("%d\t trees of depth %d\t check: %ld\n", iterations, depth, sum);
  }
  printf("long lived tree of depth %d\t check: %ld\n", maxDepth,
         check(longLived));
  release(longLived);
  return 0;
}
