// binary-trees: complete binary trees made and walked and thrown away, to
// a depth of 16: allocation, and here Box, freed when its owner is dropped,
// in place of a garbage collector.
const DEPTH: u32 = 16;

struct Node {
    left: Option<Box<Node>>,
    right: Option<Box<Node>>,
}

fn make(depth: u32) -> Box<Node> {
    if depth > 0 {
        Box::new(Node {
            left: Some(make(depth - 1)),
            right: Some(make(depth - 1)),
        })
    } else {
        Box::new(Node {
            left: None,
            right: None,
        })
    }
}

fn check(n: &Node) -> u64 {
    match (&n.left, &n.right) {
        (Some(left), Some(right)) => 1 + check(left) + check(right),
        _ => 1,
    }
}

fn main() {
    let max_depth = DEPTH;
    let stretch = make(max_depth + 1);
    println!(
        "stretch tree of depth {}\t check: {}",
        max_depth + 1,
        check(&stretch)
    );
    drop(stretch);
    let long_lived = make(max_depth);
    for depth in (4..=max_depth).step_by(2) {
        let iterations = 1u64 << (max_depth - depth + 4);
        let mut sum = 0;
        for _ in 0..iterations {
            sum += check(&make(depth));
        }
        println!("{iterations}\t trees of depth {depth}\t check: {sum}");
    }
    println!(
        "long lived tree of depth {}\t check: {}",
        max_depth,
        check(&long_lived)
    );
}
