fn calculate_sum(numbers: Vec<i32>) -> i32 {
    numbers.iter().sum()
}

fn find_max(numbers: Vec<i32>) -> Option<i32> {
    numbers.into_iter().max()
}

fn main() {
    let nums = vec![1, 2, 3, 4, 5];
    let sum = calculate_sum(nums);
    println!("Sum: {}", sum);
    
    let nums2 = vec![10, 20, 30, 40, 50];
    match find_max(nums2) {
        Some(max) => println!("Max: {}", max),
        None => println!("No max found"),
    }
}